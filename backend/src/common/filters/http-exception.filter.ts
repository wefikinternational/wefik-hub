import {
  ExceptionFilter, Catch, ArgumentsHost,
  HttpException, HttpStatus, Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('ExceptionFilter');

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const status = exception instanceof HttpException
      ? exception.getStatus()
      : HttpStatus.INTERNAL_SERVER_ERROR;

    let message: any = 'Internal server error';

    if (exception instanceof HttpException) {
      message = exception.getResponse();
    } else if ((exception as any)?.code && String((exception as any).code).startsWith('P')) {
      const err = exception as any;
      const meta = err.meta ? ` (${JSON.stringify(err.meta)})` : '';
      message = `Database Error [${err.code}]: ${err.message?.split('\n').pop() || 'Query failed'}${meta}`;
    } else if (exception instanceof Error) {
      message = process.env.NODE_ENV === 'production' ? 'Internal server error' : exception.message;
    }

    // 403 plan/role gates are expected — log at debug to reduce noise
    if (status === 403) {
      this.logger.debug(`${request.method} ${request.url} → 403 (${typeof message === 'object' ? message.message : message})`);
    } else if (status >= 500) {
      const logMsg = typeof message === 'object' ? (message.message || JSON.stringify(message)) : message;
      this.logger.error(`${request.method} ${request.url} → ${status} (${logMsg})`, exception instanceof Error ? exception.stack : '');
    } else {
      const logMsg = typeof message === 'object' ? (message.message || JSON.stringify(message)) : message;
      this.logger.warn(`${request.method} ${request.url} → ${status} (${logMsg})`);
    }

    response.status(status).json({
      success: false,
      statusCode: status,
      timestamp: new Date().toISOString(),
      path: request.url,
      message: typeof message === 'object' ? (message as any).message || message : message,
    });
  }
}
