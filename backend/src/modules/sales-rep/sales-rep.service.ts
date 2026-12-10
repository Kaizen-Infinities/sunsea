import { prisma } from "../../config/prisma";
import { ApiError } from "../../utils/ApiError";
import { VoucherType, Prisma } from "@prisma/client";
import { accountsService } from "../accounts/accounts.service";
import { STANDARD_LEDGER_CODES } from "../accounts/standardLedgers";
import { deleteFile } from "../../services/storage";

function getStrVal(v: any): string {
  if (!v) return "";
  if (typeof v === "string") return v.trim();
  if (typeof v === "number") return String(v);
  if (typeof v === "object") {
    return (v.label || v.value || v.name || v.city || v.title || "").toString().trim();
  }
  return String(v).trim();
}

function extractAddressDetails(customer: any) {
  let city = "";
  let state = "";
  let pincode = "";
  let addressLine = "";

  if (Array.isArray(customer.addresses) && customer.addresses.length > 0) {
    for (const addrEntry of customer.addresses) {
      let rawAddr = addrEntry.address;
      if (typeof rawAddr === "string") {
        try {
          rawAddr = JSON.parse(rawAddr);
        } catch {
          rawAddr = {};
        }
      }
      if (rawAddr && typeof rawAddr === "object") {
        // Handle both rawAddr.city and nested rawAddr.address.city
        const inner = (rawAddr.address && typeof rawAddr.address === "object") ? rawAddr.address : rawAddr;
        
        const c = getStrVal(inner.city || inner.billingCity || inner.town || inner.district || rawAddr.city || rawAddr.billingCity || addrEntry.label);
        const s = getStrVal(inner.state || inner.billingState || rawAddr.state || rawAddr.billingState || addrEntry.state_code);
        const p = getStrVal(inner.pincode || inner.zip || rawAddr.pincode || rawAddr.zip);
        const a = getStrVal(inner.addressLine1 || inner.addressLine || inner.address1 || inner.line1 || rawAddr.addressLine1 || rawAddr.addressLine);

        if (!city && c && !c.toLowerCase().startsWith("address")) city = c;
        if (!state && s) state = s;
        if (!pincode && p) pincode = p;
        if (!addressLine && a) addressLine = a;
      }
    }
  }

  // Fallbacks on customer object directly
  if (!city) city = getStrVal(customer.billingCity || customer.city || customer.town || customer.district);
  if (!state) state = getStrVal(customer.billingState || customer.state);
  if (!pincode) pincode = getStrVal(customer.billingPincode || customer.pincode);
  if (!addressLine) addressLine = getStrVal(customer.billingAddressLine1 || customer.addressLine1 || customer.address);

  return {
    city: city.trim(),
    state: state.trim(),
    pincode: pincode.trim(),
    addressLine: addressLine.trim(),
  };
}

function formatCustomer(customer: any) {
  if (!customer) return null;

  const addr = extractAddressDetails(customer);

  // Mobile formatting
  let primaryMobile = "";
  if (Array.isArray(customer.mobile) && customer.mobile.length > 0) {
    primaryMobile = customer.mobile[0]?.number || customer.mobile[0]?.value || "";
  } else if (typeof customer.mobile === "string") {
    primaryMobile = customer.mobile;
  } else if (customer.mobile && typeof customer.mobile === "object") {
    primaryMobile = customer.mobile.number || customer.mobile.phone || "";
  }

  return {
    id: customer.id,
    customerCode: customer.customerCode,
    firmName: customer.firmName,
    displayName: customer.displayName,
    mobile: primaryMobile,
    email: customer.email,
    gstin: customer.gstin,
    city: addr.city,
    state: addr.state,
    pincode: addr.pincode,
    addressLine: addr.addressLine,
    outstandingAmount: Number(customer.outstandingAmount || 0),
    ledgerId: customer.accountLedger?.id || null,
    status: customer.status,
    customerType: customer.customerType?.name || "",
    customerGrade: customer.customerGrade?.name || "",
  };
}

export class SalesRepService {
  /**
   * Generate Next Sales Rep Code (e.g. SR-001, SR-002)
   */
  async getNextRepCode(companyId: string): Promise<string> {
    const lastRep = await prisma.salesRep.findFirst({
      where: { companyId },
      orderBy: { createdAt: "desc" },
      select: { repCode: true },
    });

    if (!lastRep || !lastRep.repCode) {
      return "SR-001";
    }

    const match = lastRep.repCode.match(/SR-(\d+)/i);
    if (!match) {
      const count = await prisma.salesRep.count({ where: { companyId } });
      return `SR-${String(count + 1).padStart(3, "0")}`;
    }

    const nextNum = parseInt(match[1], 10) + 1;
    return `SR-${String(nextNum).padStart(3, "0")}`;
  }

  /**
   * List all Sales Reps with pagination, search, status filter, and allocated customer counts
   */
  async getAll(companyId: string, query: {
    page?: number;
    pageSize?: number;
    search?: string;
    status?: string;
    region?: string;
    sortBy?: string;
    sortOrder?: "asc" | "desc" | "default";
  }) {
    const page = Math.max(1, Number(query.page) || 1);
    const pageSize = Math.max(1, Number(query.pageSize) || 15);
    const skip = (page - 1) * pageSize;

    const where: any = { companyId };

    if (query.status && query.status !== "all") {
      where.status = query.status;
    }

    if (query.region && query.region.trim()) {
      where.region = { contains: query.region.trim(), mode: "insensitive" };
    }

    if (query.search && query.search.trim()) {
      const term = query.search.trim();
      where.OR = [
        { repCode: { contains: term, mode: "insensitive" } },
        { region: { contains: term, mode: "insensitive" } },
        { employee: { fullName: { contains: term, mode: "insensitive" } } },
        { employee: { empCode: { contains: term, mode: "insensitive" } } },
        { employee: { mobile: { contains: term, mode: "insensitive" } } },
      ];
    }

    let orderBy: any = { createdAt: "desc" };
    if (query.sortOrder === "asc" || query.sortOrder === "desc") {
      const dir = query.sortOrder;
      if (query.sortBy === "repCode") {
        orderBy = { repCode: dir };
      } else if (query.sortBy === "region") {
        orderBy = { region: dir };
      } else if (query.sortBy === "status") {
        orderBy = { status: dir };
      } else {
        // default sorting on Sales Rep: by Employee's full name
        orderBy = { employee: { fullName: dir } };
      }
    }

    const [total, data, totalSummaryAgg] = await Promise.all([
      prisma.salesRep.count({ where }),
      prisma.salesRep.findMany({
        where,
        skip,
        take: pageSize,
        orderBy,
        include: {
          employee: {
            select: {
              id: true,
              empCode: true,
              fullName: true,
              mobile: true,
              email: true,
              designation: true,
              status: true,
              photoUrl: true,
              role: {
                select: {
                  id: true,
                  name: true,
                  code: true,
                },
              },
            },
          },
          _count: {
            select: {
              allocatedCustomers: true,
            },
          },
          dailyEntries: {
            select: {
              collectedAmount: true,
              paymentMode: true,
              status: true,
            },
          },
        },
      }),
      prisma.salesRepDailyEntry.groupBy({
        by: ["paymentMode"],
        where: { companyId },
        _sum: { collectedAmount: true },
      }),
    ]);

    const repCodes = data.map((r) => `REP-${r.repCode.toUpperCase()}`);
    const ledgers = await prisma.accountLedger.findMany({
      where: {
        OR: [
          { code: { in: repCodes } },
          { group: "Sales Representatives" },
        ],
      },
      select: { id: true, code: true, name: true },
    });
    const ledgerMap = new Map(ledgers.map((l) => [l.code.toUpperCase(), l]));
    const ledgerIds = ledgers.map((l) => l.id);

    // Fetch journal items for Sales Rep ledgers to calculate live net In-Hand balances
    const journalItems = ledgerIds.length > 0
      ? await prisma.journalItem.findMany({
          where: {
            OR: [
              { debitLedgerId: { in: ledgerIds } },
              { creditLedgerId: { in: ledgerIds } },
            ],
          },
          select: {
            debitLedgerId: true,
            creditLedgerId: true,
            debitAmount: true,
            creditAmount: true,
          },
        })
      : [];

    const netInHandMap = new Map<number, number>();
    for (const item of journalItems) {
      if (item.debitLedgerId) {
        const cur = netInHandMap.get(item.debitLedgerId) || 0;
        netInHandMap.set(item.debitLedgerId, cur + Number(item.debitAmount || 0));
      }
      if (item.creditLedgerId) {
        const cur = netInHandMap.get(item.creditLedgerId) || 0;
        netInHandMap.set(item.creditLedgerId, cur - Number(item.creditAmount || 0));
      }
    }

    const formattedData = data.map((rep) => {
      let cashAmount = 0;
      let upiAmount = 0;
      let upiCount = 0;
      let cheque = 0;
      let chequeCount = 0;
      let bankTransfer = 0;
      let totalCollected = 0;

      if (Array.isArray(rep.dailyEntries)) {
        for (const entry of rep.dailyEntries) {
          const amt = Number(entry.collectedAmount || 0);
          totalCollected += amt;
          const mode = (entry.paymentMode || "").toUpperCase();
          if (mode === "CASH") {
            cashAmount += amt;
          } else if (mode === "UPI") {
            upiAmount += amt;
            if (amt > 0) upiCount += 1;
          } else if (mode === "CHEQUE") {
            if (
              entry.status !== "CHEQUE_HANDED_OVER" &&
              entry.status !== "CHEQUE_APPROVED" &&
              entry.status !== "CHEQUE_REJECTED"
            ) {
              cheque += amt;
              if (amt > 0) chequeCount += 1;
            }
          } else if (mode === "BANK_TRANSFER") {
            bankTransfer += amt;
          } else {
            cashAmount += amt;
          }
        }
      }

      const repLedger = ledgerMap.get(`REP-${rep.repCode.toUpperCase()}`);
      const netInHand = repLedger
        ? Math.max(0, netInHandMap.get(repLedger.id) || 0)
        : Math.max(0, cashAmount);
      const netCashOnly = Math.max(0, netInHand - upiAmount);

      const { dailyEntries, ...rest } = rep as any;
      return {
        ...rest,
        employeeId: String(rep.employeeId),
        allocatedCustomerCount: rep._count?.allocatedCustomers || 0,
        cashAmount: netCashOnly,
        upiAmount,
        upiCount,
        cashAndUpiAmount: netInHand,
        inHandBalance: netInHand,
        chequeAmount: cheque,
        chequeCount,
        bankTransferAmount: bankTransfer,
        totalCollectedAmount: totalCollected,
        ledgerId: repLedger?.id || null,
        ledgerCode: repLedger?.code || null,
        employee: rep.employee
          ? {
              ...rep.employee,
              id: String(rep.employee.id),
            }
          : null,
      };
    });

    const totalCash = formattedData.reduce((sum, r) => sum + Number(r.cashAmount || 0), 0);
    const totalUpi = formattedData.reduce((sum, r) => sum + Number(r.upiAmount || 0), 0);
    const totalUpiCount = formattedData.reduce((sum, r) => sum + Number(r.upiCount || 0), 0);
    const totalCashAndUpi = totalCash;
    let totalCheque = 0;
    const totalChequeCount = formattedData.reduce((sum, r) => sum + Number(r.chequeCount || 0), 0);
    let totalBankTransfer = 0;
    let grandTotalCollected = 0;

    for (const group of totalSummaryAgg) {
      const amt = Number(group._sum?.collectedAmount || 0);
      grandTotalCollected += amt;
      const mode = (group.paymentMode || "").toUpperCase();
      if (mode === "CHEQUE") {
        totalCheque += amt;
      } else if (mode === "BANK_TRANSFER") {
        totalBankTransfer += amt;
      }
    }

    return {
      data: formattedData,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
      summary: {
        totalCash,
        totalUpi,
        totalUpiCount,
        totalCashAndUpi,
        totalCheque,
        totalChequeCount,
        totalBankTransfer,
        grandTotalCollected,
      },
    };
  }

