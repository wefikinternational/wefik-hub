import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../../prisma/prisma.service";
import { AssetItemDto } from "./dto/employee-assets.dto";

/** Parse 'yyyy-mm-dd' (or ISO) to a UTC-midnight Date for @db.Date columns. '' / null clears it. */
function toDate(value?: string | null): Date | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!m) throw new BadRequestException(`Invalid date: ${value}`);
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  if (Number.isNaN(d.getTime()))
    throw new BadRequestException(`Invalid date: ${value}`);
  return d;
}

function cleanDetails(details?: { key: string; value?: string }[]) {
  return (details || [])
    .map((d) => ({ key: (d.key || "").trim(), value: (d.value || "").trim() }))
    .filter((d) => d.key.length > 0);
}

@Injectable()
export class EmployeeAssetsService {
  constructor(private readonly prisma: PrismaService) {}

  private async assertEmployeeInOrg(orgId: string, employeeId: string) {
    const emp = await this.prisma.employee.findFirst({
      where: { id: employeeId, orgId },
      select: { id: true },
    });
    if (!emp) throw new NotFoundException("Employee not found");
  }

  /** Full records for HR / Admin. */
  async listForEmployee(orgId: string, employeeId: string) {
    await this.assertEmployeeInOrg(orgId, employeeId);
    return (this.prisma as any).employeeAsset.findMany({
      where: { orgId, employeeId },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    });
  }

  /** Read-only view for the employee themself: no remarks, no internal fields. */
  async listMine(orgId: string, employeeId?: string | null) {
    if (!employeeId) return [];
    const rows = await (this.prisma as any).employeeAsset.findMany({
      where: { orgId, employeeId },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    });
    return rows.map((a) => ({
      id: a.id,
      name: a.name,
      serialNo: a.serialNo,
      issuedOn: a.issuedOn,
      returnedOn: a.returnedOn,
      condition: a.condition,
      details: a.details,
    }));
  }

  /**
   * Save the whole list for one employee in a single transaction:
   * items with an id are updated (must belong to this employee + org), items without an id are created,
   * and existing items missing from the payload are deleted.
   */
  async sync(orgId: string, employeeId: string, items: AssetItemDto[]) {
    await this.assertEmployeeInOrg(orgId, employeeId);

    const existing = await (this.prisma as any).employeeAsset.findMany({
      where: { orgId, employeeId },
      select: { id: true },
    });
    const existingIds = new Set<string>(
      existing.map((e: { id: string }) => e.id),
    );

    for (const it of items) {
      if (it.id && !existingIds.has(it.id)) {
        throw new BadRequestException("Asset does not belong to this employee");
      }
      if (!it.name || !it.name.trim())
        throw new BadRequestException("Asset name is required");
    }

    const keepIds = new Set(
      items.filter((i) => i.id).map((i) => i.id as string),
    );
    const toDelete = [...existingIds].filter((id) => !keepIds.has(id));

    await this.prisma.$transaction(async (tx) => {
      if (toDelete.length) {
        await (tx as any).employeeAsset.deleteMany({
          where: { id: { in: toDelete }, orgId, employeeId },
        });
      }
      for (let idx = 0; idx < items.length; idx++) {
        const it = items[idx];
        const data = {
          name: it.name.trim(),
          serialNo: it.serialNo?.trim() || null,
          issuedOn: toDate(it.issuedOn) ?? null,
          returnedOn: toDate(it.returnedOn) ?? null,
          condition: it.condition?.trim() || null,
          remarks: it.remarks?.trim() || null,
          details: cleanDetails(it.details) as any,
          sortOrder: idx,
        };
        if (it.id) {
          await (tx as any).employeeAsset.updateMany({
            where: { id: it.id, orgId, employeeId },
            data,
          });
        } else {
          await (tx as any).employeeAsset.create({
            data: { ...data, orgId, employeeId },
          });
        }
      }
    });

    return this.listForEmployee(orgId, employeeId);
  }
}
