import { Injectable, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';

export const DOC_CATEGORIES = [
  { key: 'ID_PROOF',      label: 'ID Proof',        desc: 'Aadhaar, PAN, Passport, Voter ID' },
  { key: 'OFFER_LETTER',  label: 'Offer Letter',     desc: 'Signed offer letter' },
  { key: 'ADDRESS_PROOF', label: 'Address Proof',    desc: 'Utility bill, Bank statement, Rent agreement' },
  { key: 'MEDICAL',       label: 'Medical',          desc: 'Medical certificates, Health records' },
  { key: 'LEAVE_MEDICAL', label: 'Sick Leave Medical',desc: 'Medical docs attached to sick leave' },
  { key: 'CONTRACT',      label: 'Contract',         desc: 'Employment contract, NDA' },
  { key: 'RESUME',        label: 'Resume / CV',      desc: 'Resume or curriculum vitae' },
  { key: 'CERTIFICATE',   label: 'Certificate',      desc: 'Educational or professional certificates' },
  { key: 'OTHER',         label: 'Other',            desc: 'Any other document' },
];

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB
const ALLOWED_TYPES = [
  'application/pdf',
  'image/jpeg', 'image/jpg', 'image/png', 'image/webp',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];

@Injectable()
export class DocumentsService {
  constructor(
    private prisma: PrismaService,
    private storage: StorageService,
  ) {}

  async listDocuments(employeeIdOrEmail: string, orgId: string, category?: string) {
    const emp = await this.prisma.employee.findFirst({
      where: {
        orgId,
        OR: [
          { id: employeeIdOrEmail },
          { userId: employeeIdOrEmail },
          { email: { equals: employeeIdOrEmail, mode: 'insensitive' } },
          { personalEmail: { equals: employeeIdOrEmail, mode: 'insensitive' } },
        ],
      },
    });
    if (!emp) throw new NotFoundException('Employee not found');

    const docs = await this.prisma.employeeDocument.findMany({
      where: { employeeId: emp.id, orgId, isActive: true, ...(category ? { category } : {}) },
      orderBy: [{ category: 'asc' }, { createdAt: 'desc' }],
    });

    // Group by category
    const grouped: Record<string, any[]> = {};
    for (const doc of docs) {
      if (!grouped[doc.category]) grouped[doc.category] = [];
      grouped[doc.category].push(doc);
    }
    return { employeeId: emp.id, employee: { id: emp.id, firstName: emp.firstName, lastName: emp.lastName, email: emp.email }, documents: docs, grouped, categories: DOC_CATEGORIES };
  }

  async uploadDocument(opts: {
    orgId: string;
    employeeId: string;
    uploadedBy: string;
    file: Express.Multer.File;
    category: string;
    name: string;
    notes?: string;
    leaveRequestId?: string;
  }) {
    const emp = await this.prisma.employee.findFirst({
      where: {
        orgId: opts.orgId,
        OR: [
          { id: opts.employeeId },
          { userId: opts.employeeId },
          { email: { equals: opts.employeeId, mode: 'insensitive' } },
          { personalEmail: { equals: opts.employeeId, mode: 'insensitive' } },
        ],
      },
    });
    if (!emp) throw new NotFoundException('Employee not found');
    const targetEmpId = emp.id;

    if (opts.file.size > MAX_FILE_SIZE)
      throw new ForbiddenException('File too large — maximum 10MB');
    if (!ALLOWED_TYPES.includes(opts.file.mimetype))
      throw new ForbiddenException('File type not allowed. Use PDF, JPG, PNG, or Word documents');

    // Category must be one of the known keys: it becomes part of the storage path.
    const category = String(opts.category ?? '').trim().toUpperCase();
    if (!DOC_CATEGORIES.some((c) => c.key === category)) throw new BadRequestException('Unknown document category');

    // Folder structure: orgs/{orgId}/employees/{empId}/{category}/
    const folder = `orgs/${opts.orgId}/employees/${targetEmpId}/${category.toLowerCase()}`;

    const stored = await this.storage.upload({
      buffer: opts.file.buffer,
      originalName: opts.file.originalname,
      mimeType: opts.file.mimetype,
      folder,
    });

    return this.prisma.employeeDocument.create({
      data: {
        orgId:         opts.orgId,
        employeeId:    targetEmpId,
        category,
        name:          opts.name,
        fileName:      opts.file.originalname,
        fileKey:       stored.key,
        fileSize:      opts.file.size,
        mimeType:      opts.file.mimetype,
        storageDriver: stored.driver,
        uploadedBy:    opts.uploadedBy,
        notes:         opts.notes,
        leaveRequestId: opts.leaveRequestId,
      },
    });
  }

  async downloadDocument(id: string, orgId: string, ownEmployeeId?: string | null) {
    const doc = await this.prisma.employeeDocument.findFirst({
      where: { id, orgId, isActive: true },
    });
    if (!doc) throw new NotFoundException('Document not found');
    // Non-HR callers may only open their own documents (same 404 as "missing").
    if (ownEmployeeId !== undefined && doc.employeeId !== ownEmployeeId) throw new NotFoundException('Document not found');

    const buffer = await this.storage.getBuffer(doc.fileKey);
    return { buffer, doc };
  }

  async deleteDocument(id: string, orgId: string) {
    const doc = await this.prisma.employeeDocument.findFirst({
      where: { id, orgId },
    });
    if (!doc) throw new NotFoundException('Document not found');

    // Soft delete first, then attempt storage cleanup
    await this.prisma.employeeDocument.update({
      where: { id }, data: { isActive: false },
    });
    await this.storage.delete(doc.fileKey).catch(() => {});
    return { message: 'Document deleted' };
  }

  // Called when a sick leave is approved — links uploaded medical docs
  async attachLeaveDocument(opts: {
    orgId: string;
    employeeId: string;
    leaveRequestId: string;
    file: Express.Multer.File;
    uploadedBy: string;
  }) {
    return this.uploadDocument({
      ...opts,
      category: 'LEAVE_MEDICAL',
      name:     `Medical Certificate — Leave ${new Date().toLocaleDateString('en-IN')}`,
    });
  }

  getCategories() {
    return DOC_CATEGORIES;
  }
}
