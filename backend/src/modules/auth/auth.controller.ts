import { assertPasswordPolicy } from '../../common/security/password-policy';
import {
  Controller, Post, Get, Put, Body, UseGuards,
  SetMetadata, HttpCode, HttpStatus, Request, BadRequestException, ForbiddenException, Res, UseInterceptors,
} from '@nestjs/common';
import type { Response } from 'express';
import { RefreshCookieInterceptor, clearRefreshCookie, refreshTokenFrom } from './refresh-cookie';
import { createHash, timingSafeEqual } from 'crypto';
import { IsString, MaxLength } from 'class-validator';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { UpdatePreferencesDto } from './dto/update-preferences.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { ChangeEmailDto } from './dto/change-email.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { JwtAuthGuard, IS_PUBLIC_KEY, AllowWithTempPassword } from '../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

class LmsExchangeDto {
  @IsString() @MaxLength(200) code: string;
}

@ApiTags('Auth')
@Controller('auth')
@UseInterceptors(RefreshCookieInterceptor)
export class AuthController {
  constructor(private authService: AuthService) { }

  @Post('login')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Login with email and password' })
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  @Post('forgot-password')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Request password reset email' })
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.authService.forgotPassword(dto.email);
  }

  @Post('reset-password')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Reset password using token' })
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.authService.resetPassword(dto.token, dto.password);
  }

  @Post('refresh')
  @Public()
  @HttpCode(HttpStatus.OK)
  refresh(@Request() req: any, @Body() dto: RefreshTokenDto) {
    return this.authService.refreshToken(refreshTokenFrom(req, dto?.refreshToken));
  }

  @Post('logout')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Logout — clears refresh tokens server-side' })
  async logout(@Request() req: any, @Body() body: { refreshToken?: string }, @Res({ passthrough: true }) res: Response) {
    // Public so an expired access token can still log out, but the token's
    // signature is verified before anything is deleted (expiry is ignored).
    const authHeader: string = req.headers?.authorization ?? '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
    await this.authService.logoutWithToken(token, refreshTokenFrom(req, body?.refreshToken));
    clearRefreshCookie(req, res);
    return { message: 'Logged out successfully' };
  }

  @Post('lms-code')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Single-use code (60 s) to open the LMS without logging in again' })
  lmsCode(@CurrentUser() user: any) {
    if (!user?.id || user.isApiKey) throw new BadRequestException('Not available for API keys');
    return this.authService.createLmsHandoffCode(user.id);
  }

  @Post('lms-exchange')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Exchange an LMS hand-off code for a token pair' })
  lmsExchange(@Body() dto: LmsExchangeDto) {
    return this.authService.exchangeLmsHandoffCode(dto.code);
  }

  @Get('me')
  @AllowWithTempPassword()
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get current user' })
  me(@CurrentUser() user: any) {
    return user;
  }

  @Put('me/preferences')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update user email preferences' })
  updatePreferences(@CurrentUser('id') userId: string, @Body() preferences: UpdatePreferencesDto) {
    return this.authService.updatePreferences(userId, preferences);
  }

  @Post('change-password')
  @AllowWithTempPassword()
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  changePassword(@CurrentUser('id') userId: string, @Body() dto: ChangePasswordDto) {
    return this.authService.changePassword(userId, dto.currentPassword, dto.newPassword);
  }

  @Post('change-email')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Change your own sign-in email (logins without an employee record)' })
  changeEmail(@CurrentUser('id') userId: string, @Body() dto: ChangeEmailDto) {
    return this.authService.changeEmail(userId, dto.currentPassword, dto.newEmail);
  }

  @Post('setup/super-admin')
  @Public()
  @HttpCode(HttpStatus.CREATED)
  setupSuperAdmin(@Body() body: { email: string; password: string; setupKey: string }) {
    // Closed unless SETUP_KEY is configured (>= 16 chars) and matches; the service also
    // refuses once any super admin exists, so this works exactly once per install.
    const expected = process.env.SETUP_KEY ?? '';
    const given = typeof body?.setupKey === 'string' ? body.setupKey : '';
    const a = createHash('sha256').update(given).digest();
    const b = createHash('sha256').update(expected).digest();
    if (expected.length < 16 || !given || !timingSafeEqual(a, b)) throw new ForbiddenException('Invalid setup key');
    if (typeof body.email !== 'string' || typeof body.password !== 'string' || body.password.length < 12) {
      throw new BadRequestException('email and a password of at least 12 characters are required');
    }
    assertPasswordPolicy(body.password);
    return this.authService.createSuperAdmin(body.email.trim().toLowerCase(), body.password);
  }
}
