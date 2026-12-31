import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { randomUUID } from "crypto";
import { PrismaService } from "../../prisma/prisma.service";
import { NotificationsService } from "../notifications/notifications.service";
import {
  AssignAssetsDto,
  CreateAssetsDto,
  ReturnAssetDto,
  SetAssetStatusDto,
  UpdateAssetDto,
} from "./dto/asset-inventory.dto";

const STATUSES = ["IN_STOCK", "ASSIGNED", "IN_REPAIR", "RETIRED"] as const;
/** Employees with these statuses can no longer be given company assets. */
const NOT_ASSIGNABLE = ["INACTIVE", "SEPARATED", "EXITED"];

/** Parse 'yyyy-mm-dd' (or ISO) to a UTC-midnight Date for @db.Date columns. '' / null clears it. */
export function toDate(value?: string | null): Date | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!m) throw new BadRequestException(`Invalid date: ${value}`);
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  if (Number.isNaN(d.getTime()) || d.getUTCMonth() !== Number(m[2]) - 1) {
    throw new BadRequestException(`Invalid date: ${value}`);
  }
  return d;
}

/** Today's calendar date (server clock) as a UTC-midnight Date. */
function todayUtc(): Date {
  const n = new Date();
  return new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()));
}

function cleanDetails(details?: { key: string; value?: string }[]) {
  return (details || [])
    .map((d) => ({ key: (d.key || "").trim(), value: (d.value || "").trim() }))
    .filter((d) => d.key.length > 0);
}

export function formatTag(n: number): string {
  return `WFK-AST-${String(n).padStart(5, "0")}`;
}

const ymd = (d: Date | null | undefined) =>
  d ? d.toISOString().slice(0, 10) : null;

@Injectable()
export class AssetInventoryService {
  private readonly logger = new Logger(AssetInventoryService.name);

  private get assetCategory(): any {
    return (this.prisma as any).assetCategory;
  }
  
  private get inventoryAsset(): any {
    return (this.prisma as any).inventoryAsset;
  }

  private get inventoryAssetEvent(): any {
    return (this.prisma as any).inventoryAssetEvent;
  }

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  private actorName(user: any): string {
    return user?.name || user?.email || "HR";
  }

  // ── categories ────────────────────────────────────────────────────────────

  async listCategories(orgId: string) {
    const rows = await this.assetCategory.findMany({
      where: { orgId },
      orderBy: { name: "asc" },
      include: { _count: { select: { assets: true } } },
    });
    return rows.map((c: any) => ({
      id: c.id,
      name: c.name,
      assetCount: c._count?.assets ?? 0,
    }));
  }

  private async assertCategoryFree(
    orgId: string,
    name: string,
    exceptId?: string,
  ) {
    const dup = await this.assetCategory.findFirst({
      where: {
        orgId,
        name: { equals: name, mode: "insensitive" },
        ...(exceptId ? { NOT: { id: exceptId } } : {}),
      },
      select: { id: true },
    });
    if (dup) throw new ConflictException(`Category "${name}" already exists`);
  }

  async createCategory(orgId: string, rawName: string) {
    const name = (rawName || "").trim();
    if (!name) throw new BadRequestException("Category name is required");
    await this.assertCategoryFree(orgId, name);
    try {
      const c = await this.assetCategory.create({
        data: { orgId, name },
      });
      return { id: c.id, name: c.name, assetCount: 0 };
    } catch (e: any) {
      if (e?.code === "P2002")
        throw new ConflictException(`Category "${name}" already exists`);
      throw e;
    }
  }

  async renameCategory(orgId: string, id: string, rawName: string) {
    const name = (rawName || "").trim();
    if (!name) throw new BadRequestException("Category name is required");
    const cat = await this.assetCategory.findFirst({
      where: { id, orgId },
      select: { id: true },
    });
    if (!cat) throw new NotFoundException("Category not found");
    await this.assertCategoryFree(orgId, name, id);
    await this.assetCategory.updateMany({
      where: { id, orgId },
      data: { name },
    });
    return { id, name };
  }

