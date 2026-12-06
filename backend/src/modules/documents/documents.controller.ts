import { isHrSide } from '../../common/tenant/tenant.util';
import {
  Controller, Get, Post, Delete, Param, Query,
  UseGuards, UseInterceptors, UploadedFile, Body, Res, ForbiddenException, BadRequestException
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation, ApiConsumes } from '@nestjs/swagger';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import type { Response } from 'express';
import { DocumentsService } from './documents.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { OrgId } from '../../common/decorators/org-context.decorator';
import { Role } from '@prisma/client';

@ApiTags('Documents')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('documents')
export class DocumentsController {
  constructor(private service: DocumentsService) {}

  @Get('categories')
  getCategories() {
    return this.service.getCategories();
  }

  @Get('employee/:employeeId')
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER, Role.EMPLOYEE)
  @ApiOperation({ summary: 'List documents for an employee' })
  listDocuments(
    @Param('employeeId') employeeId: string,
    @OrgId() orgId: string,
    @Query('category') category?: string,
    @CurrentUser() user?: any,
  ) {
    if (!isHrSide(user) && user?.employeeId !== employeeId) {
      throw new ForbiddenException('You can only view your own documents');
    }
    return this.service.listDocuments(employeeId, orgId, category);
  }

  @Post('employee/:employeeId')
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 1 } }))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload a document for an employee' })
  uploadDocument(
    @Param('employeeId') employeeId: string,
    @OrgId() orgId: string,
    @CurrentUser() user: any,
    @UploadedFile() file: Express.Multer.File,
    @Body() body: { category: string; name: string; notes?: string; leaveRequestId?: string },
  ) {
    if (!file) throw new BadRequestException('No file uploaded');
    return this.service.uploadDocument({
      orgId, employeeId,
      uploadedBy: user.id ?? user.sub,
      file, ...body,
    });
  }

  @Get(':id/download')
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER, Role.EMPLOYEE)
  @ApiOperation({ summary: 'Download a document' })
  async downloadDocument(
    @Param('id') id: string,
    @OrgId() orgId: string,
    @Res() res: Response,
    @CurrentUser() user: any,
  ) {
    const { buffer, doc } = await this.service.downloadDocument(id, orgId, isHrSide(user) ? undefined : (user?.employeeId ?? null));
    // Only types the upload accepts are served as themselves; the name is sanitised.
    const SAFE = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    res.setHeader('Content-Type', SAFE.includes(doc.mimeType) ? doc.mimeType : 'application/octet-stream');
    res.setHeader('Content-Disposition', `${SAFE.includes(doc.mimeType) ? 'inline' : 'attachment'}; filename="${String(doc.fileName || 'document').replace(/[^\w.\- ]/g, '_')}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Length', buffer.length);
    res.send(buffer);
  }

  @Delete(':id')
  @Roles(Role.ORG_ADMIN, Role.HR_MANAGER)
  @ApiOperation({ summary: 'Delete a document' })
  deleteDocument(@Param('id') id: string, @OrgId() orgId: string) {
    return this.service.deleteDocument(id, orgId);
  }
}
