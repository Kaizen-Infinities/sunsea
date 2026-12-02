import { prisma } from "../../config/prisma";
import { ApiError } from "../../utils/ApiError";

class ReportsService {
  /**
   * Machine status and efficiency report.
   */
  async getMachineReport(startDate?: string, endDate?: string) {
    const machines = await prisma.machine.findMany({
      orderBy: { machineId: "asc" },
      include: {
        productionOrders: {
          where: {
            status: "IN_PROGRESS",
          },
          include: {
            productItem: true,
          },
        },
      },
    });

    const start = startDate ? new Date(startDate) : undefined;
    const end = endDate ? new Date(endDate) : undefined;

    const report = [];

    for (const machine of machines) {
      // Find all weekly programs for this machine within range
      const weeklyPrograms = await prisma.weeklyMachineProgram.findMany({
        where: {
          machineId: machine.machineId,
          ...(start && end
            ? {
                weekStartDate: {
                  gte: start,
                  lte: end,
                },
              }
            : {}),
        },
      });

      // Find all production orders for this machine within range
      const productionOrders = await prisma.productionOrder.findMany({
        where: {
          machineMachineId: machine.machineId,
          ...(start && end
            ? {
                orderDate: {
                  gte: start,
                  lte: end,
                },
              }
            : {}),
        },
        include: {
          hourlyProductions: true,
        },
      });

      const totalWeeklyPlannedQty = weeklyPrograms.reduce(
        (sum, wp) => sum + Number(wp.plannedQty),
        0
      );

      const totalActualQty = productionOrders.reduce((sum, po) => {
        const orderSum = po.hourlyProductions.reduce(
          (hSum, hp) => hSum + Math.max(0, Number(hp.totalQtyProduced || 0) - Number(hp.totalRejectQty || 0)),
          0
        );
        return sum + orderSum;
      }, 0);

      const totalTargetQty = productionOrders.reduce(
        (sum, po) => sum + Number(po.targetQty),
        0
      );

      // Determine machine status
      let status = "IDLE";
      if (!machine.isActive) {
        status = "INACTIVE";
      } else if (machine.productionOrders.length > 0) {
        status = "RUNNING";
      }

      const activeProductionOrder = machine.productionOrders[0]
        ? {
            productionOrderId: machine.productionOrders[0].productionOrderId,
            productCode: machine.productionOrders[0].productItem.productCode,
            productName: machine.productionOrders[0].productItem.productName,
            targetQty: Number(machine.productionOrders[0].targetQty),
            status: machine.productionOrders[0].status,
          }
        : null;

      report.push({
        machineId: machine.machineId,
        machineName: machine.machineName,
        machineType: machine.machineType,
        description: machine.description,
        isActive: machine.isActive,
        status,
        activeProductionOrder,
        metrics: {
          totalWeeklyPlannedQty,
          totalTargetQty,
          totalActualQty,
          efficiencyPercentage:
            totalWeeklyPlannedQty > 0
              ? parseFloat(((totalActualQty / totalWeeklyPlannedQty) * 100).toFixed(2))
              : 0,
        },
      });
    }

    return report;
  }

