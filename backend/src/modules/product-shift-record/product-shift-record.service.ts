import { prisma } from "../../config/prisma";
import { ApiError } from "../../utils/ApiError";
import { CreateRecordInput } from "./product-shift-record.validation";

class ProductShiftRecordService {
  async create(data: CreateRecordInput) {
    const product = await prisma.product.findUnique({
      where: { id: data.productId },
    });

    if (!product) {
      throw new ApiError(404, "Product not found");
    }

    const currentCapacity = Number(product.capacityLitres) || 0;

    const existing = await prisma.productShiftRecord.findFirst({
      where: { isHighest: true, productId: data.productId },
      orderBy: { achievedQty: "desc" },
    });

    let createdRecord = null;

    if (!existing || Number(existing.achievedQty) < data.achievedQty) {
      createdRecord = await prisma.$transaction(async (tx) => {
        await tx.productShiftRecord.updateMany({
          where: { productId: data.productId, isHighest: true },
          data: { isHighest: false },
        });

        return tx.productShiftRecord.create({
          data: {
            productId: data.productId,
            productionOrderId: data.productionOrderId,
            machineId: data.machineId,
            shiftId: data.shiftId,
            achievedQty: data.achievedQty,
            targetQty: data.targetQty,
            operatorIds: data.operatorIds || null,
            recordedDate: new Date(),
            isHighest: true,
          },
          include: {
            product: { select: { productName: true, productCode: true } },
            machine: { select: { machineName: true } },
            productionOrder: { select: { productionOrderId: true } },
          },
        });
      });
    }

    if (data.achievedQty > currentCapacity) {
      await prisma.$transaction(async (tx) => {
        await tx.product.update({
          where: { id: data.productId },
          data: { capacityLitres: data.achievedQty },
        });

        await tx.productCapacityHistory.create({
          data: {
            productId: data.productId,
            previousCapacity: currentCapacity,
            newCapacity: data.achievedQty,
            productionDate: new Date(),
            machineId: data.machineId,
            shiftId: data.shiftId,
            productionOrderId: data.productionOrderId,
            targetQty: data.targetQty,
            actualQty: data.achievedQty,
            achievementPct: data.targetQty > 0 ? (data.achievedQty / data.targetQty) * 100 : 0,
            operators: data.operatorIds || null,
          },
        });
      });
    }

    return createdRecord
      ? {
          ...createdRecord,
          shift: {
            shiftCode: createdRecord.shiftId,
            shiftName: createdRecord.shiftId === "NIGHT" ? "Night Shift" : "Day Shift",
          },
        }
      : null;
  }

  async findByProduct(productId: number) {
    const records = await prisma.productShiftRecord.findMany({
      where: { productId },
      include: {
        product: { select: { productName: true, productCode: true } },
        machine: { select: { machineName: true } },
        productionOrder: {
          select: {
            productionOrderId: true,
            producedQty: true,
            targetQty: true,
          },
        },
      },
      orderBy: { recordedDate: "desc" },
    });

    return records.map((r) => ({
      ...r,
      shift: {
        shiftCode: r.shiftId,
        shiftName: r.shiftId === "NIGHT" ? "Night Shift" : "Day Shift",
      },
    }));
  }

  async getHighestByProduct(productId: number) {
    const record = await prisma.productShiftRecord.findFirst({
      where: { productId, isHighest: true },
      include: {
        machine: { select: { machineName: true } },
      },
    });

    if (!record) return null;
    return {
      ...record,
      shift: {
        shiftCode: record.shiftId,
        shiftName: record.shiftId === "NIGHT" ? "Night Shift" : "Day Shift",
      },
    };
  }