  /**
   * Get single Sales Rep by ID with full details and currently allocated customers
   */
  async getById(id: string, companyId: string) {
    const rep = await prisma.salesRep.findFirst({
      where: { id, companyId },
      include: {
        employee: {
          select: {
            id: true,
            empCode: true,
            fullName: true,
            mobile: true,
            email: true,
            designation: true,
            status: true,
            photoUrl: true,
            role: {
              select: {
                id: true,
                name: true,
                code: true,
              },
            },
          },
        },
        allocatedCustomers: {
          include: {
            customer: {
              include: {
                addresses: true,
                customerType: true,
                customerGrade: true,
                accountLedger: { select: { id: true, code: true } },
              },
            },
          },
          orderBy: { allocatedDate: "desc" },
        },
      },
    });

    if (!rep) {
      throw new ApiError(404, "Sales Rep not found");
    }

    const repLedger = await prisma.accountLedger.findFirst({
      where: {
        OR: [
          { code: `REP-${rep.repCode.toUpperCase()}` },
          { name: { contains: `(${rep.repCode})`, mode: "insensitive" } },
        ],
      },
      select: { id: true, code: true, name: true },
    });

    return {
      ...rep,
      employeeId: String(rep.employeeId),
      ledgerId: repLedger?.id || null,
      ledgerCode: repLedger?.code || null,
      employee: rep.employee
        ? {
            ...rep.employee,
            id: String(rep.employee.id),
          }
        : null,
      allocatedCustomers: rep.allocatedCustomers.map((ac) => ({
        allocationId: ac.id,
        allocatedDate: ac.allocatedDate,
        status: ac.status,
        customer: formatCustomer(ac.customer),
      })),
    };
  }

  /**
   * Create a new Sales Rep & auto-create their Account Ledger
   */
  async create(companyId: string, data: {
    repCode?: string | null;
    employeeId: bigint;
    assignedAreas?: string[];
    region?: string | null;
    status?: string;
    remarks?: string | null;
    customerIds?: string[];
  }) {
    const employee = await prisma.employee.findUnique({
      where: { id: data.employeeId },
      select: { id: true, fullName: true, empCode: true },
    });

    if (!employee) {
      throw new ApiError(400, "The selected employee does not exist");
    }

    const existing = await prisma.salesRep.findUnique({
      where: { employeeId: data.employeeId },
      include: { employee: { select: { fullName: true } } },
    });

    if (existing) {
      throw new ApiError(
        400,
        `Employee "${existing.employee?.fullName || employee.fullName}" is already assigned as a Sales Rep (${existing.repCode})`
      );
    }

    if (!data.region || !data.region.trim()) {
      throw new ApiError(400, "Region / Territory is required");
    }

    if (!Array.isArray(data.customerIds) || data.customerIds.length === 0) {
      throw new ApiError(400, "Please allocate at least one customer for this Sales Rep");
    }

    const code = data.repCode?.trim() || (await this.getNextRepCode(companyId));

    const codeExists = await prisma.salesRep.findUnique({
      where: { repCode: code },
    });
    if (codeExists) {
      throw new ApiError(400, `Sales Rep Code "${code}" is already in use`);
    }

    return await prisma.$transaction(async (tx) => {
      const created = await tx.salesRep.create({
        data: {
          companyId,
          repCode: code,
          employeeId: data.employeeId,
          assignedAreas: data.assignedAreas || [],
          region: data.region || null,
          status: data.status || "Active",
          remarks: data.remarks || null,
        },
        include: {
          employee: {
            select: {
              id: true,
              empCode: true,
              fullName: true,
              mobile: true,
              email: true,
            },
          },
        },
      });

      // Auto-create / ensure the Sales Rep Ledger in Chart of Accounts
      let repLedgerId: number | null = null;
      let repLedgerCode: string | null = null;
      try {
        const ledger = await accountsService.ensureSalesRepLedger(created, tx);
        repLedgerId = ledger.id;
        repLedgerCode = ledger.code;
      } catch (e) {
        console.warn("Failed to auto-create sales rep ledger:", e);
      }

      if (Array.isArray(data.customerIds) && data.customerIds.length > 0) {
        const uniqueCustomerIds = [...new Set(data.customerIds)];
        const validCustomers = await tx.customer.findMany({
          where: {
            id: { in: uniqueCustomerIds },
            companyId,
            deletedAt: null,
          },
          select: { id: true },
        });

        if (validCustomers.length > 0) {
          const allocations = validCustomers.map((c) => ({
            salesRepId: created.id,
            customerId: c.id,
            companyId,
            status: "Active",
          }));

          await tx.salesRepCustomer.createMany({
            data: allocations,
            skipDuplicates: true,
          });
        }
      }

      const createdCount = Array.isArray(data.customerIds) ? data.customerIds.length : 0;

      return {
        ...created,
        employeeId: String(created.employeeId),
        allocatedCustomerCount: createdCount,
        ledgerId: repLedgerId,
        ledgerCode: repLedgerCode,
        employee: created.employee
          ? {
              ...created.employee,
              id: String(created.employee.id),
            }
          : null,
      };
    });
  }

  /**
   * Update Sales Rep details & optionally synchronise customer allocations
   */
  async update(id: string, companyId: string, data: {
    assignedAreas?: string[];
    region?: string | null;
    status?: string;
    remarks?: string | null;
    customerIds?: string[];
  }) {
    const existing = await prisma.salesRep.findFirst({
      where: { id, companyId },
    });

    if (!existing) {
      throw new ApiError(404, "Sales Rep not found");
    }

    return await prisma.$transaction(async (tx) => {
      const updated = await tx.salesRep.update({
        where: { id },
        data: {
          assignedAreas: data.assignedAreas !== undefined ? data.assignedAreas : (existing.assignedAreas ?? []),
          region: data.region !== undefined ? data.region : existing.region,
          status: data.status !== undefined ? data.status : existing.status,
          remarks: data.remarks !== undefined ? data.remarks : existing.remarks,
        },
        include: {
          employee: {
            select: {
              id: true,
              empCode: true,
              fullName: true,
              mobile: true,
              email: true,
              designation: true,
            },
          },
        },
      });

      // Synchronize Sales Rep Ledger details
      let repLedgerId: number | null = null;
      let repLedgerCode: string | null = null;
      try {
        const ledger = await accountsService.ensureSalesRepLedger(updated, tx);
        repLedgerId = ledger.id;
        repLedgerCode = ledger.code;
      } catch (e) {
        console.warn("Failed to update sales rep ledger:", e);
      }

      if (Array.isArray(data.customerIds)) {
        const uniqueIds = [...new Set(data.customerIds)];
        await tx.salesRepCustomer.deleteMany({
          where: { salesRepId: id },
        });
        if (uniqueIds.length > 0) {
          await tx.salesRepCustomer.createMany({
            data: uniqueIds.map((custId) => ({
              salesRepId: id,
              customerId: custId,
              companyId,
              status: "Active",
            })),
          });
        }
      }

      const activeCount = await tx.salesRepCustomer.count({
        where: { salesRepId: id, status: "Active" },
      });

      return {
        ...updated,
        employeeId: String(updated.employeeId),
        allocatedCustomerCount: activeCount,
        ledgerId: repLedgerId,
        ledgerCode: repLedgerCode,
        employee: updated.employee
          ? {
              ...updated.employee,
              id: String(updated.employee.id),
            }
          : null,
      };
    });
  }