  /**
   * Weekly Program Progress Report.
   */
  async getWeeklyProgramReport(startDate?: string, endDate?: string) {
    const start = startDate ? new Date(startDate) : undefined;
    const end = endDate ? new Date(endDate) : undefined;

    const weeklyPrograms = await prisma.weeklyMachineProgram.findMany({
      where: start && end ? {
        weekStartDate: {
          gte: start,
          lte: end,
        }
      } : undefined,
      orderBy: { weekStartDate: "desc" },
      include: {
        machine: true,
        Product: true,
        productionOrder: {
          include: {
            hourlyProductions: true,
          },
        },
      },
    });

    return weeklyPrograms.map((wp) => {
      const totalActualQty = wp.productionOrder ? wp.productionOrder.hourlyProductions.reduce((sum: number, hp: any) => {
        return sum + Math.max(0, Number(hp.totalQtyProduced || 0) - Number(hp.totalRejectQty || 0));
      }, 0) : 0;

      const plannedQty = Number(wp.plannedQty);

      return {
        weeklyProgramId: wp.weeklyProgramId,
        weekStartDate: wp.weekStartDate,
        weekEndDate: wp.weekEndDate,
        machineId: wp.machineId,
        machineName: wp.machine?.machineName || "Unassigned",
        plannedProductItemId: wp.productId ? wp.productId.toString() : null,
        productCode: wp.Product?.productCode || null,
        productName: wp.Product?.productName || null,
        plannedQty,
        totalActualQty,
        progressPercentage:
          plannedQty > 0
            ? parseFloat(((totalActualQty / plannedQty) * 100).toFixed(2))
            : 0,
        productionOrdersCount: wp.productionOrder ? 1 : 0,
        status: wp.status,
        remarks: wp.remarks,
      };
    });
  }

  /**
   * Production Order detailed report with hourly breakdown.
   */
  async getProductionOrderReport(productionOrderId: string) {
    const order = await prisma.productionOrder.findUnique({
      where: { productionOrderId },
      include: {
        Machine: true,
        productItem: true,
        hourlyProductions: true,
      },
    });

    if (!order) {
      throw new ApiError(404, `Production Order with ID ${productionOrderId} not found`);
    }

    const totalQtyProduced = order.hourlyProductions.reduce(
      (sum, hp) => sum + Math.max(0, Number(hp.totalQtyProduced || 0) - Number(hp.totalRejectQty || 0)),
      0
    );

    const targetQty = Number(order.targetQty);

    const hourEntriesMap = new Map<number, { qtyProduced: number; createdAt: any; updatedAt: any }>();
    order.hourlyProductions.forEach((hp) => {
      if (Array.isArray(hp.hourlyEntries)) {
        (hp.hourlyEntries as any[]).forEach((e) => {
          const hIdx = Number(e.hourIndex);
          const current = hourEntriesMap.get(hIdx) || { qtyProduced: 0, createdAt: hp.createdAt, updatedAt: hp.updatedAt };
          current.qtyProduced += Math.max(0, Number(e.qtyProduced || 0) - Number(e.rejectQty || 0));
          hourEntriesMap.set(hIdx, current);
        });
      }
    });

    const hourlyBreakdown = Array.from({ length: 24 }, (_, i) => {
      const hour = i + 1;
      const log = hourEntriesMap.get(hour);
      return {
        hourIndex: hour,
        qtyProduced: log ? log.qtyProduced : 0,
        loggedAt: log ? log.createdAt : null,
        updatedAt: log ? log.updatedAt : null,
      };
    });

    return {
      productionOrderId: order.productionOrderId,
      orderDate: order.orderDate,
      machineId: order.machineMachineId,
      machineName: order.Machine?.machineName || "N/A",
      productItemId: order.productItemId.toString(),
      productCode: order.productItem.productCode,
      productName: order.productItem.productName,
      targetQty,
      uom: order.uom,
      weeklyProgramId: null,
      status: order.status,
      remarks: order.remarks,
      totalQtyProduced,
      remainingQty: Math.max(0, targetQty - totalQtyProduced),
      progressPercentage:
        targetQty > 0
          ? parseFloat(((totalQtyProduced / targetQty) * 100).toFixed(2))
          : 0,
      hourlyBreakdown,
    };
  }

