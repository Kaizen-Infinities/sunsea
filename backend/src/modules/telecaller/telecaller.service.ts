import { prisma } from "../../config/prisma";
import { ApiError } from "../../utils/ApiError";

interface AuditContext {
  userId?: string | null;
  adminId?: bigint | null;
  ipAddress?: string | null;
  userAgent?: string | null;
}

const UNANSWERED_STATUSES = [
  "NOT_ANSWERED",
  "BUSY",
  "SWITCHED_OFF",
  "INVALID_NUMBER",
  "CALL_DISCONNECTED",
] as const;

function serializeEmployee(emp: any) {
  if (!emp) return null;
  return {
    ...emp,
    id: emp.id ? String(emp.id) : undefined,
  };
}

function serializeTelecaller(tc: any) {
  if (!tc) return null;
  return {
    ...tc,
    employeeId: tc.employeeId ? String(tc.employeeId) : undefined,
    employee: serializeEmployee(tc.employee),
  };
}

async function resolveActorId(ctx?: AuditContext): Promise<string | null> {
  if (ctx?.userId) return ctx.userId;
  if (ctx?.adminId) return `admin_${ctx.adminId}`;
  return null;
}

async function resolveUserNamesMap(actorIds: (string | null | undefined)[]): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  const uniqueIds = Array.from(new Set(actorIds.filter((x): x is string => Boolean(x))));
  if (uniqueIds.length === 0) return map;

  const adminIds = uniqueIds
    .filter((id) => id.startsWith("admin_"))
    .map((id) => {
      try {
        return BigInt(id.replace("admin_", ""));
      } catch {
        return null;
      }
    })
    .filter((x): x is bigint => x !== null);

  const userIds = uniqueIds.filter((id) => !id.startsWith("admin_"));

  const [admins, users] = await Promise.all([
    adminIds.length > 0
      ? prisma.admin.findMany({ where: { id: { in: adminIds } }, select: { id: true, fullName: true, username: true } })
      : Promise.resolve([]),
    userIds.length > 0
      ? prisma.user.findMany({ where: { userId: { in: userIds } }, select: { userId: true, fullName: true, username: true } })
      : Promise.resolve([]),
  ]);

  admins.forEach((a) => map.set(`admin_${a.id}`, a.fullName || a.username));
  users.forEach((u) => map.set(u.userId, u.fullName || u.username));
  return map;
}

function enrichCallAudit(call: any, namesMap: Map<string, string>) {
  const createdByName = call.createdBy ? namesMap.get(call.createdBy) || call.createdBy : "System";
  const editHistory = Array.isArray(call.editHistory)
    ? call.editHistory.map((entry: any) => ({
        ...entry,
        updatedByName: entry.updatedBy ? namesMap.get(entry.updatedBy) || entry.updatedBy : "System",
      }))
    : [];
  return {
    ...call,
    createdByName,
    editHistory,
  };
}

async function writeAuditLog(
  entityName: string,
  entityId: string,
  recordName: string,
  action: "CREATE" | "UPDATE" | "DELETE",
  ctx?: AuditContext
) {
  try {
    await prisma.auditLog.create({
      data: {
        entityName,
        entityId,
        recordName,
        action,
        changedBy: ctx?.userId || null,
        changedByAdmin: ctx?.adminId || null,
        ipAddress: ctx?.ipAddress || null,
        userAgent: ctx?.userAgent || null,
      },
    });
  } catch {
    // Non-blocking audit log
  }
}

export class TelecallerService {
  async getNextCode(companyId: string): Promise<string> {
    const latest = await prisma.telecaller.findFirst({
      where: { companyId },
      orderBy: { createdAt: "desc" },
      select: { telecallerCode: true },
    });

    if (!latest?.telecallerCode) return "TC-001";
    const match = latest.telecallerCode.match(/(\d+)$/);
    const nextNum = match ? parseInt(match[1], 10) + 1 : 1;
    return `TC-${String(nextNum).padStart(3, "0")}`;
  }

  async resolveTelecallerIdForEmployee(companyId: string, employeeId: bigint): Promise<string | null> {
    const tc = await prisma.telecaller.findFirst({
      where: { companyId, employeeId, status: "Active" },
      select: { id: true },
    });
    return tc?.id || null;
  }