  /**
   * Delete a Sales Rep (Blocked if financial ledger entries or daily logs exist)
   */
  async delete(id: string, companyId: string) {
    const existing = await prisma.salesRep.findFirst({
      where: { id, companyId },
      include: {
        employee: {
          select: { id: true, fullName: true, empCode: true },
        },
      },
    });

    if (!existing) {
      throw new ApiError(404, "Sales Rep not found");
    }

    const repDisplayName = existing.employee?.fullName || existing.repCode;

    // 1. Check if Sales Rep has an associated Account Ledger with journal transactions
    const ledgerCode = `REP-${existing.repCode.toUpperCase()}`;
    const repLedger = await prisma.accountLedger.findFirst({
      where: {
        OR: [
          { code: ledgerCode },
          { name: { contains: `(${existing.repCode})`, mode: "insensitive" } },
        ],
      },
    });

    if (repLedger) {
      const journalItemCount = await prisma.journalItem.count({
        where: {
          OR: [
            { debitLedgerId: repLedger.id },
            { creditLedgerId: repLedger.id },
          ],
        },
      });

      if (journalItemCount > 0) {
        throw new ApiError(
          400,
          `Cannot delete Sales Representative "${repDisplayName}". There are ${journalItemCount} financial ledger entry(ies) recorded in their name. To preserve accounting integrity, this Sales Rep cannot be deleted.`
        );
      }
    }

    // 2. Check if Sales Rep has actual financial collection entries (collectedAmount > 0)
    const financialCollectionsCount = await prisma.salesRepDailyEntry.count({
      where: {
        salesRepId: id,
        collectedAmount: { gt: 0 },
      },
    });

    if (financialCollectionsCount > 0) {
      throw new ApiError(
        400,
        `Cannot delete Sales Representative "${repDisplayName}". There are ${financialCollectionsCount} payment collection entry(ies) recorded under their name.`
      );
    }

    // 3. Safe deletion: Clean up allocations, unassign uncollected reminders, remove unused ledger
    await prisma.$transaction(async (tx) => {
      // Remove any customer allocations for this rep
      await tx.salesRepCustomer.deleteMany({
        where: { salesRepId: id },
      });

      // Unassign any remaining pending/follow-up reminders
      await tx.salesRepDailyEntry.updateMany({
        where: { salesRepId: id },
        data: { salesRepId: null },
      });

      // Remove unused ledger if it has 0 journal transactions
      if (repLedger) {
        try {
          await tx.accountLedger.delete({
            where: { id: repLedger.id },
          });
        } catch {
          // If referenced elsewhere, soft deactivate
          await tx.accountLedger.update({
            where: { id: repLedger.id },
            data: { isActive: false },
          });
        }
      }

      // Delete the Sales Rep record
      await tx.salesRep.delete({
        where: { id },
      });
    });

    return { success: true, message: "Sales Rep deleted successfully" };
  }

  /**
   * Fetch active customers matching specific areas/cities
   */
  async getCustomersByAreas(companyId: string, query: {
    areas?: string[];
    city?: string;
    search?: string;
  }) {
    const where: any = {
      deletedAt: null,
    };

    if (companyId) {
      where.companyId = companyId;
    }

    if (query.search && query.search.trim()) {
      const term = query.search.trim();
      where.OR = [
        { firmName: { contains: term, mode: "insensitive" } },
        { displayName: { contains: term, mode: "insensitive" } },
        { customerCode: { contains: term, mode: "insensitive" } },
      ];
    }

    let customers = await prisma.customer.findMany({
      where,
      orderBy: { firmName: "asc" },
      include: {
        addresses: true,
        customerType: true,
        customerGrade: true,
        accountLedger: { select: { id: true, code: true } },
      },
    });

    // If companyId was constrained but returned 0 results, search all non-deleted customers
    if (customers.length === 0 && companyId) {
      const fallbackWhere: any = { deletedAt: null };
      if (query.search && query.search.trim()) {
        const term = query.search.trim();
        fallbackWhere.OR = [
          { firmName: { contains: term, mode: "insensitive" } },
          { displayName: { contains: term, mode: "insensitive" } },
          { customerCode: { contains: term, mode: "insensitive" } },
        ];
      }
      customers = await prisma.customer.findMany({
        where: fallbackWhere,
        orderBy: { firmName: "asc" },
        include: {
          addresses: true,
          customerType: true,
          customerGrade: true,
          accountLedger: { select: { id: true, code: true } },
        },
      });
    }

    let formatted = customers.map(formatCustomer).filter(Boolean) as any[];

    if (query.city && query.city.trim()) {
      const cityFilter = query.city.trim().toLowerCase();
      formatted = formatted.filter((c) => {
        const cCity = (c?.city || "").toLowerCase().trim();
        const cAddr = (c?.addressLine || "").toLowerCase().trim();
        const cFirm = (c?.firmName || "").toLowerCase().trim();
        const cDisplay = (c?.displayName || "").toLowerCase().trim();
        return cCity.includes(cityFilter) || cAddr.includes(cityFilter) || cFirm.includes(cityFilter) || cDisplay.includes(cityFilter);
      });
    } else if (Array.isArray(query.areas) && query.areas.length > 0) {
      const areaList = query.areas.map((a) => a.trim().toLowerCase()).filter(Boolean);
      if (areaList.length > 0) {
        formatted = formatted.filter((c) => {
          const cCity = (c?.city || "").toLowerCase().trim();
          const cState = (c?.state || "").toLowerCase().trim();
          const cAddr = (c?.addressLine || "").toLowerCase().trim();
          const cFirm = (c?.firmName || "").toLowerCase().trim();
          const cDisplay = (c?.displayName || "").toLowerCase().trim();

          return areaList.some((area) => {
            if (!area) return false;
            if (cCity && (cCity.includes(area) || area.includes(cCity))) return true;
            if (cAddr.includes(area) || cFirm.includes(area) || cDisplay.includes(area) || cState.includes(area)) return true;
            return false;
          });
        });
      }
    }

    return formatted;
  }

  /**
   * Get allocated customers for a Sales Rep (with search & filters)
   */
  async getAllocatedCustomers(repId: string, companyId: string, query: {
    search?: string;
    city?: string;
  }) {
    const where: any = {
      salesRepId: repId,
      companyId,
    };

    if (query.search && query.search.trim()) {
      const term = query.search.trim();
      where.customer = {
        OR: [
          { firmName: { contains: term, mode: "insensitive" } },
          { displayName: { contains: term, mode: "insensitive" } },
          { customerCode: { contains: term, mode: "insensitive" } },
          { gstin: { contains: term, mode: "insensitive" } },
        ],
      };
    }

    const allocations = await prisma.salesRepCustomer.findMany({
      where,
      orderBy: { allocatedDate: "desc" },
      include: {
        customer: {
          include: {
            addresses: true,
            customerType: true,
            customerGrade: true,
            accountLedger: { select: { id: true, code: true } },
          },
        },
      },
    });

    const formatted = allocations.map((a) => ({
      allocationId: a.id,
      allocatedDate: a.allocatedDate,
      status: a.status,
      ...formatCustomer(a.customer),
    }));

    if (query.city && query.city.trim()) {
      const cityFilter = query.city.trim().toLowerCase();
      return formatted.filter((c) => c.city && c.city.toLowerCase().includes(cityFilter));
    }

    return formatted;
  }

  /**
   * Get available customers NOT yet assigned to this Sales Rep (with search & filters)
   */
  async getAvailableCustomers(repId: string, companyId: string, query: {
    search?: string;
    city?: string;
    onlyAssignedAreas?: boolean;
  }) {
    const allocated = await prisma.salesRepCustomer.findMany({
      where: { salesRepId: repId },
      select: { customerId: true },
    });
    const allocatedIds = allocated.map((a) => a.customerId);

    let areaCities: string[] = [];
    if (query.onlyAssignedAreas) {
      const rep = await prisma.salesRep.findUnique({
        where: { id: repId },
        select: { assignedAreas: true },
      });
      if (Array.isArray(rep?.assignedAreas)) {
        areaCities = (rep.assignedAreas as string[]).map((a) => String(a).trim().toLowerCase());
      }
    }

    const where: any = {
      companyId,
      id: { notIn: allocatedIds },
      deletedAt: null,
    };

    if (query.search && query.search.trim()) {
      const term = query.search.trim();
      where.OR = [
        { firmName: { contains: term, mode: "insensitive" } },
        { displayName: { contains: term, mode: "insensitive" } },
        { customerCode: { contains: term, mode: "insensitive" } },
        { gstin: { contains: term, mode: "insensitive" } },
      ];
    }

    let customers = await prisma.customer.findMany({
      where,
      orderBy: { firmName: "asc" },
      take: 250,
      include: {
        addresses: true,
        customerType: true,
        customerGrade: true,
        accountLedger: { select: { id: true, code: true } },
      },
    });

    if (customers.length === 0 && companyId) {
      const fallbackWhere: any = {
        id: { notIn: allocatedIds },
        deletedAt: null,
      };
      if (query.search && query.search.trim()) {
        const term = query.search.trim();
        fallbackWhere.OR = [
          { firmName: { contains: term, mode: "insensitive" } },
          { displayName: { contains: term, mode: "insensitive" } },
          { customerCode: { contains: term, mode: "insensitive" } },
          { gstin: { contains: term, mode: "insensitive" } },
        ];
      }
      customers = await prisma.customer.findMany({
        where: fallbackWhere,
        orderBy: { firmName: "asc" },
        take: 250,
        include: {
          addresses: true,
          customerType: true,
          customerGrade: true,
          accountLedger: { select: { id: true, code: true } },
        },
      });
    }

    let formatted = customers.map(formatCustomer).filter(Boolean);

    if (query.city && query.city.trim()) {
      const cityTerm = query.city.trim().toLowerCase();
      formatted = formatted.filter((c) => {
        const cCity = (c?.city || "").toLowerCase().trim();
        const cAddr = (c?.addressLine || "").toLowerCase().trim();
        const cFirm = (c?.firmName || "").toLowerCase().trim();
        const cDisplay = (c?.displayName || "").toLowerCase().trim();
        return cCity.includes(cityTerm) || cAddr.includes(cityTerm) || cFirm.includes(cityTerm) || cDisplay.includes(cityTerm);
      });
    }

    if (areaCities.length > 0) {
      formatted = formatted.filter((c) => {
        const cCity = (c?.city || "").toLowerCase().trim();
        const cAddr = (c?.addressLine || "").toLowerCase().trim();
        const cFirm = (c?.firmName || "").toLowerCase().trim();
        const cDisplay = (c?.displayName || "").toLowerCase().trim();
        return areaCities.some((a) => cCity.includes(a) || a.includes(cCity) || cAddr.includes(a) || cFirm.includes(a) || cDisplay.includes(a));
      });
    }

    return formatted;
  }

