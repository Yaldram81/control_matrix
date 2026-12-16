import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { CSRF_HEADER } from './common/csrf.guard';
import { loadConfig } from './config';

const ALLOWED_METHODS = ['GET', 'HEAD', 'POST', 'PATCH', 'DELETE', 'OPTIONS'];

async function bootstrap() {
  const config = loadConfig();
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: config.isProduction ? ['log', 'warn', 'error'] : ['log', 'warn', 'error', 'debug'],
    bodyParser: false,
  });

  app.set('trust proxy', config.TRUST_PROXY_HOPS);
  app.disable('x-powered-by');

  // Method allow-list (rejects TRACE, PUT, CONNECT, ...).
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (!ALLOWED_METHODS.includes(req.method)) {
      res.status(405).json({ statusCode: 405, message: 'Method not allowed' });
      return;
    }
    next();
  });

  // The API serves JSON only, so the strictest CSP applies.
  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: false,
        directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"], baseUri: ["'none'"], formAction: ["'none'"] },
      },
      crossOriginResourcePolicy: { policy: 'same-origin' },
      strictTransportSecurity: config.isProduction ? { maxAge: 31_536_000, includeSubDomains: true } : false,
    }),
  );
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  app.useBodyParser('json', { limit: '100kb' });
  app.use(cookieParser());

  // The web app normally calls the API same-origin through its BFF proxy;
  // CORS is a strict allow-list for any direct browser access.
  app.enableCors({
    origin: config.WEB_ORIGINS,
    credentials: true,
    methods: ALLOWED_METHODS,
    allowedHeaders: ['Content-Type', CSRF_HEADER],
    maxAge: 600,
  });

  app.setGlobalPrefix('api');
  app.enableShutdownHooks();

  await app.listen(config.API_PORT, config.API_HOST);
  new Logger('Bootstrap').log(`ControlMatrix API listening on http://${config.API_HOST}:${config.API_PORT}/api`);
}

bootstrap().catch((err: unknown) => {
  // Configuration errors list variable names only, never values.
  new Logger('Bootstrap').error(err instanceof Error ? err.message : 'Startup failed');
  process.exit(1);
});
