import { Body, Controller, Get, HttpCode, Module, Post, Req, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { loginSchema, registerSchema, type LoginInput, type RegisterInput } from '@controlmatrix/shared';
import type { Request, Response } from 'express';
import { AuditModule } from '../audit/audit.module';
import { AuthContext, CurrentAuth, Public } from '../common/auth-context';
import { ZodValidationPipe } from '../common/zod-validation.pipe';
import { AuthService } from './auth.service';
import { SessionService } from './session.service';

/** Tight limits on credential endpoints to slow brute force / credential stuffing. */
const AUTH_THROTTLE = { default: { limit: 10, ttl: 60_000 } };

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly sessions: SessionService,
  ) {}

  /** Issues a CSRF token (cookie + body). Must be called before any POST. */
  @Public()
  @Get('csrf')
  csrf(@Res({ passthrough: true }) res: Response) {
    return { csrfToken: this.sessions.issueCsrf(res) };
  }

  @Public()
  @Throttle(AUTH_THROTTLE)
  @Post('register')
  register(
    @Body(new ZodValidationPipe(registerSchema)) body: RegisterInput,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.auth.register(body, req, res);
  }

  @Public()
  @Throttle(AUTH_THROTTLE)
  @Post('login')
  @HttpCode(200)
  login(
    @Body(new ZodValidationPipe(loginSchema)) body: LoginInput,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.auth.login(body, req, res);
  }

  @Post('logout')
  @HttpCode(204)
  async logout(@CurrentAuth() auth: AuthContext, @Res({ passthrough: true }) res: Response): Promise<void> {
    await this.auth.logout(auth, res);
  }

  @Get('me')
  me(@CurrentAuth() auth: AuthContext) {
    return this.auth.profile(auth);
  }
}

@Module({
  imports: [AuditModule],
  controllers: [AuthController],
  providers: [AuthService, SessionService],
  exports: [SessionService],
})
export class AuthModule {}