  async deleteCategory(orgId: string, id: string) {
    const cat = await this.assetCategory.findFirst({
      where: { id, orgId },
      select: { id: true },
    });
    if (!cat) throw new NotFoundException("Category not found");
    const n = await this.inventoryAsset.count({
      where: { categoryId: id, orgId },
    });
    if (n > 0)
      throw new BadRequestException(
        `This category still has ${n} asset${n > 1 ? "s" : ""}. Move or delete them first.`,
      );
    await this.assetCategory.deleteMany({ where: { id, orgId } });
    return { success: true };
  }

  private async assertCategoryInOrg(orgId: string, id: string) {
    const cat = await this.assetCategory.findFirst({
      where: { id, orgId },
      select: { id: true },
    });
    if (!cat) throw new BadRequestException("Category not found");
  }

  // ── shaping ─────────────────────────────────────────────────────────────

  private shape(a: any) {
    return {
      id: a.id,
      tagNo: a.tagNo,
      name: a.name,
      serialNo: a.serialNo,
      status: a.status,
      condition: a.condition,
      purchaseDate: a.purchaseDate,
      warrantyUntil: a.warrantyUntil,
      notes: a.notes,
      details: a.details,
      assignedOn: a.assignedOn,
      createdAt: a.createdAt,
      category: a.category
        ? { id: a.category.id, name: a.category.name }
        : null,
      assignedTo: a.assignedTo
        ? {
            id: a.assignedTo.id,
            name: `${a.assignedTo.firstName} ${a.assignedTo.lastName}`.trim(),
            employeeCode: a.assignedTo.employeeCode,
          }
        : null,
    };
  }

  private readonly assetInclude = {
    category: { select: { id: true, name: true } },
    assignedTo: {
      select: { id: true, firstName: true, lastName: true, employeeCode: true },
    },
  };

  // ── list / read ─────────────────────────────────────────────────────────

  async listAssets(
    orgId: string,
    q: { search?: string; categoryId?: string; status?: string },
  ) {
    const where: any = { orgId };
    if (q.categoryId) where.categoryId = q.categoryId;
    if (q.status) {
      if (!(STATUSES as readonly string[]).includes(q.status))
        throw new BadRequestException("Invalid status");
      where.status = q.status;
    }
    const term = (q.search || "").trim();
    if (term) {
      // Employees matching the term (name or code), so "who has it" is searchable too.
      const emps = await this.prisma.employee.findMany({
        where: {
          orgId,
          OR: [
            { firstName: { contains: term, mode: "insensitive" } },
            { lastName: { contains: term, mode: "insensitive" } },
            { employeeCode: { contains: term, mode: "insensitive" } },
          ],
        },
        select: { id: true },
        take: 50,
      });
      where.OR = [
        { name: { contains: term, mode: "insensitive" } },
        { tagNo: { contains: term, mode: "insensitive" } },
        { serialNo: { contains: term, mode: "insensitive" } },
        ...(emps.length
          ? [{ assignedToId: { in: emps.map((e: any) => e.id) } }]
          : []),
      ];
    }

    const [items, grouped] = await Promise.all([
      this.inventoryAsset.findMany({
        where,
        include: this.assetInclude,
        orderBy: [{ createdAt: "desc" }, { tagNo: "desc" }],
        take: 1000,
      }),
      this.inventoryAsset.groupBy({
        by: ["status"],
        where: { orgId },
        _count: { _all: true },
      }),
    ]);
    const counts = {
      total: 0,
      inStock: 0,
      assigned: 0,
      inRepair: 0,
      retired: 0,
    };
    for (const g of grouped as any[]) {
      const n = g._count?._all ?? 0;
      counts.total += n;
      if (g.status === "IN_STOCK") counts.inStock = n;
      else if (g.status === "ASSIGNED") counts.assigned = n;
      else if (g.status === "IN_REPAIR") counts.inRepair = n;
      else if (g.status === "RETIRED") counts.retired = n;
    }
    return { counts, items: items.map((a: any) => this.shape(a)) };
  }