  /**
   * Daily Production Report with server-side pagination and filters.
   */
  async getDailyProductionReport(params?: {
    startDate?: string;
    endDate?: string;
    machineId?: string;
    shiftId?: string;
    includePlanned?: boolean | string;
    page?: number | string;
    limit?: number | string;
  }) {
    const page = Math.max(1, parseInt(String(params?.page || 1), 10));
    const limit = Math.max(1, parseInt(String(params?.limit || 25), 10));
    const includePlanned = params?.includePlanned === true || params?.includePlanned === "true";
    const startDate = params?.startDate;
    const endDate = params?.endDate;
    const machineId = params?.machineId;
    const shiftId = params?.shiftId;

    const dateCondition: any = {};
    if (startDate) {
      const [sy, sm, sd] = startDate.split("-").map(Number);
      dateCondition.gte = new Date(Date.UTC(sy, sm - 1, sd));
    }
    if (endDate) {
      const [ey, em, ed] = endDate.split("-").map(Number);
      dateCondition.lte = new Date(Date.UTC(ey, em - 1, ed));
    }

    const hpWhere: any = {};
    if (Object.keys(dateCondition).length > 0) {
      hpWhere.productionDate = dateCondition;
    }
    if (machineId) {
      hpWhere.machineId = machineId;
    }

    const getShiftLabel = (s?: string | null): "Day Shift" | "Night Shift" => {
      if (!s) return "Day Shift";
      const up = String(s).toUpperCase();
      if (up.includes("NIGHT") || up === "2" || up === "S2" || up.includes("EVENING")) return "Night Shift";
      return "Day Shift";
    };

    const targetShiftLabel = shiftId ? getShiftLabel(shiftId) : null;

    const [hourlyRecords, dailyPlans] = await Promise.all([
      prisma.hourlyProduction.findMany({
        where: hpWhere,
        include: {
          machine: true,
          productionOrder: {
            include: {
              productItem: true,
              Machine: true,
            },
          },
          dailyPlan: {
            include: {
              dailyPlanOperators: {
                include: {
                  employee: true,
                },
              },
            },
          },
        },
        orderBy: [
          { productionDate: "desc" },
          { hourlyProductionId: "desc" },
        ],
      }),
      includePlanned
        ? prisma.dailyProductionPlan.findMany({
            where: {
              ...(Object.keys(dateCondition).length > 0 ? { productionDate: dateCondition } : {}),
              ...(machineId ? { machineId } : {}),
            },
            include: {
              machine: true,
              productionOrder: {
                include: {
                  productItem: true,
                  Machine: true,
                },
              },
              dailyPlanOperators: {
                include: {
                  employee: true,
                },
              },
            },
            orderBy: [{ productionDate: "desc" }],
          })
        : Promise.resolve([]),
    ]);

    const operatorIds = [...new Set(hourlyRecords.map((r) => r.operatorId).filter(Boolean))].map((id) => {
      try {
        return BigInt(id as string);
      } catch {
        return null;
      }
    }).filter(Boolean) as bigint[];

    const operatorMap = new Map<string, string>();
    if (operatorIds.length > 0) {
      const emps = await prisma.employee.findMany({
        where: { id: { in: operatorIds } },
        select: { id: true, fullName: true },
      });
      emps.forEach((e) => operatorMap.set(e.id.toString(), e.fullName || ""));
    }

    const grouped: Record<string, {
      id: string;
      date: string;
      machineId: string;
      machineName: string;
      shiftId: string;
      shiftName: "Day Shift" | "Night Shift";
      operatorName: string;
      productionOrderId: string;
      productionOrder: string;
      productName: string;
      status: string;
      target: number;
      machineCapacity: number;
      produced: number;
      rejected: number;
      scrap: number;
    }> = {};

    hourlyRecords.forEach((hp) => {
      const shift = getShiftLabel(hp.shiftId);
      if (targetShiftLabel && shift !== targetShiftLabel) return;

      const hDate = hp.productionDate ? hp.productionDate.toISOString().split("T")[0] : "";
      if (!hDate) return;

      const mName = hp.machine?.machineName || hp.machineId || "Unknown";
      const poNum = hp.productionOrder?.productionOrderId || hp.productionOrderId || "-";
      const prodName = hp.productionOrder?.productItem?.productName || "-";

      const ops = new Set<string>();
      if (hp.operatorId) {
        const name = operatorMap.get(hp.operatorId);
        if (name) ops.add(name);
      }
      if (hp.dailyPlan?.dailyPlanOperators && hp.dailyPlan.dailyPlanOperators.length > 0) {
        hp.dailyPlan.dailyPlanOperators.forEach((dpo) => {
          if (dpo.employee?.fullName) ops.add(dpo.employee.fullName);
        });
      }
      if (Array.isArray(hp.hourlyEntries)) {
        (hp.hourlyEntries as any[]).forEach((e) => {
          if (e.operatorName && e.operatorName !== "—" && e.operatorName !== "Unknown") {
            ops.add(e.operatorName);
          }
        });
      }
      const resolvedOp = ops.size > 0 ? Array.from(ops).join(", ") : "—";

      const shiftTarget = Number(hp.dailyPlan?.plannedQty || hp.productionOrder?.targetQty || 0);
      const productCapacity = Number(hp.productionOrder?.productItem?.capacityLitres || 0);

      const key = `${hDate}_${mName}_${shift}_${poNum}_${prodName}`;
      if (!grouped[key]) {
        grouped[key] = {
          id: key,
          date: hDate,
          machineId: hp.machineId,
          machineName: mName,
          shiftId: hp.shiftId,
          shiftName: shift,
          operatorName: resolvedOp,
          productionOrderId: poNum,
          productionOrder: poNum,
          productName: prodName,
          status: hp.status || hp.productionOrder?.status || "IN_PROGRESS",
          target: shiftTarget,
          machineCapacity: productCapacity,
          produced: 0,
          rejected: 0,
          scrap: 0,
        };
      } else {
        if (grouped[key].operatorName === "—" && resolvedOp !== "—") {
          grouped[key].operatorName = resolvedOp;
        }
        if (shiftTarget > 0 && grouped[key].target === 0) {
          grouped[key].target = shiftTarget;
        }
        if (productCapacity > 0 && grouped[key].machineCapacity === 0) {
          grouped[key].machineCapacity = productCapacity;
        }
      }

      let grossQty = Number(hp.totalQtyProduced || 0);
      let rejectQty = Number(hp.totalRejectQty || 0);
      let scrapQty = Number(hp.totalScrapQty || 0);

      if (grossQty === 0 && Array.isArray(hp.hourlyEntries) && hp.hourlyEntries.length > 0) {
        grossQty = (hp.hourlyEntries as any[]).reduce((s, e) => s + Number(e.qtyProduced || 0), 0);
        rejectQty = (hp.hourlyEntries as any[]).reduce((s, e) => s + Number(e.rejectQty || 0), 0);
        scrapQty = (hp.hourlyEntries as any[]).reduce((s, e) => s + Number(e.scrapQty || 0), 0);
      }

      const netProduced = Math.max(0, grossQty - rejectQty);
      grouped[key].produced += netProduced;
      grouped[key].rejected += rejectQty;
      grouped[key].scrap += scrapQty;
    });

    if (includePlanned && Array.isArray(dailyPlans)) {
      dailyPlans.forEach((dp) => {
        const shift = getShiftLabel(dp.shiftId);
        if (targetShiftLabel && shift !== targetShiftLabel) return;

        const dDate = dp.productionDate ? dp.productionDate.toISOString().split("T")[0] : "";
        if (!dDate) return;

        const mName = dp.machine?.machineName || dp.machineId || "Unknown";
        const poNum = dp.productionOrder?.productionOrderId || dp.productionOrderId || "-";
        const prodName = dp.productionOrder?.productItem?.productName || "-";

        const key = `${dDate}_${mName}_${shift}_${poNum}_${prodName}`;
        if (!grouped[key]) {
          const ops = new Set<string>();
          if (dp.dailyPlanOperators && dp.dailyPlanOperators.length > 0) {
            dp.dailyPlanOperators.forEach((dpo) => {
              if (dpo.employee?.fullName) ops.add(dpo.employee.fullName);
            });
          }
          grouped[key] = {
            id: key,
            date: dDate,
            machineId: dp.machineId,
            machineName: mName,
            shiftId: dp.shiftId,
            shiftName: shift,
            operatorName: ops.size > 0 ? Array.from(ops).join(", ") : "—",
            productionOrderId: poNum,
            productionOrder: poNum,
            productName: prodName,
            status: dp.status || "PLANNED",
            target: Number(dp.plannedQty || 0),
            machineCapacity: Number(dp.productionOrder?.productItem?.capacityLitres || 0),
            produced: 0,
            rejected: 0,
            scrap: 0,
          };
        }
      });
    }

    const sortedKeys = Object.keys(grouped).sort((a, b) => b.localeCompare(a));
    const allRows = sortedKeys.map((key) => {
      const vals = grouped[key];
      const eff = vals.target > 0 ? ((vals.produced / vals.target) * 100).toFixed(1) : "0.0";
      const effNum = Number(eff);

      let calculatedStatus = "Very Low";
      if (vals.target === 0 && vals.produced === 0) {
        calculatedStatus = vals.status || "Planned";
      } else if (effNum >= 100) {
        calculatedStatus = "High";
      } else if (effNum >= 80) {
        calculatedStatus = "Medium";
      } else if (effNum >= 60) {
        calculatedStatus = "Low";
      } else {
        calculatedStatus = "Very Low";
      }

      return {
        ...vals,
        eff,
        status: calculatedStatus,
      };
    });

    const total = allRows.length;
    const totalPages = Math.ceil(total / limit) || 1;
    const paginatedData = allRows.slice((page - 1) * limit, page * limit);

    return {
      data: paginatedData,
      total,
      page,
      limit,
      totalPages,
    };
  }

