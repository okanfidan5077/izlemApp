import { ArgumentsHost, BadRequestException, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { GlobalExceptionFilter } from './global-exception.filter';

function run(exception: unknown) {
  const json = jest.fn();
  const status = jest.fn().mockReturnValue({ json });
  const host = {
    switchToHttp: () => ({
      getResponse: () => ({ status }),
      getRequest: () => ({ method: 'POST', url: '/api/test' }),
    }),
  } as unknown as ArgumentsHost;

  new GlobalExceptionFilter().catch(exception, host);
  return { code: status.mock.calls[0][0], body: json.mock.calls[0][0] };
}

describe('GlobalExceptionFilter', () => {
  beforeAll(() => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });

  it('passes HTTP exception messages through', () => {
    const { code, body } = run(new BadRequestException('Bad input'));
    expect(code).toBe(400);
    expect(body.message).toBe('Bad input');
  });

  it('hides the details of unexpected errors', () => {
    const { code, body } = run(
      new Error('Invalid `prisma.user.create()` at C:\\secret\\path.ts'),
    );
    expect(code).toBe(500);
    expect(body.message).toBe('Internal server error');
  });

  it('maps a unique-constraint error to 409 without query details', () => {
    const err = new Prisma.PrismaClientKnownRequestError(
      'Unique constraint failed on the fields: (`email`)',
      { code: 'P2002', clientVersion: 'test' },
    );
    const { code, body } = run(err);
    expect(code).toBe(409);
    expect(body.message).not.toContain('email');
  });

  it('maps a record-not-found error to 404', () => {
    const err = new Prisma.PrismaClientKnownRequestError('No record', {
      code: 'P2025',
      clientVersion: 'test',
    });
    expect(run(err).code).toBe(404);
  });
});