  async getAsset(orgId: string, id: string) {
    const a = await this.inventoryAsset.findFirst({
      where: { id, orgId },
      include: this.assetInclude,
    });
    if (!a) throw new NotFoundException("Asset not found");
    const events = await this.inventoryAssetEvent.findMany({
      where: { assetId: id, orgId },
      orderBy: [{ createdAt: "desc" }],
    });
    return {
      ...this.shape(a),
      history: events.map((e: any) => ({
        id: e.id,
        type: e.type,
        employeeName: e.employeeName,
        eventDate: e.eventDate,
        condition: e.condition,
        remarks: e.remarks,
        fromStatus: e.fromStatus,
        toStatus: e.toStatus,
        byName: e.byName,
        createdAt: e.createdAt,
      })),
    };
  }

  private async assertSerialFree(
    orgId: string,
    serialNo: string,
    exceptId?: string,
  ) {
    const dup = await this.inventoryAsset.findFirst({
      where: {
        orgId,
        serialNo: { equals: serialNo, mode: "insensitive" },
        ...(exceptId ? { NOT: { id: exceptId } } : {}),
      },
      select: { tagNo: true },
    });
    if (dup)
      throw new ConflictException(
        `Serial number "${serialNo}" is already used by ${dup.tagNo}`,
      );
  }

  // ── create ──────────────────────────────────────────────────────────────

  async createAssets(user: any, dto: CreateAssetsDto) {
    const orgId: string = user.orgId;
    const qty = dto.quantity ?? 1;
    const name = (dto.name || "").trim();
    if (!name) throw new BadRequestException("Asset name is required");
    const serial = (dto.serialNo || "").trim();
    if (qty > 1 && serial) {
      throw new BadRequestException(
        "A serial number can only be set when adding one item. Add serials one by one afterwards.",
      );
    }
    await this.assertCategoryInOrg(orgId, dto.categoryId);
    if (serial) await this.assertSerialFree(orgId, serial);

    const purchaseDate = toDate(dto.purchaseDate) ?? null;
    const warrantyUntil = toDate(dto.warrantyUntil) ?? null;
    if (purchaseDate && warrantyUntil && warrantyUntil < purchaseDate) {
      throw new BadRequestException(
        "Warranty end date cannot be before the purchase date",
      );
    }
    const by = this.actorName(user);
    const today = todayUtc();
    const ids: string[] = [];

    await this.prisma.$transaction(async (tx: any) => {
      // One tag sequence per organisation; the lock makes concurrent bulk adds get distinct numbers.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${"asset-tag:" + orgId}))`;
      const rows: any[] = await tx.$queryRaw`
        SELECT COALESCE(MAX(CAST(SUBSTRING(tag_no FROM 9) AS INTEGER)), 0) AS n
        FROM inventory_assets WHERE org_id = ${orgId} AND tag_no ~ '^WFK-AST-[0-9]+$'`;
      let next = Number(rows?.[0]?.n ?? 0);
      const assets: any[] = [];
      const events: any[] = [];
      for (let i = 0; i < qty; i++) {
        next += 1;
        const id = randomUUID();
        ids.push(id);
        assets.push({
          id,
          orgId,
          categoryId: dto.categoryId,
          tagNo: formatTag(next),
          name,
          serialNo: qty === 1 && serial ? serial : null,
          status: "IN_STOCK",
          condition: dto.condition?.trim() || "New",
          purchaseDate,
          warrantyUntil,
          notes: dto.notes?.trim() || null,
          details: cleanDetails(dto.details) as any,
        });
        events.push({
          orgId,
          assetId: id,
          type: "ADDED",
          eventDate: today,
          condition: dto.condition?.trim() || "New",
          toStatus: "IN_STOCK",
          byName: by,
        });
      }
      await tx.inventoryAsset.createMany({ data: assets });
      await tx.inventoryAssetEvent.createMany({ data: events });
    });

    const created = await this.inventoryAsset.findMany({
      where: { id: { in: ids }, orgId },
      include: this.assetInclude,
      orderBy: [{ tagNo: "asc" }],
    });
    return created.map((a: any) => this.shape(a));
  }

  // ── edit / delete ───────────────────────────────────────────────────────

