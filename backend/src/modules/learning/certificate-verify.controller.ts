import { Controller, Get, Param, SetMetadata } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { IS_PUBLIC_KEY } from '../../common/guards/jwt-auth.guard';
import { LearningCertificatesService } from './learning-certificates.service';
import { LearningLibraryService } from './learning-library.service';

const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

/**
 * Public certificate check (no login): anyone holding a certificate can confirm it is genuine.
 * Returns only what is printed on the certificate. Rate-limited per IP in main.ts.
 */
@ApiTags('learning')
@Controller('learning/verify')
export class CertificateVerifyController {
  constructor(private readonly certificates: LearningCertificatesService) {}

  @Public()
  @Get(':code')
  @ApiOperation({ summary: 'Check a certificate code (public)' })
  verify(@Param('code') code: string) {
    return this.certificates.verify(code);
  }
}

/** wefik.in asks here whether a one-time word was made by this server (see LearningLibraryService). */
@ApiTags('learning')
@Controller('learning/library')
export class LibraryConfirmController {
  constructor(private readonly library: LearningLibraryService) {}

  @Public()
  @Get('confirm/:word')
  @ApiOperation({ summary: 'Confirm a one-time word (public)' })
  confirm(@Param('word') word: string) {
    return this.library.confirm(word);
  }
}