  /**
   * Sales Order Report.
   */
  async getSalesOrderReport(
    startDate?: string,
    endDate?: string,
    orderNo?: string,
    customerId?: string,
    status?: string,
    salesPersonName?: string,
    orderType?: string,
    productionStatus?: string,
    page: number = 1,
    limit: number = 10
  ) {
    const pageNum = Math.max(1, Number(page) || 1);
    const limitNum = Math.max(1, Number(limit) || 10);

    const start = startDate ? new Date(startDate) : undefined;
    const end = endDate ? new Date(endDate) : undefined;

    const whereClause: any = {};

    if (start || end) {
      whereClause.orderDate = {};
      if (start) {
        start.setHours(0, 0, 0, 0);
        whereClause.orderDate.gte = start;
      }
      if (end) {
        end.setHours(23, 59, 59, 999);
        whereClause.orderDate.lte = end;
      }
    }

    if (orderNo) whereClause.orderNo = { contains: orderNo, mode: 'insensitive' };
    if (customerId) whereClause.customerId = customerId;
    if (status) whereClause.status = status;
    if (salesPersonName) whereClause.salesPersonName = { contains: salesPersonName, mode: 'insensitive' };
    if (orderType) whereClause.orderType = { contains: orderType, mode: 'insensitive' };
    if (productionStatus) whereClause.productionStatus = productionStatus;

    const skip = (pageNum - 1) * limitNum;

    const [total, salesOrders] = await Promise.all([
      prisma.salesOrder.count({ where: whereClause }),
      prisma.salesOrder.findMany({
        where: whereClause,
        orderBy: { orderDate: "desc" },
        skip,
        take: limitNum,
        include: {
          customer: {
            select: {
              displayName: true,
              firmName: true,
              customerCode: true,
            }
          },
          items: {
            include: {
              product: {
                select: { productName: true, productCode: true }
              }
            }
          },
        },
      })
    ]);

    const mappedData = salesOrders.map((so) => {
      return {
        id: so.id,
        orderNo: so.orderNo,
        orderDate: so.orderDate,
        customerName: so.customer?.displayName || so.customer?.firmName || "Unknown",
        customerCode: so.customer?.customerCode || "Unknown",
        itemsCount: so.items.length,
        netAmount: Number(so.netAmount),
        status: so.status,
        totalQty: so.items.reduce((sum, item) => sum + Number(item.quantity), 0),
        totalDiscount: Number(so.totalDiscount || 0),
        orderDiscountType: so.orderDiscountType,
        orderDiscountValue: Number(so.orderDiscountValue || 0),
        totalCgst: Number(so.totalCgst || 0),
        totalSgst: Number(so.totalSgst || 0),
        totalIgst: Number(so.totalIgst || 0),
        items: so.items.map((item: any) => ({
          productName: item.product?.productName || 'Unknown',
          quantity: Number(item.quantity || 0),
          uom: item.product?.uomId || ''
        }))
      };
    });

    return {
      data: mappedData,
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum) || 1
    };
  }

  async getPurchaseOrderReport(
    startDate?: string,
    endDate?: string,
    poNumber?: string,
    supplierId?: number,
    status?: string,
    page: number = 1,
    limit: number = 10
  ) {
    const pageNum = Math.max(1, Number(page) || 1);
    const limitNum = Math.max(1, Number(limit) || 10);

    const start = startDate ? new Date(startDate) : undefined;
    const end = endDate ? new Date(endDate) : undefined;

    const whereClause: any = {};

    if (start || end) {
      whereClause.poDate = {};
      if (start) {
        start.setHours(0, 0, 0, 0);
        whereClause.poDate.gte = start;
      }
      if (end) {
        end.setHours(23, 59, 59, 999);
        whereClause.poDate.lte = end;
      }
    }

    if (poNumber) whereClause.poNumber = { contains: poNumber, mode: 'insensitive' };
    if (supplierId) whereClause.supplierId = supplierId;
    if (status) whereClause.status = status;

    const skip = (pageNum - 1) * limitNum;

    const [total, purchaseOrders] = await Promise.all([
      prisma.purchaseOrder.count({ where: whereClause }),
      prisma.purchaseOrder.findMany({
        where: whereClause,
        orderBy: { poDate: "desc" },
        skip,
        take: limitNum,
        include: {
          supplier: {
            select: {
              displayName: true,
              legalName: true,
              supplierCode: true,
            }
          },
          items: true,
        },
      })
    ]);

    const mappedData = purchaseOrders.map((po) => {
      return {
        id: po.id,
        poNumber: po.poNumber,
        poDate: po.poDate,
        expectedDeliveryDate: po.expectedDeliveryDate,
        supplierName: po.supplier?.displayName || po.supplier?.legalName || "Unknown",
        supplierCode: po.supplier?.supplierCode || "Unknown",
        billingAddress: `${po.billingAddressLine1 || ''} ${po.billingCity || ''} ${po.billingState || ''} ${po.billingPincode || ''}`.trim(),
        shippingAddress: `${po.shippingAddressLine1 || ''} ${po.shippingCity || ''} ${po.shippingState || ''} ${po.shippingPincode || ''}`.trim(),
        itemsCount: po.items.length,
        items: po.items.map((item: any) => ({
          productId: item.productId,
          quantity: Number(item.quantity || 0),
          uom: item.uom || ''
        })),
        totalDiscount: Number(po.totalDiscount || 0),
        totalTax: Number(po.totalTax || 0),
        totalCgst: Number(po.totalCgst || 0),
        totalSgst: Number(po.totalSgst || 0),
        totalIgst: Number(po.totalIgst || 0),
        netAmount: Number(po.netAmount),
        status: po.status,
      };
    });

    return {
      data: mappedData,
      total,
      page: pageNum,
      limit: limitNum,
      totalPages: Math.ceil(total / limitNum) || 1
    };
  }
}

export default new ReportsService();