  async updateAsset(orgId: string, id: string, dto: UpdateAssetDto) {
    const cur = await this.inventoryAsset.findFirst({
      where: { id, orgId },
    });
    if (!cur) throw new NotFoundException("Asset not found");
    const data: any = {};
    if (dto.name !== undefined) {
      if (!dto.name.trim())
        throw new BadRequestException("Asset name is required");
      data.name = dto.name.trim();
    }
    if (dto.categoryId !== undefined) {
      await this.assertCategoryInOrg(orgId, dto.categoryId);
      data.categoryId = dto.categoryId;
    }
    if (dto.serialNo !== undefined) {
      const s = dto.serialNo.trim();
      if (s) await this.assertSerialFree(orgId, s, id);
      data.serialNo = s || null;
    }
    if (dto.condition !== undefined)
      data.condition = dto.condition.trim() || null;
    if (dto.purchaseDate !== undefined)
      data.purchaseDate = toDate(dto.purchaseDate);
    if (dto.warrantyUntil !== undefined)
      data.warrantyUntil = toDate(dto.warrantyUntil);
    if (dto.notes !== undefined) data.notes = dto.notes.trim() || null;
    if (dto.details !== undefined)
      data.details = cleanDetails(dto.details) as any;
    const pd =
      data.purchaseDate !== undefined ? data.purchaseDate : cur.purchaseDate;
    const wu =
      data.warrantyUntil !== undefined ? data.warrantyUntil : cur.warrantyUntil;
    if (pd && wu && wu < pd)
      throw new BadRequestException(
        "Warranty end date cannot be before the purchase date",
      );
    if (Object.keys(data).length)
      await this.inventoryAsset.updateMany({
        where: { id, orgId },
        data,
      });
    return this.getAsset(orgId, id);
  }

  /** Only items that were never handed to anyone can be deleted (typos / duplicates). Others are retired. */
  async removeAsset(orgId: string, id: string) {
    const a = await this.inventoryAsset.findFirst({
      where: { id, orgId },
      select: { id: true, status: true },
    });
    if (!a) throw new NotFoundException("Asset not found");
    if (a.status === "ASSIGNED")
      throw new BadRequestException("This asset is assigned. Return it first.");
    const used = await this.inventoryAssetEvent.count({
      where: { assetId: id, orgId, type: "ASSIGNED" },
    });
    if (used > 0)
      throw new BadRequestException(
        "This asset has been assigned before, so it is kept for history. Retire it instead.",
      );
    await this.inventoryAsset.deleteMany({ where: { id, orgId } });
    return { success: true };
  }

  // ── assign / return / status ────────────────────────────────────────────

  async assign(user: any, dto: AssignAssetsDto) {
    const orgId: string = user.orgId;
    const emp = await this.prisma.employee.findFirst({
      where: { id: dto.employeeId, orgId },
      select: {
        id: true,
        userId: true,
        firstName: true,
        lastName: true,
        status: true,
      },
    });
    if (!emp) throw new NotFoundException("Employee not found");
    if (NOT_ASSIGNABLE.includes(String(emp.status))) {
      throw new BadRequestException(
        "This employee is no longer active, so assets cannot be assigned to them",
      );
    }
    const issuedOn = toDate(dto.issuedOn) ?? todayUtc();
    const empName = `${emp.firstName} ${emp.lastName}`.trim();
    const by = this.actorName(user);
    const ids = Array.from(new Set(dto.assetIds));

    const assets = await this.prisma.$transaction(async (tx: any) => {
      // Atomic claim: only rows still IN_STOCK in this org are updated. If anything was taken meanwhile,
      // the count differs and the whole assignment is rolled back.
      const claimed = await tx.inventoryAsset.updateMany({
        where: { id: { in: ids }, orgId, status: "IN_STOCK" },
        data: {
          status: "ASSIGNED",
          assignedToId: emp.id,
          assignedOn: issuedOn,
          ...(dto.condition?.trim() ? { condition: dto.condition.trim() } : {}),
        },
      });
      if (claimed.count !== ids.length) {
        throw new ConflictException(
          "Some of the selected assets are no longer in stock. Refresh the list and try again.",
        );
      }
      await tx.inventoryAssetEvent.createMany({
        data: ids.map((assetId) => ({
          orgId,
          assetId,
          type: "ASSIGNED",
          employeeId: emp.id,
          employeeName: empName,
          eventDate: issuedOn,
          condition: dto.condition?.trim() || null,
          remarks: dto.remarks?.trim() || null,
          fromStatus: "IN_STOCK",
          toStatus: "ASSIGNED",
          byName: by,
        })),
      });
      return tx.inventoryAsset.findMany({
        where: { id: { in: ids }, orgId },
        select: { name: true, tagNo: true },
        orderBy: { tagNo: "asc" },
      });
    });

    await this.notify(
      orgId,
      user,
      emp.userId,
      "Assets assigned to you",
      `${by} assigned you: ${assets.map((a: any) => `${a.name} (${a.tagNo})`).join(", ")}.`,
      "ASSET_ASSIGNED",
    );

    return { success: true, assigned: assets.length, employee: empName };
  }

