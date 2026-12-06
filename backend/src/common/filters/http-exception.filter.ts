import {
  ExceptionFilter, Catch, ArgumentsHost,
  HttpException, HttpStatus, Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';

/** Common Prisma errors turned into plain answers (no table/column names). */
const PRISMA_ERRORS: Record<string, [number, string]> = {
  P2002: [HttpStatus.CONFLICT, 'A record with these details already exists.'],
  P2003: [HttpStatus.BAD_REQUEST, 'This refers to a record that does not exist, or the record is still in use.'],
  P2025: [HttpStatus.NOT_FOUND, 'Record not found.'],
  P2000: [HttpStatus.BAD_REQUEST, 'One of the values is too long.'],
};

@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('ExceptionFilter');

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    let status = exception instanceof HttpException
      ? exception.getStatus()
      : HttpStatus.INTERNAL_SERVER_ERROR;

    // Internal details (database messages, error text) go to the server log only.
    // Clients see them solely when NODE_ENV=development.
    const showDetails = process.env.NODE_ENV === 'development';
    let message: any = 'Internal server error';
    let logDetail = '';

    if (exception instanceof HttpException) {
      message = exception.getResponse();
    } else if ((exception as any)?.code && /^P\d{4}$/.test(String((exception as any).code))) {
      const err = exception as any;
      logDetail = `Database Error [${err.code}]: ${err.message?.split('\n').pop() || 'Query failed'}${err.meta ? ` (${JSON.stringify(err.meta)})` : ''}`;
      const known = PRISMA_ERRORS[err.code];
      if (known) { status = known[0]; message = known[1]; }
      else message = 'Something went wrong while saving or reading data.';
      if (showDetails) message = logDetail;
    } else if (exception instanceof Error) {
      logDetail = exception.message;
      message = showDetails ? exception.message : 'Internal server error';
    }

    // 403 plan/role gates are expected — log at debug to reduce noise
    if (status === 403) {
      this.logger.debug(`${request.method} ${request.url} → 403 (${typeof message === 'object' ? message.message : message})`);
    } else if (status >= 500) {
      const logMsg = logDetail || (typeof message === 'object' ? (message.message || JSON.stringify(message)) : message);
      this.logger.error(`${request.method} ${request.url} → ${status} (${logMsg})`, exception instanceof Error ? exception.stack : '');
    } else {
      const logMsg = logDetail || (typeof message === 'object' ? (message.message || JSON.stringify(message)) : message);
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