  /**
   * Dynamically recalculates and reconciles the single highest capacity record
   * for a product across all shifts and machines.
   * Can be executed inside a Prisma transaction (dbTx) or directly via prisma.
   */
  async recalculateProductRecord(productId: bigint | number, dbTx?: any) {
    const db = dbTx || prisma;
    const pId = BigInt(productId);

    // Snapshot the current best from BOTH Product.capacityLitres and ProductCapacityHistory
    // BEFORE evaluating hourlyProduction candidates, so a lower shift run never downgrades
    // or overwrites an already-saved higher capacity.
    const [prevProduct, maxHistory] = await Promise.all([
      db.product.findUnique({
        where: { id: pId },
        select: { capacityLitres: true },
      }),
      db.productCapacityHistory.findFirst({
        where: { productId: pId },
        orderBy: { newCapacity: "desc" },
        select: { newCapacity: true },
      }),
    ]);
    const previousBest = Math.max(
      Number(prevProduct?.capacityLitres || 0),
      Number(maxHistory?.newCapacity || 0)
    );

    // 1. Fetch all hourly production rows for this product
    const hps = await db.hourlyProduction.findMany({
      where: {
        productionOrder: { productItemId: pId },
        totalQtyProduced: { gt: 0 },
      },
      include: {
        productionOrder: { include: { productItem: true } },
        dailyPlan: true,
      },
      orderBy: { productionDate: "desc" },
    });

    interface Candidate {
      productionOrderId: string;
      machineId: string;
      shiftId: string;
      achievedQty: number;
      targetQty: number;
      recordedDate: Date;
      operatorNames: Set<string>;
      operatorEmpIds: Set<bigint>;
    }

    const candidates: Candidate[] = [];

    for (const h of hps) {
      let shiftGood = 0;
      const opNames = new Set<string>();
      const opEmpIds = new Set<bigint>();

      if (Array.isArray(h.hourlyEntries) && h.hourlyEntries.length > 0) {
        (h.hourlyEntries as any[]).forEach((e: any) => {
          const q = Number(e.qtyProduced || 0);
          const r = Number(e.rejectQty || 0);
          const g = e.goodQty !== undefined && e.goodQty !== null ? Number(e.goodQty) : Math.max(0, q - r);
          shiftGood += g;
          if (e.operatorName && typeof e.operatorName === "string") {
            e.operatorName.split(",").map((s: string) => s.trim()).filter(Boolean).forEach((name: string) => opNames.add(name));
          }
          if (e.operatorId) {
            try {
              opEmpIds.add(BigInt(e.operatorId));
            } catch (_) {}
          }
        });
      } else {
        const q = Number(h.totalQtyProduced || 0);
        const r = Number(h.totalRejectQty || 0);
        shiftGood = Math.max(0, q - r);
      }

      if (h.dailyPlan?.selectedOperatorIds) {
        String(h.dailyPlan.selectedOperatorIds).split(",").map((s: string) => s.trim()).filter(Boolean).forEach((id: string) => {
          try {
            opEmpIds.add(BigInt(id));
          } catch (_) {}
        });
      }

      const cleanGood = Math.round(shiftGood);
      if (cleanGood > 0) {
        candidates.push({
          productionOrderId: h.productionOrderId,
          machineId: h.machineId,
          shiftId: h.shiftId || "DAY",
          achievedQty: cleanGood,
          targetQty: Number(h.dailyPlan?.plannedQty || h.productionOrder?.targetQty || 0),
          recordedDate: h.productionDate ? new Date(h.productionDate) : new Date(),
          operatorNames: opNames,
          operatorEmpIds: opEmpIds,
        });
      }
    }

    // Sort by achievedQty DESC, then latest recordedDate DESC
    candidates.sort((a, b) => b.achievedQty - a.achievedQty || b.recordedDate.getTime() - a.recordedDate.getTime());
    const winner = candidates.length > 0 ? candidates[0] : null;

    if (winner && winner.achievedQty > previousBest) {
      // Find matching employees
      const empOrConditions: any[] = [];
      if (winner.operatorEmpIds.size > 0) {
        empOrConditions.push({ id: { in: Array.from(winner.operatorEmpIds) } });
      }
      if (winner.operatorNames.size > 0) {
        const names = Array.from(winner.operatorNames);
        empOrConditions.push({ fullName: { in: names } });
        empOrConditions.push({ empCode: { in: names } });
      }

      const matchedEmployees = empOrConditions.length > 0
        ? await db.employee.findMany({
            where: { OR: empOrConditions },
            select: { id: true, empCode: true, fullName: true },
          })
        : [];

      matchedEmployees.forEach((e: any) => {
        if (e.fullName) winner.operatorNames.add(e.fullName.trim());
      });

      const operatorNamesStr = Array.from(winner.operatorNames).join(", ");
      const operatorCodesStr = matchedEmployees.map((e: any) => e.empCode).join(", ");

      // Deactivate all previous records for this product
      await db.productShiftRecord.updateMany({
        where: { productId: pId, isHighest: true },
        data: { isHighest: false },
      });

      // Find if a record already exists for this exact shift & date
      const existingRecord = await db.productShiftRecord.findFirst({
        where: {
          productId: pId,
          productionOrderId: winner.productionOrderId,
          machineId: winner.machineId,
          shiftId: winner.shiftId,
          recordedDate: winner.recordedDate,
        },
      });

      let winningRecord: any = null;
      if (existingRecord) {
        winningRecord = await db.productShiftRecord.update({
          where: { id: existingRecord.id },
          data: {
            achievedQty: winner.achievedQty,
            targetQty: winner.targetQty,
            operatorIds: operatorCodesStr || operatorNamesStr || null,
            isHighest: true,
          },
        });
      } else {
        winningRecord = await db.productShiftRecord.create({
          data: {
            productId: pId,
            productionOrderId: winner.productionOrderId,
            machineId: winner.machineId,
            shiftId: winner.shiftId,
            achievedQty: winner.achievedQty,
            targetQty: winner.targetQty,
            recordedDate: winner.recordedDate,
            operatorIds: operatorCodesStr || operatorNamesStr || null,
            isHighest: true,
          },
        });
      }

      // Sync ProductShiftRecordOperator
      await (db as any).productShiftRecordOperator.deleteMany({
        where: { productShiftRecordId: winningRecord.id },
      });

      if (matchedEmployees.length > 0) {
        await (db as any).productShiftRecordOperator.createMany({
          data: matchedEmployees.map((emp: any) => ({
            productShiftRecordId: winningRecord.id,
            employeeId: emp.id,
          })),
          skipDuplicates: true,
        });
      }

      // Update / create capacity history for winner (never delete higher existing records)
      const existingCap = await db.productCapacityHistory.findFirst({
        where: {
          productId: pId,
          machineId: winner.machineId,
          shiftId: winner.shiftId,
          productionOrderId: winner.productionOrderId,
          productionDate: winner.recordedDate,
        },
      });
      if (existingCap) {
        await db.productCapacityHistory.update({
          where: { id: existingCap.id },
          data: {
            actualQty: winner.achievedQty,
            newCapacity: winner.achievedQty,
            operators: operatorNamesStr || null,
          },
        });
      } else {
        await db.productCapacityHistory.create({
          data: {
            productId: pId,
            previousCapacity: previousBest,
            newCapacity: winner.achievedQty,
            productionDate: winner.recordedDate,
            machineId: winner.machineId,
            shiftId: winner.shiftId,
            productionOrderId: winner.productionOrderId,
            targetQty: winner.targetQty,
            actualQty: winner.achievedQty,
            achievementPct: winner.targetQty > 0 ? (winner.achievedQty / winner.targetQty) * 100 : 100,
            operators: operatorNamesStr || null,
            updatedBy: "SYSTEM_OEE",
          },
        });
      }

      // Update Product table capacityLitres
      await db.product.update({
        where: { id: pId },
        data: { capacityLitres: winner.achievedQty },
      });

      const machine = await db.machine.findUnique({ where: { machineId: winner.machineId } });
      const shiftName = winner.shiftId === "NIGHT" ? "Night Shift" : "Day Shift";

      return {
        hasRecord: true,
        isNewRecord: true,
        previousBest,
        newCapacity: winner.achievedQty,
        record: winningRecord,
        operators: operatorNamesStr,
        newHighDetails: {
          productId: Number(pId),
          date: winner.recordedDate.toISOString().split("T")[0],
          machineId: winner.machineId,
          machineName: machine?.machineName || winner.machineId,
          shiftId: winner.shiftId,
          shiftName,
          operators: operatorNamesStr || "N/A",
          newCapacity: winner.achievedQty,
          previousCapacity: previousBest,
        }
      };
    } else {
      // No hourly shift exceeded the saved capacity (`previousBest`) — preserve existing
      // Product.capacityLitres and ProductCapacityHistory without downgrading.
      if (previousBest > Number(prevProduct?.capacityLitres || 0)) {
        await db.product.update({
          where: { id: pId },
          data: { capacityLitres: previousBest },
        });
      }
      return {
        hasRecord: previousBest > 0,
        isNewRecord: false,
        previousBest,
        newCapacity: previousBest,
        record: null,
        operators: null,
        newHighDetails: null,
      };
    }
  }