  async returnAsset(user: any, id: string, dto: ReturnAssetDto) {
    const orgId: string = user.orgId;
    const a = await this.inventoryAsset.findFirst({
      where: { id, orgId },
    });
    if (!a) throw new NotFoundException("Asset not found");
    // A deleted employee leaves the asset ASSIGNED with no holder; it must still be returnable.
    if (a.status !== "ASSIGNED")
      throw new BadRequestException("This asset is not assigned to anyone");
    const returnedOn = toDate(dto.returnedOn) ?? todayUtc();
    if (a.assignedOn && returnedOn < a.assignedOn) {
      throw new BadRequestException(
        "Return date cannot be before the date it was issued",
      );
    }
    const moveTo = dto.moveTo ?? "IN_STOCK";
    const emp = a.assignedToId
      ? await this.prisma.employee.findFirst({
          where: { id: a.assignedToId, orgId },
          select: { id: true, userId: true, firstName: true, lastName: true },
        })
      : null;
    const empName = emp
      ? `${emp.firstName} ${emp.lastName}`.trim()
      : "Former employee";
    const by = this.actorName(user);
    const condition = dto.condition?.trim() || a.condition || null;

    await this.prisma.$transaction(async (tx: any) => {
      const upd = await tx.inventoryAsset.updateMany({
        where: { id, orgId, status: "ASSIGNED", assignedToId: a.assignedToId },
        data: {
          status: moveTo,
          assignedToId: null,
          assignedOn: null,
          condition,
        },
      });
      if (upd.count !== 1)
        throw new ConflictException(
          "This asset was just changed by someone else. Refresh and try again.",
        );
      await tx.inventoryAssetEvent.create({
        data: {
          orgId,
          assetId: id,
          type: "RETURNED",
          employeeId: emp?.id ?? null,
          employeeName: empName,
          eventDate: returnedOn,
          condition,
          remarks: dto.remarks?.trim() || null,
          fromStatus: "ASSIGNED",
          toStatus: moveTo,
          meta: { issuedOn: ymd(a.assignedOn) } as any,
          byName: by,
        },
      });
    });

    if (emp) {
      await this.notify(
        orgId,
        user,
        emp.userId,
        "Asset returned",
        `${a.name} (${a.tagNo}) has been marked as returned by you. Thank you.`,
        "ASSET_RETURNED",
      );
    }
    return this.getAsset(orgId, id);
  }

  async setStatus(user: any, id: string, dto: SetAssetStatusDto) {
    const orgId: string = user.orgId;
    const a = await this.inventoryAsset.findFirst({
      where: { id, orgId },
      select: { id: true, status: true },
    });
    if (!a) throw new NotFoundException("Asset not found");
    if (a.status === "ASSIGNED")
      throw new BadRequestException("This asset is assigned. Return it first.");
    if (a.status === dto.status)
      throw new BadRequestException("The asset already has this status");
    const by = this.actorName(user);
    await this.prisma.$transaction(async (tx: any) => {
      const upd = await tx.inventoryAsset.updateMany({
        where: { id, orgId, status: a.status },
        data: { status: dto.status },
      });
      if (upd.count !== 1)
        throw new ConflictException(
          "This asset was just changed by someone else. Refresh and try again.",
        );
      await tx.inventoryAssetEvent.create({
        data: {
          orgId,
          assetId: id,
          type: "STATUS",
          eventDate: todayUtc(),
          remarks: dto.remarks?.trim() || null,
          fromStatus: a.status,
          toStatus: dto.status,
          byName: by,
        },
      });
    });
    return this.getAsset(orgId, id);
  }