  /**
   * Allocate (Assign) multiple customers to a Sales Rep
   */
  async allocateCustomers(repId: string, companyId: string, customerIds: string[]) {
    const rep = await prisma.salesRep.findFirst({
      where: { id: repId, companyId },
    });

    if (!rep) {
      throw new ApiError(404, "Sales Rep not found");
    }

    if (!Array.isArray(customerIds) || customerIds.length === 0) {
      throw new ApiError(400, "Please select at least one customer to allocate");
    }

    const uniqueCustomerIds = [...new Set(customerIds)];
    const validCustomers = await prisma.customer.findMany({
      where: {
        id: { in: uniqueCustomerIds },
        companyId,
        deletedAt: null,
      },
      select: { id: true },
    });

    if (validCustomers.length === 0) {
      throw new ApiError(400, "None of the selected customers are valid or available in this company");
    }

    const data = validCustomers.map((c) => ({
      salesRepId: repId,
      customerId: c.id,
      companyId,
      status: "Active",
    }));

    const result = await prisma.salesRepCustomer.createMany({
      data,
      skipDuplicates: true,
    });

    return {
      success: true,
      allocatedCount: result.count,
      message: `Successfully allocated ${result.count} customer(s) to ${rep.repCode}`,
    };
  }

  /**
   * Remove (Unassign) customers from a Sales Rep
   */
  async removeCustomers(repId: string, companyId: string, customerIds: string[]) {
    const rep = await prisma.salesRep.findFirst({
      where: { id: repId, companyId },
    });

    if (!rep) {
      throw new ApiError(404, "Sales Rep not found");
    }

    const result = await prisma.salesRepCustomer.deleteMany({
      where: {
        salesRepId: repId,
        companyId,
        customerId: { in: customerIds },
      },
    });

    return {
      success: true,
      removedCount: result.count,
      message: `Successfully removed ${result.count} customer(s) from ${rep.repCode}`,
    };
  }

  /**
   * Get customers for currently logged-in Sales Rep or given employee
   */
  async getCustomersForSalesRepOrEmployee(companyId: string, employeeId?: bigint | null, salesRepId?: string | null) {
    let repId = salesRepId;

    if (!repId && employeeId) {
      const rep = await prisma.salesRep.findUnique({
        where: { employeeId },
        select: { id: true },
      });
      repId = rep?.id;
    }

    if (!repId) {
      return [];
    }

    const allocations = await prisma.salesRepCustomer.findMany({
      where: {
        salesRepId: repId,
        companyId,
        status: "Active",
      },
      include: {
        customer: {
          include: {
            addresses: true,
            customerType: true,
            customerGrade: true,
          },
        },
      },
    });

    return allocations.map((a) => formatCustomer(a.customer)).filter(Boolean);
  }

  async getCollectionEntries(companyId: string, repId: string, paymentMode?: string) {
    const rep = await prisma.salesRep.findFirst({
      where: { id: repId, companyId },
      select: {
        id: true,
        repCode: true,
        employee: { select: { fullName: true, empCode: true } },
      },
    });

    if (!rep) {
      throw new ApiError(404, "Sales Rep not found");
    }

    const modeFilter = paymentMode?.trim().toUpperCase();
    const where: any = {
      companyId,
      salesRepId: repId,
      collectedAmount: { gt: 0 },
    };
    if (modeFilter) {
      where.paymentMode = modeFilter;
    }

    const rows = await prisma.salesRepDailyEntry.findMany({
      where,
      include: {
        customer: {
          select: {
            id: true,
            customerCode: true,
            firmName: true,
            displayName: true,
          },
        },
      },
      orderBy: [{ entryDate: "desc" }, { createdAt: "desc" }],
    });

    const entries = rows.map((r) => ({
      id: r.id,
      entryDate: r.entryDate.toISOString().split("T")[0],
      customerId: r.customerId,
      customerCode: r.customer?.customerCode || "",
      customerName: r.customer?.firmName || r.customer?.displayName || "—",
      paymentMode: r.paymentMode,
      collectedAmount: Number(r.collectedAmount || 0),
      referenceNo: r.referenceNo || null,
      chequePhotoUrl: r.chequePhotoUrl || null,
      remarks: r.remarks || null,
      status: r.status,
    }));

    const totalAmount = entries.reduce((sum, e) => sum + e.collectedAmount, 0);

    return {
      salesRep: {
        id: rep.id,
        repCode: rep.repCode,
        fullName: rep.employee?.fullName || "",
      },
      paymentMode: modeFilter || "ALL",
      totalAmount,
      count: entries.length,
      entries,
    };
  }

  /**
   * Get Daily Collection / Route Sheet for a Sales Rep on a specific date
   */
  async getDailyEntries(companyId: string, repId: string, dateStr: string) {
    const rep = await prisma.salesRep.findFirst({
      where: { id: repId, companyId },
      select: {
        id: true,
        repCode: true,
        employee: { select: { fullName: true, empCode: true } },
      },
    });

    if (!rep) {
      throw new ApiError(404, "Sales Rep not found");
    }

    const targetDate = new Date(dateStr);
    if (isNaN(targetDate.getTime())) {
      throw new ApiError(400, "Invalid date format. Use YYYY-MM-DD");
    }

    const rawEntries = await prisma.salesRepDailyEntry.findMany({
      where: {
        companyId,
        salesRepId: repId,
        entryDate: targetDate,
      },
      include: {
        customer: {
          include: {
            addresses: true,
            customerType: true,
            customerGrade: true,
            accountLedger: { select: { id: true, code: true } },
          },
        },
      },
      orderBy: { createdAt: "asc" },
    });

    let totalCollected = 0;
    let cashAmount = 0;
    let upiAmount = 0;
    let chequeAmount = 0;
    let bankTransferAmount = 0;
    let totalReminders = 0;

    const entries = rawEntries.map((e) => {
      const amt = Number(e.collectedAmount || 0);
      totalCollected += amt;
      const mode = (e.paymentMode || "CASH").toUpperCase();
      if (mode === "CASH") {
        cashAmount += amt;
      } else if (mode === "UPI") {
        upiAmount += amt;
      } else if (mode === "CHEQUE") {
        chequeAmount += amt;
      } else if (mode === "BANK_TRANSFER") {
        bankTransferAmount += amt;
      }
      if (e.promisedDate) totalReminders += 1;

      return {
        id: e.id,
        salesRepId: e.salesRepId,
        customerId: e.customerId,
        entryDate: e.entryDate.toISOString().split("T")[0],
        collectedAmount: amt,
        paymentMode: e.paymentMode,
        referenceNo: e.referenceNo || "",
        chequePhotoUrl: e.chequePhotoUrl || null,
        chequePhotoFileId: e.chequePhotoFileId || null,
        promisedDate: e.promisedDate ? e.promisedDate.toISOString().split("T")[0] : null,
        remarks: e.remarks || "",
        status: e.status,
        customer: formatCustomer(e.customer),
      };
    });

    return {
      salesRep: {
        id: rep.id,
        repCode: rep.repCode,
        fullName: rep.employee?.fullName || "",
        empCode: rep.employee?.empCode || "",
      },
      date: dateStr,
      summary: {
        totalCollected,
        cashAmount,
        upiAmount,
        cashAndUpiAmount: cashAmount + upiAmount,
        chequeAmount,
        bankTransferAmount,
        repInHandAmount: cashAmount,
        totalVisits: entries.length,
        totalReminders,
      },
      entries,
    };
  }

