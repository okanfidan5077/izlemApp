import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import { Prisma } from '@prisma/client';

const PRISMA_ERROR_MAP: Record<string, [number, string]> = {
  P2002: [HttpStatus.CONFLICT, 'A record with these values already exists'],
  P2003: [HttpStatus.BAD_REQUEST, 'A related record does not exist'],
  P2025: [HttpStatus.NOT_FOUND, 'Record not found'],
};

/**
 * Global exception filter that catches all HTTP exceptions
 * and formats them into a standardized JSON response.
 */
@Catch()
export class GlobalExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message = 'Internal server error';
    let error = 'Internal Server Error';

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const exceptionResponse = exception.getResponse();

      if (typeof exceptionResponse === 'string') {
        message = exceptionResponse;
      } else if (typeof exceptionResponse === 'object') {
        const responseObj = exceptionResponse as Record<string, unknown>;
        message = (responseObj.message as string) || message;
        error = (responseObj.error as string) || this.getErrorName(status);
      }
    } else if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      // Map common database errors; never expose query details to clients
      const mapped = PRISMA_ERROR_MAP[exception.code];
      if (mapped) {
        [status, message] = mapped;
        error = this.getErrorName(status);
      }
      this.logger.error(
        `Database error ${exception.code}: ${exception.message}`,
        exception.stack,
      );
    } else if (exception instanceof Error) {
      // Keep internal details in the server log only
      this.logger.error(
        `Unhandled exception: ${exception.message}`,
        exception.stack,
      );
    }

    // Log the error for monitoring
    this.logger.warn(
      `${request.method} ${request.url} - ${status} - ${message}`,
    );

    response.status(status).json({
      success: false,
      statusCode: status,
      error,
      message,
      timestamp: new Date().toISOString(),
      path: request.url,
    });
  }

  private getErrorName(status: number): string {
    switch (status) {
      case 400:
        return 'Bad Request';
      case 401:
        return 'Unauthorized';
      case 403:
        return 'Forbidden';
      case 404:
        return 'Not Found';
      case 409:
        return 'Conflict';
      case 422:
        return 'Unprocessable Entity';
      default:
        return 'Error';
    }
  }
}