  // ── employee views ──────────────────────────────────────────────────────

  /** Assets an employee currently holds (HR/Admin; used by the profile Assets tab and exit warning). */
  async assignedForEmployee(orgId: string, employeeId: string) {
    const emp = await this.prisma.employee.findFirst({
      where: { id: employeeId, orgId },
      select: { id: true },
    });
    if (!emp) throw new NotFoundException("Employee not found");
    const rows = await this.inventoryAsset.findMany({
      where: { orgId, assignedToId: employeeId, status: "ASSIGNED" },
      include: this.assetInclude,
      orderBy: [{ assignedOn: "asc" }, { tagNo: "asc" }],
    });
    return rows.map((a: any) => this.shape(a));
  }

  /**
   * Read-only view for the employee themself. Inventory items (current + returned) and the free-form items HR
   * typed on the profile, merged. No purchase info, notes or other people's assets.
   */
  async listMine(orgId: string, employeeId?: string | null) {
    if (!employeeId) return [];
    const [current, returned, profile] = await Promise.all([
      this.inventoryAsset.findMany({
        where: { orgId, assignedToId: employeeId, status: "ASSIGNED" },
        include: { category: { select: { name: true } } },
      }),
      this.inventoryAssetEvent.findMany({
        where: { orgId, employeeId, type: "RETURNED" },
        include: {
          asset: {
            select: {
              name: true,
              tagNo: true,
              serialNo: true,
              details: true,
              category: { select: { name: true } },
            },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
      this.prisma.employeeAsset.findMany({ where: { orgId, employeeId } }),
    ]);

    const out: any[] = [];
    for (const a of current as any[]) {
      out.push({
        key: `inv-${a.id}`,
        source: "INVENTORY",
        name: a.name,
        tagNo: a.tagNo,
        category: a.category?.name ?? null,
        serialNo: a.serialNo,
        issuedOn: a.assignedOn,
        returnedOn: null,
        condition: a.condition,
        details: a.details,
      });
    }
    for (const e of returned as any[]) {
      out.push({
        key: `ret-${e.id}`,
        source: "INVENTORY",
        name: e.asset?.name ?? "Asset",
        tagNo: e.asset?.tagNo ?? null,
        category: e.asset?.category?.name ?? null,
        serialNo: e.asset?.serialNo ?? null,
        issuedOn: e.meta?.issuedOn ?? null,
        returnedOn: e.eventDate,
        condition: e.condition,
        details: e.asset?.details ?? [],
      });
    }
    for (const p of profile as any[]) {
      out.push({
        key: `prof-${p.id}`,
        source: "PROFILE",
        name: p.name,
        tagNo: null,
        category: null,
        serialNo: p.serialNo,
        issuedOn: p.issuedOn,
        returnedOn: p.returnedOn,
        condition: p.condition,
        details: p.details,
      });
    }
    const t = (v: any) => (v ? new Date(v).getTime() : 0);
    // Items still with the employee first, then newest first.
    out.sort(
      (x, y) =>
        (x.returnedOn ? 1 : 0) - (y.returnedOn ? 1 : 0) ||
        t(y.issuedOn) - t(x.issuedOn),
    );
    return out;
  }

  // ── notifications (never block the main action) ─────────────────────────

  private async notify(
    orgId: string,
    actor: any,
    recipientUserId: string | null | undefined,
    title: string,
    message: string,
    type: string,
  ) {
    if (!recipientUserId) return;
    try {
      await this.notifications.createNotification({
        orgId,
        recipientId: recipientUserId,
        senderId: actor?.id || undefined,
        title,
        message,
        type,
        link: "/assets",
      });
    } catch (e: any) {
      this.logger.warn(`Asset notification failed: ${e?.message || e}`);
    }
  }
}
