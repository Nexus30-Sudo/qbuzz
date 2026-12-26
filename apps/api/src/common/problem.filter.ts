import {
  Catch,
  HttpException,
  Logger,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import type { ProblemDetails } from '@qbuzz/contracts';
import type { Request, Response } from 'express';
import { ProblemError } from './problem.js';

const TITLES: Record<number, string> = {
  400: 'Bad request',
  401: 'Sign-in required',
  403: 'Forbidden',
  404: 'Not found',
  405: 'Method not allowed',
  409: 'Conflict',
  413: 'Payload too large',
  415: 'Unsupported media type',
  422: 'Validation failed',
  429: 'Too many requests',
  500: 'Internal error',
  503: 'Service unavailable',
};

interface BodyParserError {
  type?: string;
  status?: number;
  statusCode?: number;
}

/** Renders every error as application/problem+json without leaking internals. */
@Catch()
export class ProblemFilter implements ExceptionFilter {
  private readonly logger = new Logger('ProblemFilter');

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const response = http.getResponse<Response>();
    const request = http.getRequest<Request & { id?: string }>();
    if (response.headersSent) return;

    const body = this.toProblem(exception, request);
    body.traceId = typeof request.id === 'string' ? request.id : undefined;
    if (body.status === 429) response.setHeader('Retry-After', '60');
    response.status(body.status).type('application/problem+json').json(body);
  }

  private toProblem(exception: unknown, request: Request): ProblemDetails {
    if (exception instanceof ProblemError) {
      return {
        type: `urn:qbuzz:problem:${exception.code}`,
        title: exception.title,
        status: exception.status,
        code: exception.code,
        ...(exception.detail === undefined ? {} : { detail: exception.detail }),
        ...(exception.errors === undefined ? {} : { errors: exception.errors }),
      };
    }
    if (exception instanceof ThrottlerException) {
      return this.simple(429, 'rate_limited', 'Too many requests. Wait a minute and try again.');
    }
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      if (status === 404)
        return this.simple(
          404,
          'route_not_found',
          `No route for ${request.method} ${request.path}.`,
        );
      // The Express adapter wraps body-parser's SyntaxError in a BadRequestException.
      if (status === 400 && exception.cause instanceof SyntaxError) {
        return this.simple(400, 'malformed_json', 'The request body is not valid JSON.');
      }
      return this.simple(
        status,
        status === 413 ? 'payload_too_large' : 'http_error',
        exception.message,
      );
    }
    const parserError = exception as BodyParserError;
    if (parserError.type === 'entity.parse.failed') {
      return this.simple(400, 'malformed_json', 'The request body is not valid JSON.');
    }
    if (parserError.type === 'entity.too.large') {
      return this.simple(413, 'payload_too_large', 'The request body is too large.');
    }
    this.logger.error({ err: exception, path: request.path }, 'Unhandled error');
    return this.simple(
      500,
      'internal_error',
      'Something went wrong on our side. Quote the trace id if you contact support.',
    );
  }

  private simple(status: number, code: string, detail: string): ProblemDetails {
    return {
      type: `urn:qbuzz:problem:${code}`,
      title: TITLES[status] ?? 'Error',
      status,
      code,
      detail,
    };
  }
}