  /**
   * Save (Upsert / Append) Daily Collection & Route Sheet entries
   * Posts standard double-entry RECEIPT vouchers and reduces customer outstanding
   */
  async saveDailyEntries(
    companyId: string,
    repId: string,
    payload: {
      date: string;
      entries: Array<{
        id?: string;
        customerId: string;
        collectedAmount?: number;
        paymentMode?: string;
        referenceNo?: string | null;
        chequePhotoUrl?: string | null;
        chequePhotoFileId?: string | null;
        promisedDate?: string | null;
        remarks?: string | null;
        status?: string;
      }>;
    },
    userId?: string | null
  ) {
    const rep = await prisma.salesRep.findFirst({
      where: { id: repId, companyId },
      include: {
        employee: {
          select: {
            id: true,
            empCode: true,
            fullName: true,
          },
        },
      },
    });

    if (!rep) {
      throw new ApiError(404, "Sales Rep not found");
    }

    const targetDate = new Date(payload.date);
    if (isNaN(targetDate.getTime())) {
      throw new ApiError(400, "Invalid date format. Use YYYY-MM-DD");
    }

    // Verify customer IDs exist
    const custIds = payload.entries.map((e) => e.customerId).filter(Boolean);
    const existingCustomers = await prisma.customer.findMany({
      where: { id: { in: custIds }, companyId, deletedAt: null },
      include: {
        accountLedger: true,
      },
    });
    const customerMap = new Map(existingCustomers.map((c) => [c.id, c]));

    // Ensure standard system ledgers exist
    await accountsService.ensureSystemLedgersExist();
    const cashLedger = await prisma.accountLedger.findUnique({
      where: { code: STANDARD_LEDGER_CODES.CASH },
    });
    const bankLedger = await prisma.accountLedger.findUnique({
      where: { code: STANDARD_LEDGER_CODES.BANK },
    });

    const filesToDelete: string[] = [];

    await prisma.$transaction(async (tx) => {
      // Find max sequence for receipt vouchers to allocate sequentially
      const existingVouchers = await tx.voucher.findMany({
        where: {
          type: VoucherType.RECEIPT,
          voucherNo: { startsWith: "RCT-" },
        },
        select: { voucherNo: true },
      });
      const seqRegex = /^RCT-(\d+)$/;
      let maxSeq = 0;
      for (const v of existingVouchers) {
        const m = v.voucherNo.match(seqRegex);
        if (m) {
          const n = parseInt(m[1], 10);
          if (n > maxSeq) maxSeq = n;
        }
      }

      const repLedger = await accountsService.ensureSalesRepLedger(rep, tx);

      for (const item of payload.entries) {
        const customer = customerMap.get(item.customerId);
        if (!customer) {
          continue;
        }

        const promisedDate =
          item.promisedDate && item.promisedDate.trim()
            ? new Date(item.promisedDate)
            : null;

        const newMode = (item.paymentMode || "CASH").toUpperCase();
        const newAmount = Math.max(0, Number(item.collectedAmount || 0));
        // Cheque collections are logged for tracking & photo proof only; they must NOT be added/credited to the customer ledger.
        const affectsCustomerLedger = newMode !== "CHEQUE" && newMode !== "FOLLOWUP_ONLY";
        const newLedgerImpact = affectsCustomerLedger ? newAmount : 0;

        // Cash & UPI debit Sales Rep Ledger (so both appear in Rep Ledger); Bank Transfer debits Main Bank Account directly.
        const contraLedgerId =
          newMode === "BANK_TRANSFER"
            ? bankLedger?.id || repLedger?.id || cashLedger?.id
            : repLedger?.id || cashLedger?.id;

        const nextChequePhotoUrl = newMode === "CHEQUE" ? item.chequePhotoUrl || null : null;
        const nextChequePhotoFileId = newMode === "CHEQUE" ? item.chequePhotoFileId || null : null;
        const nextStatus =
          newMode === "CHEQUE" && newAmount > 0
            ? "CHEQUE_PENDING"
            : item.status === "CHEQUE_PENDING"
              ? "COMPLETED"
              : item.status || "COMPLETED";

        let entryId: string;
        let prevLedgerImpact = 0;
        let prevCustomerId: string | null = null;

        if (item.id) {
          // Find existing entry
          const prevEntry = await tx.salesRepDailyEntry.findFirst({
            where: { id: item.id, salesRepId: repId, companyId },
          });

          if (prevEntry) {
            const prevAmt = Math.max(0, Number(prevEntry.collectedAmount || 0));
            const prevMode = (prevEntry.paymentMode || "CASH").toUpperCase();
            const prevAffectedLedger = prevMode !== "CHEQUE" && prevMode !== "FOLLOWUP_ONLY";
            prevLedgerImpact = prevAffectedLedger ? prevAmt : 0;
            prevCustomerId = prevEntry.customerId;

            if (
              prevEntry.chequePhotoUrl &&
              prevEntry.chequePhotoUrl !== nextChequePhotoUrl
            ) {
              filesToDelete.push(prevEntry.chequePhotoFileId || prevEntry.chequePhotoUrl);
            }
          }

          await tx.salesRepDailyEntry.updateMany({
            where: {
              id: item.id,
              salesRepId: repId,
              companyId,
            },
            data: {
              customerId: item.customerId,
              entryDate: targetDate,
              collectedAmount: newAmount,
              paymentMode: newMode,
              referenceNo: item.referenceNo || null,
              chequePhotoUrl: nextChequePhotoUrl,
              chequePhotoFileId: nextChequePhotoFileId,
              promisedDate,
              remarks: item.remarks || null,
              status: nextStatus,
            },
          });
          entryId = item.id;
        } else {
          // Create new row
          const created = await tx.salesRepDailyEntry.create({
            data: {
              companyId,
              salesRepId: repId,
              customerId: item.customerId,
              entryDate: targetDate,
              collectedAmount: newAmount,
              paymentMode: newMode,
              referenceNo: item.referenceNo || null,
              chequePhotoUrl: nextChequePhotoUrl,
              chequePhotoFileId: nextChequePhotoFileId,
              promisedDate,
              remarks: item.remarks || null,
              status: nextStatus,
            },
          });
          entryId = created.id;
        }

        // 1. Update customer outstanding amount in database & auto-resolve pending reminders (only for ledger-affecting modes)
        if (newLedgerImpact > 0) {
          // Auto-resolve any previous open reminders for this customer when payment is collected
          await tx.salesRepDailyEntry.updateMany({
            where: {
              companyId,
              customerId: item.customerId,
              status: { notIn: ["RESOLVED", "CANCELLED"] },
              id: { not: entryId },
              promisedDate: { not: null, lte: targetDate },
            },
            data: { status: "RESOLVED" },
          });
        }

        if (prevCustomerId && prevCustomerId !== item.customerId) {
          // Customer was changed: revert previous customer balance
          if (prevLedgerImpact > 0) {
            await tx.customer.update({
              where: { id: prevCustomerId },
              data: { outstandingAmount: { increment: prevLedgerImpact } },
            });
          }
          // Decrement new customer balance
          if (newLedgerImpact > 0) {
            await tx.customer.update({
              where: { id: item.customerId },
              data: { outstandingAmount: { decrement: newLedgerImpact } },
            });
          }
        } else {
          // Same customer or new entry: adjust the net ledger difference
          const diff = newLedgerImpact - prevLedgerImpact;
          if (diff !== 0) {
            await tx.customer.update({
              where: { id: item.customerId },
              data: { outstandingAmount: { decrement: diff } },
            });
          }
        }

        // 2. Ensure customer ledger exists
        const custLedger = await accountsService.ensureCustomerLedger(customer, tx);

        // 3. Manage linked double-entry Receipt Voucher (skipped for CHEQUE)
        const linkedVoucher = await tx.voucher.findFirst({
          where: {
            refDocType: "SALES_REP_COLLECTION",
            refDocId: entryId,
          },
          include: { items: true },
        });

        const repDisplayName = rep.employee?.fullName || rep.repCode;
        const refNote = item.referenceNo ? ` [Ref: ${item.referenceNo}]` : "";

        if (newLedgerImpact > 0 && contraLedgerId && custLedger) {
          const narration = `Collection of ₹${newLedgerImpact.toFixed(2)} received from ${customer.firmName} (${customer.customerCode}) by ${repDisplayName}${refNote}`;

          if (linkedVoucher) {
            // Update existing voucher
            await tx.voucher.update({
              where: { id: linkedVoucher.id },
              data: {
                date: targetDate,
                narration,
              },
            });

            // Replace journal items
            await tx.journalItem.deleteMany({ where: { voucherId: linkedVoucher.id } });
            await tx.journalItem.createMany({
              data: [
                {
                  voucherId: linkedVoucher.id,
                  debitLedgerId: contraLedgerId,
                  debitAmount: new Prisma.Decimal(newLedgerImpact),
                  creditAmount: new Prisma.Decimal(0),
                  narration: `Received via ${newMode} by ${repDisplayName}`,
                },
                {
                  voucherId: linkedVoucher.id,
                  creditLedgerId: custLedger.id,
                  debitAmount: new Prisma.Decimal(0),
                  creditAmount: new Prisma.Decimal(newLedgerImpact),
                  narration: `Collection credited for ${customer.firmName}`,
                },
              ],
            });
          } else {
            // Create new Receipt Voucher
            maxSeq += 1;
            const voucherNo = `RCT-${String(maxSeq).padStart(5, "0")}`;

            await tx.voucher.create({
              data: {
                voucherNo,
                type: VoucherType.RECEIPT,
                date: targetDate,
                narration,
                refDocType: "SALES_REP_COLLECTION",
                refDocId: entryId,
                createdBy: userId || null,
                items: {
                  create: [
                    {
                      debitLedgerId: contraLedgerId,
                      debitAmount: new Prisma.Decimal(newLedgerImpact),
                      creditAmount: new Prisma.Decimal(0),
                      narration: `Received via ${newMode} by ${repDisplayName}`,
                    },
                    {
                      creditLedgerId: custLedger.id,
                      debitAmount: new Prisma.Decimal(0),
                      creditAmount: new Prisma.Decimal(newLedgerImpact),
                      narration: `Collection credited for ${customer.firmName}`,
                    },
                  ],
                },
              },
            });
          }
        } else if (newLedgerImpact === 0 && linkedVoucher) {
          // Amount cleared to 0 or switched to CHEQUE: delete voucher and journal items
          await tx.journalItem.deleteMany({ where: { voucherId: linkedVoucher.id } });
          await tx.voucher.delete({ where: { id: linkedVoucher.id } });
        }
      }
    });

    for (const oldFile of filesToDelete) {
      await deleteFile(oldFile);
    }

    return await this.getDailyEntries(companyId, repId, payload.date);
  }