  async getAll(
    companyId: string,
    query: { page?: number; pageSize?: number; search?: string; status?: string }
  ) {
    const page = Math.max(1, query.page || 1);
    const pageSize = Math.min(100, Math.max(1, query.pageSize || 20));
    const where: any = { companyId };

    if (query.status && query.status !== "all") {
      where.status = query.status;
    }

    if (query.search?.trim()) {
      const term = query.search.trim();
      where.OR = [
        { telecallerCode: { contains: term, mode: "insensitive" } },
        { employee: { fullName: { contains: term, mode: "insensitive" } } },
        { employee: { empCode: { contains: term, mode: "insensitive" } } },
      ];
    }

    const [total, rows] = await Promise.all([
      prisma.telecaller.count({ where }),
      prisma.telecaller.findMany({
        where,
        include: {
          employee: {
            select: {
              id: true,
              empCode: true,
              fullName: true,
              mobile: true,
              email: true,
              status: true,
            },
          },
          _count: {
            select: {
              allocatedCustomers: { where: { status: "Active" } },
              callLogs: true,
              followUps: { where: { status: "PENDING" } },
            },
          },
        },
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    return {
      data: rows.map(serializeTelecaller),
      pagination: {
        total,
        page,
        pageSize,
        totalPages: Math.ceil(total / pageSize),
      },
    };
  }

  async getById(id: string, companyId: string) {
    const tc = await prisma.telecaller.findFirst({
      where: { id, companyId },
      include: {
        employee: {
          select: {
            id: true,
            empCode: true,
            fullName: true,
            mobile: true,
            email: true,
            status: true,
          },
        },
        _count: {
          select: {
            allocatedCustomers: { where: { status: "Active" } },
            callLogs: true,
            followUps: true,
          },
        },
      },
    });
    if (!tc) throw new ApiError(404, "Telecaller not found");
    const nameMap = await resolveUserNamesMap([tc.createdBy, tc.updatedBy]);
    const editHistory: Array<{ updatedBy: string; updatedByName: string; updatedAt: Date }> = [];
    if (tc.createdBy) {
      editHistory.push({
        updatedBy: tc.createdBy,
        updatedByName: nameMap.get(tc.createdBy) || "Unknown User",
        updatedAt: tc.createdAt,
      });
    }
    if (tc.updatedBy && tc.updatedAt && new Date(tc.updatedAt).getTime() > new Date(tc.createdAt).getTime() + 1000) {
      editHistory.push({
        updatedBy: tc.updatedBy,
        updatedByName: nameMap.get(tc.updatedBy) || "Unknown User",
        updatedAt: tc.updatedAt,
      });
    }
    return {
      ...serializeTelecaller(tc),
      createdByName: tc.createdBy ? nameMap.get(tc.createdBy) || "Unknown User" : undefined,
      updatedByName: tc.updatedBy ? nameMap.get(tc.updatedBy) || "Unknown User" : undefined,
      editHistory,
    };
  }

  async create(companyId: string, data: any, ctx?: AuditContext) {
    const existingEmp = await prisma.telecaller.findUnique({
      where: { employeeId: data.employeeId },
    });
    if (existingEmp) {
      throw new ApiError(400, "This employee is already registered as a Telecaller");
    }

    const existingCode = await prisma.telecaller.findUnique({
      where: { telecallerCode: data.telecallerCode },
    });
    if (existingCode) {
      throw new ApiError(400, `Telecaller code "${data.telecallerCode}" already exists`);
    }

    const created = await prisma.telecaller.create({
      data: {
        companyId,
        telecallerCode: data.telecallerCode,
        employeeId: data.employeeId,
        status: data.status || "Active",
        remarks: data.remarks || null,
        createdBy: ctx?.userId || null,
      },
      include: {
        employee: {
          select: { id: true, empCode: true, fullName: true, mobile: true, email: true },
        },
      },
    });

    await writeAuditLog(
      "Telecaller",
      created.id,
      `${created.telecallerCode} (${created.employee?.fullName || ""})`,
      "CREATE",
      ctx
    );

    return serializeTelecaller(created);
  }

  async update(id: string, companyId: string, data: any, ctx?: AuditContext) {
    const existing = await prisma.telecaller.findFirst({ where: { id, companyId } });
    if (!existing) throw new ApiError(404, "Telecaller not found");

    const updated = await prisma.telecaller.update({
      where: { id },
      data: {
        ...(data.telecallerCode !== undefined ? { telecallerCode: data.telecallerCode } : {}),
        ...(data.status !== undefined ? { status: data.status } : {}),
        ...(data.remarks !== undefined ? { remarks: data.remarks } : {}),
        updatedBy: ctx?.userId || null,
      },
      include: {
        employee: {
          select: { id: true, empCode: true, fullName: true, mobile: true, email: true },
        },
      },
    });

    await writeAuditLog(
      "Telecaller",
      updated.id,
      updated.telecallerCode,
      "UPDATE",
      ctx
    );

    return serializeTelecaller(updated);
  }

  async delete(id: string, companyId: string, ctx?: AuditContext) {
    const existing = await prisma.telecaller.findFirst({ where: { id, companyId } });
    if (!existing) throw new ApiError(404, "Telecaller not found");

    await prisma.telecaller.delete({ where: { id } });
    await writeAuditLog("Telecaller", id, existing.telecallerCode, "DELETE", ctx);
    return { id };
  }

  // ─── Customer Allocation ──────────────────────────────────────────────────

  async getAllocatedCustomers(
    telecallerId: string,
    companyId: string,
    query: { search?: string }
  ) {
    const where: any = { telecallerId, companyId, status: "Active" };
    if (query.search?.trim()) {
      const term = query.search.trim();
      where.customer = {
        OR: [
          { firmName: { contains: term, mode: "insensitive" } },
          { displayName: { contains: term, mode: "insensitive" } },
          { customerCode: { contains: term, mode: "insensitive" } },
        ],
      };
    }

    const rows = await prisma.telecallerCustomer.findMany({
      where,
      include: {
        customer: {
          include: {
            addresses: { take: 1 },
            customerType: { select: { name: true } },
            customerGrade: { select: { name: true } },
          },
        },
      },
      orderBy: { allocatedDate: "desc" },
    });

    return rows.map((r) => ({
      allocationId: r.id,
      allocatedDate: r.allocatedDate,
      ...r.customer,
    }));
  }

  async getAvailableCustomers(
    telecallerId: string,
    companyId: string,
    query: { search?: string }
  ) {
    const alreadyAllocated = await prisma.telecallerCustomer.findMany({
      where: { telecallerId, companyId, status: "Active" },
      select: { customerId: true },
    });
    const excludedIds = alreadyAllocated.map((a) => a.customerId);

    const where: any = {
      companyId,
      deletedAt: null,
      status: "Active",
      ...(excludedIds.length > 0 ? { id: { notIn: excludedIds } } : {}),
    };

    if (query.search?.trim()) {
      const term = query.search.trim();
      where.OR = [
        { firmName: { contains: term, mode: "insensitive" } },
        { displayName: { contains: term, mode: "insensitive" } },
        { customerCode: { contains: term, mode: "insensitive" } },
      ];
    }

    return prisma.customer.findMany({
      where,
      include: {
        addresses: { take: 1 },
        customerType: { select: { name: true } },
      },
      orderBy: { firmName: "asc" },
      take: 100,
    });
  }

  async allocateCustomers(
    telecallerId: string,
    companyId: string,
    customerIds: string[],
    ctx?: AuditContext
  ) {
    const tc = await prisma.telecaller.findFirst({ where: { id: telecallerId, companyId } });
    if (!tc) throw new ApiError(404, "Telecaller not found");

    const results = await prisma.$transaction(
      customerIds.map((customerId) =>
        prisma.telecallerCustomer.upsert({
          where: { telecallerId_customerId: { telecallerId, customerId } },
          create: { telecallerId, customerId, companyId, status: "Active" },
          update: { status: "Active", allocatedDate: new Date() },
        })
      )
    );

    await writeAuditLog(
      "TelecallerCustomer",
      telecallerId,
      `${tc.telecallerCode} (+${customerIds.length} customers)`,
      "CREATE",
      ctx
    );

    return { count: results.length };
  }

  async removeCustomers(
    telecallerId: string,
    companyId: string,
    customerIds: string[],
    ctx?: AuditContext
  ) {
    const res = await prisma.telecallerCustomer.deleteMany({
      where: { telecallerId, companyId, customerId: { in: customerIds } },
    });

    await writeAuditLog(
      "TelecallerCustomer",
      telecallerId,
      `Removed ${res.count} customer(s)`,
      "DELETE",
      ctx
    );

    return { count: res.count };
  }

  // ─── Scoped Workspace Customers (All Active Customers) ────────────────────

  async getMyCustomers(
    companyId: string,
    telecallerId?: string | null,
    search?: string
  ) {
    const where: any = { companyId, deletedAt: null, status: { notIn: ["Inactive", "INACTIVE"] } };

    if (search?.trim()) {
      const term = search.trim();
      where.OR = [
        { firmName: { contains: term, mode: "insensitive" } },
        { displayName: { contains: term, mode: "insensitive" } },
        { customerCode: { contains: term, mode: "insensitive" } },
      ];
    }

    const customers = await prisma.customer.findMany({
      where,
      include: {
        addresses: { take: 1 },
        customerType: { select: { name: true } },
        customerGrade: { select: { name: true } },
        telecallerCallLogs: {
          ...(telecallerId && telecallerId !== "all" ? { where: { telecallerId } } : {}),
          include: {
            telecaller: {
              include: { employee: { select: { id: true, fullName: true } } },
            },
          },
          orderBy: { calledAt: "desc" },
          take: 1,
        },
        telecallerFollowUps: {
          where: {
            status: "PENDING",
            ...(telecallerId && telecallerId !== "all" ? { telecallerId } : {}),
          },
          orderBy: { scheduledAt: "asc" },
          take: 1,
        },
      },
      orderBy: { firmName: "asc" },
    });

    return customers.map((c) => {
      const lastCall = c.telecallerCallLogs?.[0] || null;
      return {
        allocationId: c.id,
        telecallerId: lastCall?.telecallerId || (telecallerId && telecallerId !== "all" ? telecallerId : ""),
        telecallerName:
          lastCall?.telecaller?.employee?.fullName ||
          lastCall?.telecaller?.telecallerCode ||
          "—",
        telecallerCode: lastCall?.telecaller?.telecallerCode || "",
        allocatedDate: c.createdAt,
        customer: c,
        lastCall,
        nextFollowUp: c.telecallerFollowUps?.[0] || null,
      };
    });
  }

  // ─── Call Tracking & History ──────────────────────────────────────────────

  async getCalls(
    companyId: string,
    query: {
      telecallerId?: string | null;
      customerId?: string;
      callStatus?: string;
      startDate?: string;
      endDate?: string;
      search?: string;
      page?: number;
      pageSize?: number;
    }
  ) {
    const page = Math.max(1, query.page || 1);
    const pageSize = Math.min(100, Math.max(1, query.pageSize || 20));
    const where: any = { companyId };

    if (query.telecallerId && query.telecallerId !== "all") {
      where.telecallerId = query.telecallerId;
    }
    if (query.customerId) {
      where.customerId = query.customerId;
    }
    if (query.callStatus && query.callStatus !== "all") {
      where.callStatus = query.callStatus;
    }
    if (query.startDate || query.endDate) {
      where.calledAt = {};
      if (query.startDate) where.calledAt.gte = new Date(`${query.startDate}T00:00:00.000Z`);
      if (query.endDate) where.calledAt.lte = new Date(`${query.endDate}T23:59:59.999Z`);
    }
    if (query.search?.trim()) {
      const term = query.search.trim();
      where.OR = [
        { callPurpose: { contains: term, mode: "insensitive" } },
        { callOutcome: { contains: term, mode: "insensitive" } },
        { callNotes: { contains: term, mode: "insensitive" } },
        { customer: { firmName: { contains: term, mode: "insensitive" } } },
        { customer: { displayName: { contains: term, mode: "insensitive" } } },
        { customer: { customerCode: { contains: term, mode: "insensitive" } } },
        { telecaller: { employee: { fullName: { contains: term, mode: "insensitive" } } } },
      ];
    }

    const [total, rows] = await Promise.all([
      prisma.telecallerCallLog.count({ where }),
      prisma.telecallerCallLog.findMany({
        where,
        include: {
          telecaller: {
            include: {
              employee: { select: { id: true, fullName: true, empCode: true } },
            },
          },
          customer: {
            select: {
              id: true,
              customerCode: true,
              firmName: true,
              displayName: true,
              mobile: true,
              email: true,
            },
          },
          triggeredFollowUps: {
            orderBy: { scheduledAt: "desc" },
            take: 1,
          },
        },
        orderBy: { calledAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    const allActorIds: (string | null | undefined)[] = [];
    rows.forEach((r) => {
      allActorIds.push(r.createdBy);
      if (Array.isArray(r.editHistory)) {
        (r.editHistory as any[]).forEach((e) => allActorIds.push(e?.updatedBy));
      }
    });
    const namesMap = await resolveUserNamesMap(allActorIds);

    return {
      data: rows.map((r) => ({
        ...enrichCallAudit(r, namesMap),
        telecaller: serializeTelecaller(r.telecaller),
      })),
      pagination: {
        total,
        page,
        pageSize,
        totalPages: Math.ceil(total / pageSize),
      },
    };
  }

  async getCustomerHistory(
    companyId: string,
    customerId: string,
    telecallerId?: string | null
  ) {
    const where: any = { companyId, customerId };
    if (telecallerId && telecallerId !== "all") {
      where.telecallerId = telecallerId;
    }

    const [customer, calls, followUps] = await Promise.all([
      prisma.customer.findFirst({
        where: { id: customerId, companyId },
        select: {
          id: true,
          customerCode: true,
          firmName: true,
          displayName: true,
          mobile: true,
          email: true,
        },
      }),
      prisma.telecallerCallLog.findMany({
        where,
        include: {
          telecaller: {
            include: { employee: { select: { id: true, fullName: true, empCode: true } } },
          },
          triggeredFollowUps: true,
        },
        orderBy: { calledAt: "desc" },
      }),
      prisma.telecallerFollowUp.findMany({
        where,
        include: {
          telecaller: {
            include: { employee: { select: { id: true, fullName: true, empCode: true } } },
          },
        },
        orderBy: { scheduledAt: "desc" },
      }),
    ]);

    if (!customer) throw new ApiError(404, "Customer not found");

    const allActorIds: (string | null | undefined)[] = [];
    calls.forEach((c) => {
      allActorIds.push(c.createdBy);
      if (Array.isArray(c.editHistory)) {
        (c.editHistory as any[]).forEach((e) => allActorIds.push(e?.updatedBy));
      }
    });
    const namesMap = await resolveUserNamesMap(allActorIds);

    return {
      customer,
      calls: calls.map((c) => ({ ...enrichCallAudit(c, namesMap), telecaller: serializeTelecaller(c.telecaller) })),
      followUps: followUps.map((f) => ({ ...f, telecaller: serializeTelecaller(f.telecaller) })),
    };
  }

  async createCall(
    companyId: string,
    telecallerId: string,
    data: any,
    isSuperAdmin: boolean,
    ctx?: AuditContext
  ) {

    const actorId = await resolveActorId(ctx);
    const result = await prisma.$transaction(async (tx) => {
      const callLog = await tx.telecallerCallLog.create({
        data: {
          companyId,
          telecallerId,
          customerId: data.customerId,
          calledAt: data.calledAt ? new Date(data.calledAt) : new Date(),
          callStatus: data.callStatus,
          callPurpose: data.callPurpose,
          callOutcome: data.callOutcome || null,
          callNotes: data.callNotes || null,
          durationSeconds: data.durationSeconds ?? null,
          createdBy: actorId,
          editHistory: actorId ? [{ updatedBy: actorId, updatedAt: new Date().toISOString() }] : [],
        },
        include: {
          customer: { select: { id: true, firmName: true, displayName: true, customerCode: true } },
          telecaller: { include: { employee: { select: { id: true, fullName: true, empCode: true } } } },
        },
      });

      // Auto-close any existing PENDING follow-up tickets for this customer & telecaller
      await tx.telecallerFollowUp.updateMany({
        where: {
          companyId,
          customerId: data.customerId,
          status: "PENDING",
          ...(isSuperAdmin ? {} : { telecallerId }),
        },
        data: {
          status: "COMPLETED",
          completedAt: new Date(),
          resolvedByCallLogId: callLog.id,
          updatedBy: ctx?.userId || null,
        },
      });

      let createdFollowUp = null;
      if (data.scheduleFollowUp?.scheduledAt) {
        createdFollowUp = await tx.telecallerFollowUp.create({
          data: {
            companyId,
            telecallerId,
            customerId: data.customerId,
            callLogId: callLog.id,
            scheduledAt: new Date(data.scheduleFollowUp.scheduledAt),
            notes: data.scheduleFollowUp.notes || null,
            status: "PENDING",
            createdBy: ctx?.userId || null,
          },
        });
      }

      return { callLog, createdFollowUp };
    });

    await writeAuditLog(
      "TelecallerCallLog",
      result.callLog.id,
      `${result.callLog.customer?.firmName || ""} - ${data.callStatus}`,
      "CREATE",
      ctx
    );

    return {
      ...result.callLog,
      telecaller: serializeTelecaller(result.callLog.telecaller),
      createdFollowUp: result.createdFollowUp,
    };
  }

  async createBulkCalls(
    companyId: string,
    telecallerId: string,
    data: {
      callDate: string;
      entries: Array<{
        customerId: string;
        callTime?: string;
        callStatus: any;
        callPurpose: string;
        callOutcome?: string | null;
        callNotes?: string | null;
        followUpDate?: string | null;
      }>;
    },
    ctx?: AuditContext
  ) {
    const actorId = await resolveActorId(ctx);
    const createdLogs = await prisma.$transaction(async (tx) => {
      const results = [];
      for (const entry of data.entries) {
        const timePart = entry.callTime && /^\d{2}:\d{2}/.test(entry.callTime) ? entry.callTime : "10:00";
        const calledAt = new Date(`${data.callDate}T${timePart}:00`);

        const callLog = await tx.telecallerCallLog.create({
          data: {
            companyId,
            telecallerId,
            customerId: entry.customerId,
            calledAt: isNaN(calledAt.getTime()) ? new Date() : calledAt,
            callStatus: entry.callStatus,
            callPurpose: entry.callPurpose,
            callOutcome: entry.callOutcome || null,
            callNotes: entry.callNotes || null,
            createdBy: actorId,
            editHistory: actorId ? [{ updatedBy: actorId, updatedAt: new Date().toISOString() }] : [],
          },
        });

        // Auto-close any existing PENDING follow-up tickets for this customer & telecaller
        await tx.telecallerFollowUp.updateMany({
          where: {
            companyId,
            telecallerId,
            customerId: entry.customerId,
            status: "PENDING",
          },
          data: {
            status: "COMPLETED",
            completedAt: new Date(),
            resolvedByCallLogId: callLog.id,
            updatedBy: ctx?.userId || null,
          },
        });

        if (entry.followUpDate) {
          const fuDate = new Date(`${entry.followUpDate}T10:00:00`);
          if (!isNaN(fuDate.getTime())) {
            await tx.telecallerFollowUp.create({
              data: {
                companyId,
                telecallerId,
                customerId: entry.customerId,
                callLogId: callLog.id,
                scheduledAt: fuDate,
                notes: entry.callNotes || entry.callPurpose,
                status: "PENDING",
                createdBy: ctx?.userId || null,
              },
            });
          }
        }
        results.push(callLog);
      }
      return results;
    });

    await writeAuditLog(
      "TelecallerCallLog",
      telecallerId,
      `Bulk logged ${createdLogs.length} call(s) for ${data.callDate}`,
      "CREATE",
      ctx
    );

    return { count: createdLogs.length, calls: createdLogs };
  }

  async updateCall(
    companyId: string,
    callId: string,
    scopedTelecallerId: string | null,
    isSuperAdmin: boolean,
    data: any,
    ctx?: AuditContext
  ) {
    const existing = await prisma.telecallerCallLog.findFirst({
      where: { id: callId, companyId },
    });
    if (!existing) throw new ApiError(404, "Call log not found");

    if (!isSuperAdmin && existing.telecallerId !== scopedTelecallerId) {
      throw new ApiError(403, "Access Denied: You can only update your own call logs");
    }

    const actorId = await resolveActorId(ctx);
    const prevHistory = Array.isArray(existing.editHistory) ? (existing.editHistory as any[]) : [];
    const historyEntry = {
      updatedAt: new Date().toISOString(),
      updatedBy: actorId || "system",
      previous: {
        callStatus: existing.callStatus,
        callPurpose: existing.callPurpose,
        callOutcome: existing.callOutcome,
        callNotes: existing.callNotes,
      },
    };

    const updated = await prisma.telecallerCallLog.update({
      where: { id: callId },
      data: {
        ...(data.callStatus !== undefined ? { callStatus: data.callStatus } : {}),
        ...(data.callPurpose !== undefined ? { callPurpose: data.callPurpose } : {}),
        ...(data.callOutcome !== undefined ? { callOutcome: data.callOutcome } : {}),
        ...(data.callNotes !== undefined ? { callNotes: data.callNotes } : {}),
        ...(data.durationSeconds !== undefined ? { durationSeconds: data.durationSeconds } : {}),
        updatedBy: actorId,
        editHistory: [...prevHistory, historyEntry],
      },
    });

    await writeAuditLog("TelecallerCallLog", callId, updated.callPurpose, "UPDATE", ctx);
    return updated;
  }

  // ─── Follow-Ups ───────────────────────────────────────────────────────────

  async getFollowUps(
    companyId: string,
    query: {
      telecallerId?: string | null;
      tab?: "pending" | "completed" | "overdue" | "all";
      startDate?: string;
      endDate?: string;
      search?: string;
    }
  ) {
    const now = new Date();
    const where: any = { companyId };

    if (query.telecallerId && query.telecallerId !== "all") {
      where.telecallerId = query.telecallerId;
    }

    if (query.tab === "pending") {
      where.status = "PENDING";
    } else if (query.tab === "overdue") {
      where.status = "PENDING";
      where.scheduledAt = { lt: now };
    } else if (query.tab === "completed") {
      where.status = "COMPLETED";
    }

    if (query.startDate || query.endDate) {
      where.scheduledAt = { ...(where.scheduledAt || {}) };
      if (query.startDate) where.scheduledAt.gte = new Date(`${query.startDate}T00:00:00.000Z`);
      if (query.endDate) where.scheduledAt.lte = new Date(`${query.endDate}T23:59:59.999Z`);
    }

    if (query.search?.trim()) {
      const term = query.search.trim();
      where.OR = [
        { notes: { contains: term, mode: "insensitive" } },
        { customer: { firmName: { contains: term, mode: "insensitive" } } },
        { customer: { displayName: { contains: term, mode: "insensitive" } } },
        { customer: { customerCode: { contains: term, mode: "insensitive" } } },
        { telecaller: { employee: { fullName: { contains: term, mode: "insensitive" } } } },
      ];
    }

    const rows = await prisma.telecallerFollowUp.findMany({
      where,
      include: {
        telecaller: {
          include: { employee: { select: { id: true, fullName: true, empCode: true } } },
        },
        customer: {
          select: {
            id: true,
            customerCode: true,
            firmName: true,
            displayName: true,
            mobile: true,
            email: true,
          },
        },
        callLog: {
          select: { id: true, calledAt: true, callStatus: true, callPurpose: true, callNotes: true },
        },
      },
      orderBy: { scheduledAt: "asc" },
      take: 300,
    });

    return rows.map((f) => ({
      ...f,
      isOverdue: f.status === "PENDING" && new Date(f.scheduledAt) < now,
      telecaller: serializeTelecaller(f.telecaller),
    }));
  }

  async createFollowUp(
    companyId: string,
    telecallerId: string,
    data: any,
    ctx?: AuditContext
  ) {
    const created = await prisma.telecallerFollowUp.create({
      data: {
        companyId,
        telecallerId,
        customerId: data.customerId,
        callLogId: data.callLogId || null,
        scheduledAt: new Date(data.scheduledAt),
        notes: data.notes || null,
        status: "PENDING",
        createdBy: ctx?.userId || null,
      },
    });

    await writeAuditLog("TelecallerFollowUp", created.id, "Scheduled Follow-up", "CREATE", ctx);
    return created;
  }

  async completeFollowUp(
    companyId: string,
    followUpId: string,
    scopedTelecallerId: string | null,
    isSuperAdmin: boolean,
    data: any,
    ctx?: AuditContext
  ) {
    const existing = await prisma.telecallerFollowUp.findFirst({
      where: { id: followUpId, companyId },
    });
    if (!existing) throw new ApiError(404, "Follow-up not found");

    if (!isSuperAdmin && existing.telecallerId !== scopedTelecallerId) {
      throw new ApiError(403, "Access Denied: You can only complete your own follow-ups");
    }

    const updated = await prisma.telecallerFollowUp.update({
      where: { id: followUpId },
      data: {
        status: "COMPLETED",
        completedAt: new Date(),
        resolvedByCallLogId: data.resolvedByCallLogId || null,
        ...(data.notes !== undefined ? { notes: data.notes } : {}),
        updatedBy: ctx?.userId || null,
      },
    });

    await writeAuditLog("TelecallerFollowUp", followUpId, "Completed Follow-up", "UPDATE", ctx);
    return updated;
  }

  // ─── Dashboard & Analytics ────────────────────────────────────────────────

  async getDashboard(
    companyId: string,
    query: { telecallerId?: string | null; startDate?: string; endDate?: string; isSuperAdmin: boolean }
  ) {
    const now = new Date();
    const tcFilter =
      query.telecallerId && query.telecallerId !== "all"
        ? { telecallerId: query.telecallerId }
        : {};

    const dateFilter: any = {};
    if (query.startDate) dateFilter.gte = new Date(`${query.startDate}T00:00:00.000Z`);
    if (query.endDate) dateFilter.lte = new Date(`${query.endDate}T23:59:59.999Z`);
    const calledAtFilter = Object.keys(dateFilter).length > 0 ? { calledAt: dateFilter } : {};

    const [
      totalCustomers,
      totalCalls,
      answeredCalls,
      unansweredCalls,
      totalFollowUps,
      completedFollowUps,
      pendingFollowUps,
      overdueFollowUps,
      statusGroups,
    ] = await Promise.all([
      prisma.customer.count({ where: { companyId, deletedAt: null, status: { notIn: ["Inactive", "INACTIVE"] } } }),
      prisma.telecallerCallLog.count({ where: { companyId, ...tcFilter, ...calledAtFilter } }),
      prisma.telecallerCallLog.count({
        where: { companyId, ...tcFilter, ...calledAtFilter, callStatus: "ANSWERED" },
      }),
      prisma.telecallerCallLog.count({
        where: {
          companyId,
          ...tcFilter,
          ...calledAtFilter,
          callStatus: { in: [...UNANSWERED_STATUSES] },
        },
      }),
      prisma.telecallerFollowUp.count({ where: { companyId, ...tcFilter } }),
      prisma.telecallerFollowUp.count({
        where: { companyId, ...tcFilter, status: "COMPLETED" },
      }),
      prisma.telecallerFollowUp.count({
        where: { companyId, ...tcFilter, status: "PENDING", scheduledAt: { gte: now } },
      }),
      prisma.telecallerFollowUp.count({
        where: { companyId, ...tcFilter, status: "PENDING", scheduledAt: { lt: now } },
      }),
      prisma.telecallerCallLog.groupBy({
        by: ["callStatus"],
        where: { companyId, ...tcFilter, ...calledAtFilter },
        _count: { id: true },
      }),
    ]);

    let teamPerformance: any[] = [];
    if (query.isSuperAdmin && (!query.telecallerId || query.telecallerId === "all")) {
      const telecallers = await prisma.telecaller.findMany({
        where: { companyId },
        include: {
          employee: { select: { id: true, fullName: true, empCode: true } },
        },
      });

      teamPerformance = await Promise.all(
        telecallers.map(async (tc) => {
          const [custCount, calls, answered, pendingFU, overdueFU, completedFU] =
            await Promise.all([
              prisma.telecallerCustomer.count({
                where: { companyId, telecallerId: tc.id, status: "Active" },
              }),
              prisma.telecallerCallLog.count({
                where: { companyId, telecallerId: tc.id, ...calledAtFilter },
              }),
              prisma.telecallerCallLog.count({
                where: { companyId, telecallerId: tc.id, ...calledAtFilter, callStatus: "ANSWERED" },
              }),
              prisma.telecallerFollowUp.count({
                where: { companyId, telecallerId: tc.id, status: "PENDING", scheduledAt: { gte: now } },
              }),
              prisma.telecallerFollowUp.count({
                where: { companyId, telecallerId: tc.id, status: "PENDING", scheduledAt: { lt: now } },
              }),
              prisma.telecallerFollowUp.count({
                where: { companyId, telecallerId: tc.id, status: "COMPLETED" },
              }),
            ]);

          const unanswered = calls - answered;
          return {
            telecallerId: tc.id,
            telecallerCode: tc.telecallerCode,
            telecallerName: tc.employee?.fullName || tc.telecallerCode,
            status: tc.status,
            totalCustomers: await prisma.customer.count({
              where: { companyId, deletedAt: null, status: { notIn: ["Inactive", "INACTIVE"] } },
            }),
            totalCalls: calls,
            answeredCalls: answered,
            unansweredCalls: unanswered,
            pendingFollowUps: pendingFU,
            overdueFollowUps: overdueFU,
            completedFollowUps: completedFU,
            answerRate: calls > 0 ? Math.round((answered / calls) * 100) : 0,
          };
        })
      );
    }

    return {
      metrics: {
        totalCustomers,
        totalCalls,
        answeredCalls,
        unansweredCalls,
        followUps: totalFollowUps,
        completedFollowUps,
        pendingFollowUps,
        overdueFollowUps,
      },
      statusBreakdown: statusGroups.map((g) => ({
        status: g.callStatus,
        count: g._count.id,
      })),
      teamPerformance,
    };
  }

  // ─── Reports & Export ─────────────────────────────────────────────────────

  async getReports(
    companyId: string,
    query: {
      telecallerId?: string | null;
      startDate?: string;
      endDate?: string;
      callStatus?: string;
      followUpStatus?: string;
      search?: string;
    }
  ) {
    const now = new Date();
    const where: any = { companyId };

    if (query.telecallerId && query.telecallerId !== "all") {
      where.telecallerId = query.telecallerId;
    }
    if (query.callStatus && query.callStatus !== "all") {
      where.callStatus = query.callStatus;
    }
    if (query.startDate || query.endDate) {
      where.calledAt = {};
      if (query.startDate) where.calledAt.gte = new Date(`${query.startDate}T00:00:00.000Z`);
      if (query.endDate) where.calledAt.lte = new Date(`${query.endDate}T23:59:59.999Z`);
    }
    if (query.search?.trim()) {
      const term = query.search.trim();
      where.OR = [
        { callPurpose: { contains: term, mode: "insensitive" } },
        { callOutcome: { contains: term, mode: "insensitive" } },
        { callNotes: { contains: term, mode: "insensitive" } },
        { customer: { firmName: { contains: term, mode: "insensitive" } } },
        { customer: { customerCode: { contains: term, mode: "insensitive" } } },
        { telecaller: { employee: { fullName: { contains: term, mode: "insensitive" } } } },
      ];
    }

    const rows = await prisma.telecallerCallLog.findMany({
      where,
      include: {
        telecaller: {
          include: { employee: { select: { id: true, fullName: true, empCode: true } } },
        },
        customer: {
          select: {
            id: true,
            customerCode: true,
            firmName: true,
            displayName: true,
            mobile: true,
            email: true,
          },
        },
        triggeredFollowUps: {
          orderBy: { scheduledAt: "desc" },
          take: 1,
        },
      },
      orderBy: { calledAt: "desc" },
      take: 5000,
    });

    const mapped = rows.map((r) => {
      const fu = r.triggeredFollowUps?.[0] || null;
      let computedFollowUpStatus = "NONE";
      if (fu) {
        if (fu.status === "PENDING" && new Date(fu.scheduledAt) < now) {
          computedFollowUpStatus = "OVERDUE";
        } else {
          computedFollowUpStatus = fu.status;
        }
      }
      return {
        id: r.id,
        calledAt: r.calledAt,
        callStatus: r.callStatus,
        callPurpose: r.callPurpose,
        callOutcome: r.callOutcome || "",
        callNotes: r.callNotes || "",
        durationSeconds: r.durationSeconds,
        customerId: r.customerId,
        customerCode: r.customer?.customerCode || "",
        customerName: r.customer?.displayName || r.customer?.firmName || "",
        customerMobile: r.customer?.mobile,
        telecallerId: r.telecallerId,
        telecallerCode: r.telecaller?.telecallerCode || "",
        telecallerName: r.telecaller?.employee?.fullName || r.telecaller?.telecallerCode || "",
        followUpDate: fu?.scheduledAt || null,
        followUpStatus: computedFollowUpStatus,
      };
    });

    if (query.followUpStatus && query.followUpStatus !== "all") {
      return mapped.filter((m) => m.followUpStatus === query.followUpStatus);
    }

    return mapped;
  }
}

export const telecallerService = new TelecallerService();
export default telecallerService;
