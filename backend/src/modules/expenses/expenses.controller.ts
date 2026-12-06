import { Controller, Get, Post, Body, Patch, Param, UseGuards, Req, Delete, UseInterceptors, UploadedFile, BadRequestException, NotFoundException, Query, Res, ForbiddenException } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { ExpensesService, receiptKeyFromUrl, receiptPath } from './expenses.service';
import { CreateExpenseDto, UpdateExpenseStatusDto } from './dto/expenses.dto';
import { Request, Response } from 'express';
import { FileInterceptor } from '@nestjs/platform-express';
import { StorageService } from '../storage/storage.service';
import { memoryStorage } from 'multer';
import { Role } from '@prisma/client';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';

const RECEIPT_TYPES: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', pdf: 'application/pdf' };

@ApiTags('expenses')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('expenses')
export class ExpensesController {
  constructor(
    private readonly expensesService: ExpensesService,
    private readonly storage: StorageService
  ) {}

  @Post('categories')
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @ApiOperation({ summary: 'Create an expense category' })
  createCategory(@Req() req: Request, @Body() body: { name: string; description?: string }) {
    const user = req.user as any;
    return this.expensesService.createCategory(user.orgId, body.name, body.description);
  }

  @Get('categories')
  @ApiOperation({ summary: 'Get all expense categories for org' })
  getCategories(@Req() req: Request) {
    const user = req.user as any;
    return this.expensesService.getCategories(user.orgId);
  }

  @Delete('categories/:id')
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @ApiOperation({ summary: 'Delete an expense category' })
  deleteCategory(@Req() req: Request, @Param('id') id: string) {
    const user = req.user as any;
    return this.expensesService.deleteCategory(user.orgId, id);
  }

  @Post('upload-receipt')
  @ApiOperation({ summary: 'Upload an expense receipt image/document' })
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 1 } }))
  async uploadReceipt(@Req() req: Request, @UploadedFile() file: Express.Multer.File) {
    if (!file) throw new BadRequestException('No file uploaded');
    const ext = (file.originalname.split('.').pop() || '').toLowerCase();
    if (!RECEIPT_TYPES[ext]) throw new BadRequestException('Receipts must be PDF, PNG, JPG or WEBP (max 10 MB)');
    const orgId = (req.user as any)?.orgId;
    if (!orgId) throw new BadRequestException('No organization');
    const stored = await this.storage.upload({
      buffer: file.buffer,
      originalName: `receipt.${ext}`,
      mimeType: RECEIPT_TYPES[ext],
      folder: `orgs/${orgId}/expenses`,
    });
    // Relative path: the app fetches it with the user's token (receipts are private).
    return { url: receiptPath(stored.key) };
  }

  @Get('receipt')
  @ApiOperation({ summary: 'View/Download an expense receipt (own org; non-HR only own or team claims)' })
  async getReceipt(@Req() req: Request, @Query('key') rawKey: string, @Res() res: Response) {
    const key = receiptKeyFromUrl(rawKey || '');
    if (!key) throw new BadRequestException('Invalid receipt key');
    if (!(await this.expensesService.canViewReceipt(req.user, key))) throw new ForbiddenException('Not allowed to view this receipt');
    let buffer: Buffer;
    try { buffer = await this.storage.getBuffer(key); } catch { throw new NotFoundException('Receipt not found'); }
    res.setHeader('Content-Type', RECEIPT_TYPES[key.split('.').pop()!.toLowerCase()]);
    res.setHeader('Content-Disposition', 'inline; filename="receipt"');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=300');
    res.send(buffer);
  }

  @Post()
  @ApiOperation({ summary: 'Submit a new expense claim' })
  createExpense(@Req() req: Request, @Body() dto: CreateExpenseDto) {
    return this.expensesService.createExpense(req, dto);
  }

  @Get('my')
  @ApiOperation({ summary: 'Get current user expenses' })
  getMyExpenses(@Req() req: Request) {
    return this.expensesService.getMyExpenses(req);
  }

  @Get('all')
  @ApiOperation({ summary: 'Get all expenses for the org (Admin/HR)' })
  getAllExpenses(@Req() req: Request) {
    return this.expensesService.getAllExpenses(req);
  }

  @Patch(':id/status')
  @ApiOperation({ summary: 'Approve or Reject an expense (Admin/HR)' })
  updateExpenseStatus(
    @Param('id') id: string,
    @Req() req: Request,
    @Body() dto: UpdateExpenseStatusDto
  ) {
    return this.expensesService.updateExpenseStatus(id, req, dto);
  }
}