  /**
   * Delete single entry from Daily Route Sheet
   * Reverts customer outstanding and deletes linked receipt voucher
   */
  async deleteDailyEntry(companyId: string, repId: string, entryId: string) {
    const existing = await prisma.salesRepDailyEntry.findFirst({
      where: { id: entryId, salesRepId: repId, companyId },
    });

    if (!existing) {
      throw new ApiError(404, "Entry not found");
    }

    const collectedAmt = Math.max(0, Number(existing.collectedAmount || 0));
    const existingMode = (existing.paymentMode || "CASH").toUpperCase();
    const affectedLedger = existingMode !== "CHEQUE" && existingMode !== "FOLLOWUP_ONLY";

    await prisma.$transaction(async (tx) => {
      // 1. Revert customer outstanding only if this entry had affected the customer ledger
      if (affectedLedger && collectedAmt > 0 && existing.customerId) {
        await tx.customer.update({
          where: { id: existing.customerId },
          data: { outstandingAmount: { increment: collectedAmt } },
        });
      }

      // 2. Delete linked voucher if exists
      const linkedVoucher = await tx.voucher.findFirst({
        where: {
          refDocType: "SALES_REP_COLLECTION",
          refDocId: entryId,
        },
      });

      if (linkedVoucher) {
        await tx.journalItem.deleteMany({ where: { voucherId: linkedVoucher.id } });
        await tx.voucher.delete({ where: { id: linkedVoucher.id } });
      }

      // 3. Delete daily entry
      await tx.salesRepDailyEntry.delete({
        where: { id: entryId },
      });
    });

    if (existing.chequePhotoFileId || existing.chequePhotoUrl) {
      await deleteFile(existing.chequePhotoFileId || existing.chequePhotoUrl);
    }

    return { success: true, message: "Entry deleted successfully" };
  }

  /**
   * Fetch Upcoming Reminders & Promised Visits for Sales Rep(s)
   */
  /**
   * Fetch Upcoming Reminders & Promised Visits for Sales Rep(s)
   * Automatically excludes reminders that have been fulfilled by a subsequent entry
   * on or after the promised date (or during overdue period).
   */
  async getReminders(
    companyId: string,
    repId?: string,
    query?: { startDate?: string; endDate?: string; search?: string }
  ) {
    const where: any = {
      companyId,
      promisedDate: { not: null },
      status: { notIn: ["RESOLVED", "CANCELLED"] },
    };

    if (repId && repId !== "all") {
      where.salesRepId = repId;
    }

    if (query?.startDate) {
      where.promisedDate = { ...(where.promisedDate || {}), gte: new Date(query.startDate) };
    }
    if (query?.endDate) {
      where.promisedDate = { ...(where.promisedDate || {}), lte: new Date(query.endDate) };
    }

    if (query?.search && query.search.trim()) {
      const term = query.search.trim();
      where.OR = [
        { customer: { firmName: { contains: term, mode: "insensitive" } } },
        { customer: { customerCode: { contains: term, mode: "insensitive" } } },
        { customer: { displayName: { contains: term, mode: "insensitive" } } },
        { remarks: { contains: term, mode: "insensitive" } },
        { salesRep: { repCode: { contains: term, mode: "insensitive" } } },
        { salesRep: { employee: { fullName: { contains: term, mode: "insensitive" } } } },
      ];
    }

    const rawReminders = await prisma.salesRepDailyEntry.findMany({
      where,
      include: {
        salesRep: {
          include: {
            employee: {
              select: {
                id: true,
                fullName: true,
                empCode: true,
                mobile: true,
              },
            },
          },
        },
        customer: {
          include: {
            addresses: true,
            customerType: true,
            customerGrade: true,
            accountLedger: { select: { id: true, code: true } },
          },
        },
      },
      orderBy: { promisedDate: "asc" },
      take: 250,
    });

    if (rawReminders.length === 0) {
      return [];
    }

    // Fetch all daily entries for these customers to determine if an entry was recorded on or after the promised/overdue date
    const customerIds = [...new Set(rawReminders.map((r) => r.customerId))];
    const allCustomerEntries = await prisma.salesRepDailyEntry.findMany({
      where: {
        companyId,
        customerId: { in: customerIds },
      },
      select: {
        id: true,
        customerId: true,
        entryDate: true,
        promisedDate: true,
        collectedAmount: true,
        status: true,
        createdAt: true,
      },
      orderBy: { entryDate: "desc" },
    });

    // Filter out reminders that have been fulfilled/actioned on or after the promised date
    const activeReminders = rawReminders.filter((r) => {
      if (r.status === "RESOLVED" || r.status === "CANCELLED") return false;
      if (!r.promisedDate) return false;

      const rPromisedStr = r.promisedDate.toISOString().split("T")[0];
      const rEntryStr = r.entryDate.toISOString().split("T")[0];

      // Check if there is any subsequent entry recorded strictly after this reminder
      const isFulfilled = allCustomerEntries.some((e) => {
        if (e.id === r.id) return false;
        if (e.customerId !== r.customerId) return false;

        const eEntryStr = e.entryDate.toISOString().split("T")[0];
        const isLaterEntry =
          eEntryStr > rEntryStr ||
          (eEntryStr === rEntryStr &&
            new Date(e.createdAt).getTime() > new Date(r.createdAt).getTime());
        if (!isLaterEntry) return false;

        const eAmount = Number(e.collectedAmount || 0);

        // 1. Payment was collected for this customer after the reminder entry
        if (eAmount > 0) {
          return true;
        }

        // 2. Visited / entry recorded on or after the promised date (without a new promised date)
        if (eEntryStr >= rPromisedStr && !e.promisedDate) {
          return true;
        }

        // 3. A newer entry was created that has its own new promised date (supersedes older reminder)
        if (e.promisedDate) {
          return true;
        }

        return false;
      });

      return !isFulfilled;
    });

    return activeReminders.map((r) => ({
      id: r.id,
      salesRepId: r.salesRepId,
      salesRep: r.salesRep ? {
        id: r.salesRep.id,
        repCode: r.salesRep.repCode,
        fullName: r.salesRep.employee?.fullName || "",
        empCode: r.salesRep.employee?.empCode || "",
        mobile: r.salesRep.employee?.mobile || "",
      } : null,
      entryDate: r.entryDate.toISOString().split("T")[0],
      promisedDate: r.promisedDate ? r.promisedDate.toISOString().split("T")[0] : null,
      collectedAmount: Number(r.collectedAmount || 0),
      paymentMode: r.paymentMode,
      referenceNo: r.referenceNo || "",
      remarks: r.remarks || "",
      status: r.status,
      customer: formatCustomer(r.customer),
    }));
  }

  /**
   * Manually Create a Follow-up Reminder
   */
  async createReminder(
    companyId: string,
    payload: {
      customerId: string;
      promisedDate: string;
      salesRepId?: string | null;
      remarks?: string | null;
    }
  ) {
    const customer = await prisma.customer.findFirst({
      where: { id: payload.customerId, companyId },
      select: { id: true, firmName: true, customerCode: true },
    });

    if (!customer) {
      throw new ApiError(404, "Customer not found");
    }

    let finalRepId = payload.salesRepId && payload.salesRepId.trim() ? payload.salesRepId.trim() : null;

    // If no sales rep explicitly provided, try to find customer's allocated rep
    if (!finalRepId) {
      const allocation = await prisma.salesRepCustomer.findFirst({
        where: { customerId: customer.id, companyId },
        select: { salesRepId: true },
      });
      if (allocation) {
        finalRepId = allocation.salesRepId;
      }
    }

    const created = await prisma.salesRepDailyEntry.create({
      data: {
        companyId,
        customerId: customer.id,
        salesRepId: finalRepId,
        entryDate: new Date(),
        promisedDate: new Date(payload.promisedDate),
        collectedAmount: new Prisma.Decimal(0),
        paymentMode: "FOLLOWUP_ONLY",
        remarks: payload.remarks ? payload.remarks.trim() : null,
        status: "PENDING_FOLLOWUP",
      },
      include: {
        salesRep: {
          include: {
            employee: {
              select: { id: true, fullName: true, empCode: true, mobile: true },
            },
          },
        },
        customer: {
          include: {
            addresses: true,
            customerType: true,
            customerGrade: true,
            accountLedger: { select: { id: true, code: true } },
          },
        },
      },
    });

    return {
      id: created.id,
      salesRepId: created.salesRepId,
      salesRep: created.salesRep ? {
        id: created.salesRep.id,
        repCode: created.salesRep.repCode,
        fullName: created.salesRep.employee?.fullName || "",
        empCode: created.salesRep.employee?.empCode || "",
        mobile: created.salesRep.employee?.mobile || "",
      } : null,
      entryDate: created.entryDate.toISOString().split("T")[0],
      promisedDate: created.promisedDate ? created.promisedDate.toISOString().split("T")[0] : null,
      collectedAmount: 0,
      paymentMode: created.paymentMode,
      referenceNo: created.referenceNo || "",
      remarks: created.remarks || "",
      status: created.status,
      customer: formatCustomer(created.customer),
    };
  }