  async syncHistoricalRecords() {
    const products = await prisma.product.findMany({ select: { id: true } });
    for (const prod of products) {
      await this.recalculateProductRecord(prod.id);
    }
  }

  async getLeaderboard(asOfDate?: string, startDate?: string, endDate?: string) {
    const totalProducts = await prisma.product.count({ where: { isActive: true } });
    const activeCount = await prisma.productShiftRecord.count({ where: { isHighest: true } });
    // Auto-sync if records are missing or if more records than products exist
    if (activeCount === 0 || activeCount > totalProducts) {
      await this.syncHistoricalRecords();
    }

    const whereClause: any = { isHighest: true };
    if (startDate && endDate) {
      const [sY, sM, sD] = startDate.split("-").map(Number);
      const [eY, eM, eD] = endDate.split("-").map(Number);
      if (sY && sM && sD && eY && eM && eD) {
        const start = new Date(Date.UTC(sY, sM - 1, sD, 0, 0, 0, 0));
        const end = new Date(Date.UTC(eY, eM - 1, eD, 23, 59, 59, 999));
        whereClause.recordedDate = { gte: start, lte: end };
      }
    } else if (startDate) {
      const [sY, sM, sD] = startDate.split("-").map(Number);
      if (sY && sM && sD) {
        const start = new Date(Date.UTC(sY, sM - 1, sD, 0, 0, 0, 0));
        whereClause.recordedDate = { gte: start };
      }
    } else if (endDate) {
      const [eY, eM, eD] = endDate.split("-").map(Number);
      if (eY && eM && eD) {
        const end = new Date(Date.UTC(eY, eM - 1, eD, 23, 59, 59, 999));
        whereClause.recordedDate = { lte: end };
      }
    } else if (asOfDate && asOfDate !== "all") {
      const [yyyy, mm, dd] = asOfDate.split("-").map(Number);
      if (yyyy && mm && dd) {
        const startOfDay = new Date(Date.UTC(yyyy, mm - 1, dd, 0, 0, 0, 0));
        const endOfDay = new Date(Date.UTC(yyyy, mm - 1, dd, 23, 59, 59, 999));
        whereClause.recordedDate = { gte: startOfDay, lte: endOfDay };
      }
    }

    const resetSetting = await prisma.systemSetting.findUnique({
      where: { key: "LEADERBOARD_COUNT_RESET_AT" },
    });
    const resetAt = resetSetting ? new Date(resetSetting.value) : null;

    const highestRecords = await prisma.productShiftRecord.findMany({
      where: whereClause,
      include: {
        product: { select: { id: true, productName: true, productCode: true, includeInEmployeeLeaderboard: true } },
        machine: { select: { machineId: true, machineName: true } },
        operators: {
          include: {
            employee: {
              select: { id: true, empCode: true, fullName: true },
            },
          },
        },
      },
      orderBy: { achievedQty: "desc" },
    });

    // Filter out products that have includeInEmployeeLeaderboard set to false
    const eligibleRecords = highestRecords.filter(
      (rec) => rec.product?.includeInEmployeeLeaderboard !== false
    );

    // Cache employees for legacy records where operators relation is not yet linked
    const unlinkedRecords = eligibleRecords.filter((r) => (!r.operators || r.operators.length === 0) && r.operatorIds);
    let legacyEmpMap = new Map<string, { id: bigint; empCode: string; fullName: string | null }>();
    if (unlinkedRecords.length > 0) {
      const allTokens = unlinkedRecords
        .flatMap((r) => (r.operatorIds || "").split(",").map((s) => s.trim()))
        .filter(Boolean);
      if (allTokens.length > 0) {
        const emps = await prisma.employee.findMany({
          where: {
            OR: [
              { empCode: { in: allTokens } },
              { fullName: { in: allTokens } },
            ],
          },
          select: { id: true, empCode: true, fullName: true },
        });
        emps.forEach((e) => {
          legacyEmpMap.set(e.empCode.toLowerCase(), e);
          if (e.fullName) legacyEmpMap.set(e.fullName.toLowerCase(), e);
        });
      }
    }

    const empMap = new Map<string, {
      employeeId: string;
      empNo: string;
      empCode: string;
      name: string;
      fullName: string;
      total: number;
      records: Array<{
        productShiftRecordId: string;
        productId: string;
        productName: string;
        productCode: string;
        machineId: string;
        machineName: string;
        achievedQty: number;
        targetQty: number;
        shiftId: string;
        recordedDate: string;
      }>;
    }>();

    for (const rec of eligibleRecords) {
      let linkedEmps: Array<{ id: bigint; empCode: string; fullName: string | null }> = [];
      if (rec.operators && rec.operators.length > 0) {
        linkedEmps = rec.operators.map((o) => o.employee).filter(Boolean);
      } else if (rec.operatorIds) {
        const tokens = rec.operatorIds.split(",").map((s) => s.trim().toLowerCase());
        tokens.forEach((t) => {
          const matched = legacyEmpMap.get(t);
          if (matched) linkedEmps.push(matched);
        });
      }

      // Record only increments leaderboard count if achieved after reset timestamp
      const isCountable = !resetAt || new Date(rec.createdAt) > resetAt;

      for (const emp of linkedEmps) {
        const empKey = String(emp.id);
        if (!empMap.has(empKey)) {
          empMap.set(empKey, {
            employeeId: empKey,
            empNo: emp.empCode || "N/A",
            empCode: emp.empCode || "N/A",
            name: emp.fullName || "Unnamed",
            fullName: emp.fullName || "Unnamed",
            total: 0,
            records: [],
          });
        }
        const item = empMap.get(empKey)!;
        if (isCountable) {
          item.total += 1;
        }
        item.records.push({
          productShiftRecordId: String(rec.id),
          productId: String(rec.productId),
          productName: rec.product?.productName || "Unknown Product",
          productCode: rec.product?.productCode || "",
          machineId: rec.machineId,
          machineName: rec.machine?.machineName || rec.machineId,
          achievedQty: Number(rec.achievedQty),
          targetQty: Number(rec.targetQty),
          shiftId: rec.shiftId,
          recordedDate: rec.recordedDate ? rec.recordedDate.toISOString().split("T")[0] : "",
        });
      }
    }

    const sorted = Array.from(empMap.values())
      .sort((a, b) => b.total - a.total || a.empCode.localeCompare(b.empCode))
      .map((row, index) => ({
        sNo: index + 1,
        ...row,
      }));

    return {
      asOfDate: asOfDate || new Date().toISOString().split("T")[0],
      totalProducts,
      totalProductCount: totalProducts,
      totalActiveRecords: eligibleRecords.length,
      lastResetAt: resetSetting?.value || null,
      leaderboard: sorted,
    };
  }

  async resetLeaderboardCounts() {
    const now = new Date().toISOString();
    await prisma.systemSetting.upsert({
      where: { key: "LEADERBOARD_COUNT_RESET_AT" },
      update: { value: now },
      create: { key: "LEADERBOARD_COUNT_RESET_AT", value: now },
    });
    return { resetAt: now };
  }
}

export default new ProductShiftRecordService();
