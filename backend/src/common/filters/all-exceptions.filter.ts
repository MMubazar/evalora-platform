import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import type { Request, Response } from 'express';
import { mongo } from 'mongoose';
import { ThrottlerException } from '@nestjs/throttler';

interface ErrorBody {
  statusCode: number;
  error: string;
  message: string | string[];
  code?: string;
  requestId?: string;
}

/**
 * Uniform error envelope. Unexpected errors are logged with full detail server-side but only a
 * generic message reaches the client — no stack traces, driver messages or internal paths.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Exceptions');

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request>();
    const requestId = typeof req.id === 'string' || typeof req.id === 'number' ? String(req.id) : undefined;

    let body: ErrorBody;
    if (exception instanceof ThrottlerException) {
      body = { statusCode: 429, error: 'Too Many Requests', message: 'Too many requests, slow down.' };
    } else if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const response = exception.getResponse();
      const r = typeof response === 'string' ? { message: response } : (response as Record<string, unknown>);
      body = {
        statusCode: status,
        error: typeof r.error === 'string' ? r.error : HttpStatus[status] ?? 'Error',
        message: (r.message as string | string[]) ?? exception.message,
        ...(typeof r.code === 'string' ? { code: r.code } : {}),
      };
    } else if (exception instanceof mongo.MongoServerError && exception.code === 11000) {
      body = { statusCode: 409, error: 'Conflict', message: 'Resource already exists' };
    } else {
      this.logger.error({ err: exception, requestId }, 'Unhandled exception');
      body = { statusCode: 500, error: 'Internal Server Error', message: 'An unexpected error occurred' };
    }

    res.status(body.statusCode).json({ ...body, requestId });
  }
}