  /**
   * Manually Mark a Reminder as Resolved / Closed
   */
  async getChequeTransfers(
    companyId: string,
    query?: {
      salesRepId?: string;
      status?: string;
      search?: string;
      startDate?: string;
      endDate?: string;
      page?: number;
      pageSize?: number;
    }
  ) {
    const page = Math.max(1, Number(query?.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(query?.pageSize) || 25));
    const skip = (page - 1) * pageSize;

    const baseWhere: any = {
      companyId,
      paymentMode: "CHEQUE",
      collectedAmount: { gt: 0 },
    };

    if (query?.salesRepId && query.salesRepId !== "all") {
      baseWhere.salesRepId = query.salesRepId;
    }
    if (query?.startDate) {
      baseWhere.entryDate = { ...(baseWhere.entryDate || {}), gte: new Date(query.startDate) };
    }
    if (query?.endDate) {
      baseWhere.entryDate = { ...(baseWhere.entryDate || {}), lte: new Date(query.endDate) };
    }

    const where: any = { ...baseWhere };
    if (query?.status && query.status !== "ALL") {
      if (query.status === "CHEQUE_PENDING") {
        where.status = { in: ["CHEQUE_PENDING", "COMPLETED", "PENDING"] };
      } else {
        where.status = query.status;
      }
    }
    if (query?.search && query.search.trim()) {
      const term = query.search.trim();
      where.OR = [
        { referenceNo: { contains: term, mode: "insensitive" } },
        { remarks: { contains: term, mode: "insensitive" } },
        { customer: { firmName: { contains: term, mode: "insensitive" } } },
        { customer: { customerCode: { contains: term, mode: "insensitive" } } },
        { salesRep: { repCode: { contains: term, mode: "insensitive" } } },
        { salesRep: { employee: { fullName: { contains: term, mode: "insensitive" } } } },
      ];
    }

    const [rows, total, allForSummary] = await Promise.all([
      prisma.salesRepDailyEntry.findMany({
        where,
        skip,
        take: pageSize,
        include: {
          salesRep: {
            select: {
              id: true,
              repCode: true,
              employee: { select: { fullName: true, empCode: true } },
            },
          },
          customer: {
            select: {
              id: true,
              customerCode: true,
              firmName: true,
              displayName: true,
            },
          },
        },
        orderBy: [{ entryDate: "desc" }, { createdAt: "desc" }],
      }),
      prisma.salesRepDailyEntry.count({ where }),
      prisma.salesRepDailyEntry.findMany({
        where: baseWhere,
        select: { status: true, collectedAmount: true },
      }),
    ]);

    const summary = {
      totalCount: 0,
      totalAmount: 0,
      pendingCount: 0,
      pendingAmount: 0,
      handedOverCount: 0,
      handedOverAmount: 0,
      approvedCount: 0,
      approvedAmount: 0,
      rejectedCount: 0,
      rejectedAmount: 0,
    };

    for (const r of allForSummary) {
      const amt = Number(r.collectedAmount || 0);
      summary.totalCount += 1;
      summary.totalAmount += amt;
      if (r.status === "CHEQUE_APPROVED") {
        summary.approvedCount += 1;
        summary.approvedAmount += amt;
      } else if (r.status === "CHEQUE_REJECTED") {
        summary.rejectedCount += 1;
        summary.rejectedAmount += amt;
      } else if (r.status === "CHEQUE_HANDED_OVER") {
        summary.handedOverCount += 1;
        summary.handedOverAmount += amt;
      } else {
        summary.pendingCount += 1;
        summary.pendingAmount += amt;
      }
    }

    const entries = rows.map((r) => ({
      id: r.id,
      entryDate: r.entryDate.toISOString().split("T")[0],
      salesRepId: r.salesRepId,
      salesRepCode: r.salesRep?.repCode || "",
      salesRepName: r.salesRep?.employee?.fullName || r.salesRep?.repCode || "—",
      customerId: r.customerId,
      customerCode: r.customer?.customerCode || "",
      customerName: r.customer?.firmName || r.customer?.displayName || "—",
      collectedAmount: Number(r.collectedAmount || 0),
      referenceNo: r.referenceNo || null,
      chequePhotoUrl: r.chequePhotoUrl || null,
      remarks: r.remarks || null,
      status: r.status === "COMPLETED" ? "CHEQUE_PENDING" : r.status,
    }));

    return {
      data: entries,
      entries,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
      summary,
    };
  }

  async updateChequeStatus(
    companyId: string,
    entryId: string,
    payload: {
      status: "CHEQUE_PENDING" | "CHEQUE_HANDED_OVER" | "CHEQUE_APPROVED" | "CHEQUE_REJECTED";
      remarks?: string | null;
    }
  ) {
    const existing = await prisma.salesRepDailyEntry.findFirst({
      where: { id: entryId, companyId, paymentMode: "CHEQUE" },
    });
    if (!existing) {
      throw new ApiError(404, "Cheque entry not found");
    }

    const tagLabel =
      payload.status === "CHEQUE_APPROVED"
        ? "Approved"
        : payload.status === "CHEQUE_REJECTED"
          ? "Rejected"
          : payload.status === "CHEQUE_HANDED_OVER"
            ? "Handed Over"
            : "Pending";

    let nextRemarks = existing.remarks || null;
    if (payload.remarks && payload.remarks.trim()) {
      const note = `[${tagLabel}: ${payload.remarks.trim()}]`;
      nextRemarks = nextRemarks ? `${nextRemarks} | ${note}` : note;
    }

    const updated = await prisma.salesRepDailyEntry.update({
      where: { id: entryId },
      data: {
        status: payload.status,
        remarks: nextRemarks,
      },
    });

    return {
      id: updated.id,
      status: updated.status,
      remarks: updated.remarks,
    };
  }

  async resolveReminder(companyId: string, entryId: string) {
    const entry = await prisma.salesRepDailyEntry.findFirst({
      where: { id: entryId, companyId },
    });

    if (!entry) {
      throw new ApiError(404, "Reminder entry not found");
    }

    await prisma.salesRepDailyEntry.update({
      where: { id: entryId },
      data: { status: "RESOLVED" },
    });

    return { success: true, message: "Reminder marked as resolved" };
  }

  /**
   * Get Current In-Hand Cash Balance and Handover History for a Sales Rep
   */
  async getInHandBalance(companyId: string, repId: string) {
    const rep = await prisma.salesRep.findFirst({
      where: { id: repId, companyId },
      include: {
        employee: { select: { fullName: true, empCode: true } },
      },
    });

    if (!rep) {
      throw new ApiError(404, "Sales Rep not found");
    }

    const repLedger = await accountsService.ensureSalesRepLedger(rep);

    // Calculate live ledger balance from vouchers & journal items
    const vouchers = await prisma.voucher.findMany({
      where: {
        items: {
          some: {
            OR: [
              { debitLedgerId: repLedger.id },
              { creditLedgerId: repLedger.id },
            ],
          },
        },
      },
      include: {
        items: true,
      },
      orderBy: { date: "desc" },
    });

    let totalCollected = 0; // Debits
    let totalHandedOver = 0; // Credits
    const recentHandovers: Array<{
      id: number;
      voucherId: number;
      voucherNo: string;
      date: string;
      amount: number;
      narration: string;
    }> = [];

    for (const v of vouchers) {
      for (const item of v.items) {
        if (item.debitLedgerId === repLedger.id) {
          totalCollected += Number(item.debitAmount || 0);
        }
        if (item.creditLedgerId === repLedger.id) {
          const creditAmt = Number(item.creditAmount || 0);
          totalHandedOver += creditAmt;

          if (v.refDocType === "SALES_REP_HANDOVER" && recentHandovers.length < 20) {
            recentHandovers.push({
              id: item.id,
              voucherId: v.id,
              voucherNo: v.voucherNo,
              date: v.date.toISOString().split("T")[0],
              amount: creditAmt,
              narration: v.narration || item.narration || "",
            });
          }
        }
      }
    }

    const inHandBalance = Math.max(0, totalCollected - totalHandedOver);

    const modeBreakdown = await prisma.salesRepDailyEntry.groupBy({
      by: ["paymentMode"],
      where: {
        companyId,
        salesRepId: repId,
        collectedAmount: { gt: 0 },
        status: { notIn: ["CHEQUE_HANDED_OVER", "CHEQUE_APPROVED", "CHEQUE_REJECTED"] },
      },
      _sum: { collectedAmount: true },
      _count: { id: true },
    });

    const pendingChequeRows = await prisma.salesRepDailyEntry.findMany({
      where: {
        companyId,
        salesRepId: repId,
        paymentMode: "CHEQUE",
        collectedAmount: { gt: 0 },
        status: { notIn: ["CHEQUE_HANDED_OVER", "CHEQUE_APPROVED", "CHEQUE_REJECTED"] },
      },
      include: {
        customer: {
          select: {
            customerCode: true,
            firmName: true,
            displayName: true,
          },
        },
      },
      orderBy: [{ entryDate: "desc" }, { createdAt: "desc" }],
    });

    const pendingCheques = pendingChequeRows.map((c) => ({
      id: c.id,
      entryDate: c.entryDate.toISOString().split("T")[0],
      customerName: c.customer?.firmName || c.customer?.displayName || "—",
      customerCode: c.customer?.customerCode || "",
      collectedAmount: Number(c.collectedAmount || 0),
      referenceNo: c.referenceNo || null,
      chequePhotoUrl: c.chequePhotoUrl || null,
    }));

    let cashAmount = 0;
    let upiAmount = 0;
    let upiCount = 0;
    let chequeAmount = 0;
    let chequeCount = 0;
    let cashCount = 0;

    for (const row of modeBreakdown) {
      const m = (row.paymentMode || "").toUpperCase();
      const amt = Number(row._sum?.collectedAmount || 0);
      const cnt = Number(row._count?.id || 0);
      if (m === "UPI") {
        upiAmount += amt;
        upiCount += cnt;
      } else if (m === "CHEQUE") {
        chequeAmount += amt;
        chequeCount += cnt;
      } else if (m === "CASH") {
        cashAmount += amt;
        cashCount += cnt;
      }
    }

    return {
      salesRep: {
        id: rep.id,
        repCode: rep.repCode,
        fullName: rep.employee?.fullName || "",
        empCode: rep.employee?.empCode || "",
        ledgerId: repLedger.id,
      },
      totalCollected,
      totalHandedOver,
      inHandBalance,
      cashAmount,
      cashCount,
      upiAmount,
      upiCount,
      chequeAmount,
      chequeCount,
      pendingCheques,
      recentHandovers,
    };
  }

  /**
   * Record Sales Rep Cash Handover / Transfer
   * Credits the Sales Rep's in-hand ledger without affecting main bank statements
   */
  async recordHandover(
    companyId: string,
    repId: string,
    payload: {
      amount?: number;
      expenseAmount?: number;
      date: string;
      transferredTo?: string;
      paymentMode?: string;
      referenceNo?: string | null;
      remarks?: string | null;
      expenseRemarks?: string | null;
      chequeEntryIds?: string[];
    },
    userId?: string | null
  ) {
    const rep = await prisma.salesRep.findFirst({
      where: { id: repId, companyId },
      include: {
        employee: { select: { fullName: true, empCode: true } },
      },
    });

    if (!rep) {
      throw new ApiError(404, "Sales Rep not found");
    }

    const chequeEntryIds = Array.isArray(payload.chequeEntryIds)
      ? payload.chequeEntryIds.filter(Boolean)
      : [];
    const paymentMode = payload.paymentMode || "UPI";
    const isChequeHandover = paymentMode === "Cheque" && chequeEntryIds.length > 0;
    const transferAmount = isChequeHandover ? 0 : Number(payload.amount || 0);
    const expenseAmount = Number(payload.expenseAmount || 0);
    const totalDeduction = transferAmount + expenseAmount;

    if (totalDeduction <= 0 && chequeEntryIds.length === 0) {
      throw new ApiError(400, "Please enter a Transfer Amount, Expense Amount, or select at least one Pending Cheque");
    }

    const currentBalance = await this.getInHandBalance(companyId, repId);
    if (totalDeduction > 0) {
      if (currentBalance.inHandBalance <= 0) {
        throw new ApiError(400, `Cannot record transfer or expense. Current transferable (Cash + UPI) balance is ₹0.00`);
      }
      if (totalDeduction > currentBalance.inHandBalance) {
        throw new ApiError(
          400,
          `Total deduction (₹${totalDeduction.toLocaleString("en-IN", { minimumFractionDigits: 2 })}) exceeds available transferable (Cash + UPI) balance (₹${currentBalance.inHandBalance.toLocaleString("en-IN", { minimumFractionDigits: 2 })})`
        );
      }
    }

    const transferDate = new Date(payload.date);
    if (isNaN(transferDate.getTime())) {
      throw new ApiError(400, "Invalid date format. Use YYYY-MM-DD");
    }

    const transferredTo = payload.transferredTo?.trim() || "Sunsea Main Account";
    const repDisplayName = rep.employee?.fullName ? `${rep.employee.fullName} (${rep.repCode})` : rep.repCode;
    const refNote = payload.referenceNo ? ` [Ref: ${payload.referenceNo.trim()}]` : "";
    const remarksNote = payload.remarks ? ` - ${payload.remarks.trim()}` : "";

    const repLedger = await accountsService.ensureSalesRepLedger(rep);
    const settleLedger = await accountsService.ensureSalesRepSettlementLedger();
    const expenseLedger = await accountsService.ensureSalesRepExpenseLedger();

    const createdVouchers: any[] = [];
    let handedOverChequeTotal = 0;

    await prisma.$transaction(async (tx) => {
      // 0. Pending Cheque Handover (does not affect Cash+UPI ledger or Customer Ledger)
      if (chequeEntryIds.length > 0) {
        const pendingRows = await tx.salesRepDailyEntry.findMany({
          where: {
            id: { in: chequeEntryIds },
            companyId,
            salesRepId: repId,
            paymentMode: "CHEQUE",
            status: { not: "CHEQUE_HANDED_OVER" },
          },
        });
        if (pendingRows.length === 0) {
          throw new ApiError(400, "Selected pending cheque(s) were not found or already handed over");
        }
        for (const chq of pendingRows) {
          handedOverChequeTotal += Number(chq.collectedAmount || 0);
          const tag = `[Cheque handed over on ${payload.date} to ${transferredTo}${refNote}]`;
          const nextRemarks = chq.remarks ? `${chq.remarks} | ${tag}` : tag;
          await tx.salesRepDailyEntry.update({
            where: { id: chq.id },
            data: {
              status: "CHEQUE_HANDED_OVER",
              remarks: nextRemarks,
            },
          });
        }
      }
      // 1. Handover Transfer Voucher (if transferAmount > 0)
      if (transferAmount > 0) {
        const existingVouchers = await tx.voucher.findMany({
          where: { voucherNo: { startsWith: "RST-" } },
          select: { voucherNo: true },
        });
        const seqRegex = /^RST-(\d+)$/;
        let maxSeq = 0;
        for (const v of existingVouchers) {
          const m = v.voucherNo.match(seqRegex);
          if (m) {
            const n = parseInt(m[1], 10);
            if (n > maxSeq) maxSeq = n;
          }
        }
        const voucherNo = `RST-${String(maxSeq + 1).padStart(5, "0")}`;
        const narration = `Cash Handover / Transfer of ₹${transferAmount.toFixed(2)} to ${transferredTo} by ${repDisplayName} via ${paymentMode}${refNote}${remarksNote}`;

        const vTransfer = await tx.voucher.create({
          data: {
            voucherNo,
            type: VoucherType.PAYMENT,
            date: transferDate,
            narration,
            refDocType: "SALES_REP_HANDOVER",
            refDocId: rep.id,
            createdBy: userId || null,
            items: {
              create: [
                {
                  debitLedgerId: settleLedger.id,
                  debitAmount: new Prisma.Decimal(transferAmount),
                  creditAmount: new Prisma.Decimal(0),
                  narration: `Received by ${transferredTo}`,
                },
                {
                  creditLedgerId: repLedger.id,
                  debitAmount: new Prisma.Decimal(0),
                  creditAmount: new Prisma.Decimal(transferAmount),
                  narration: `Handed over / transferred to ${transferredTo}`,
                },
              ],
            },
          },
          include: { items: true },
        });
        createdVouchers.push(vTransfer);
      }

      // 2. Field / Route Expense Voucher (if expenseAmount > 0)
      if (expenseAmount > 0) {
        const existingExpVouchers = await tx.voucher.findMany({
          where: { voucherNo: { startsWith: "RSE-" } },
          select: { voucherNo: true },
        });
        const seqRegex = /^RSE-(\d+)$/;
        let maxSeq = 0;
        for (const v of existingExpVouchers) {
          const m = v.voucherNo.match(seqRegex);
          if (m) {
            const n = parseInt(m[1], 10);
            if (n > maxSeq) maxSeq = n;
          }
        }
        const voucherNo = `RSE-${String(maxSeq + 1).padStart(5, "0")}`;
        const expDesc = payload.expenseRemarks ? ` [${payload.expenseRemarks.trim()}]` : remarksNote;
        const narration = `Route / Field Expense of ₹${expenseAmount.toFixed(2)} spent by ${repDisplayName}${expDesc}`;

        const vExpense = await tx.voucher.create({
          data: {
            voucherNo,
            type: VoucherType.PAYMENT,
            date: transferDate,
            narration,
            refDocType: "SALES_REP_EXPENSE",
            refDocId: rep.id,
            createdBy: userId || null,
            items: {
              create: [
                {
                  debitLedgerId: expenseLedger.id,
                  debitAmount: new Prisma.Decimal(expenseAmount),
                  creditAmount: new Prisma.Decimal(0),
                  narration: `Field / Route Expense`,
                },
                {
                  creditLedgerId: repLedger.id,
                  debitAmount: new Prisma.Decimal(0),
                  creditAmount: new Prisma.Decimal(expenseAmount),
                  narration: `Route expense deduction`,
                },
              ],
            },
          },
          include: { items: true },
        });
        createdVouchers.push(vExpense);
      }
    });

    const updatedBalance = await this.getInHandBalance(companyId, repId);

    const messageParts: string[] = [];
    if (handedOverChequeTotal > 0) messageParts.push(`Cheque Handover: ₹${handedOverChequeTotal.toLocaleString("en-IN", { minimumFractionDigits: 2 })} to ${transferredTo}`);
    if (transferAmount > 0) messageParts.push(`Transfer: ₹${transferAmount.toLocaleString("en-IN", { minimumFractionDigits: 2 })} to ${transferredTo}`);
    if (expenseAmount > 0) messageParts.push(`Expense: ₹${expenseAmount.toLocaleString("en-IN", { minimumFractionDigits: 2 })}`);

    return {
      success: true,
      vouchers: createdVouchers,
      voucher: createdVouchers[0] || null,
      message: `Successfully recorded ${messageParts.join(", ")}. Closing In-Hand Balance: ₹${updatedBalance.inHandBalance.toLocaleString("en-IN", { minimumFractionDigits: 2 })}`,
      balance: updatedBalance,
    };
  }
}

export const salesRepService = new SalesRepService();
export default salesRepService;
