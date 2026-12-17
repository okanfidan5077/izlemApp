import { BadRequestException } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { AuthService } from './auth.service';

jest.mock('bcrypt', () => ({ hash: jest.fn().mockResolvedValue('hashed') }));

function setup(student: { id: string } | null) {
  const prisma = {
    school: { findUnique: jest.fn().mockResolvedValue({ id: 'school_1' }) },
    user: {
      findUnique: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockImplementation(({ data }) => ({
        id: 'new_user',
        ...data,
        school: { id: 'school_1', name: 'İzlem Academy' },
      })),
    },
    student: { findFirst: jest.fn().mockResolvedValue(student) },
  };
  return { service: new AuthService(prisma as never, {} as never), prisma };
}

const base = {
  email: 'new@test.local',
  password: 'Secret12345!',
  firstName: 'Hasan',
  lastName: 'Yılmaz',
  schoolId: 'school_1',
};

describe('AuthService.register', () => {
  it('links a parent to the student found by ID or student number', async () => {
    const { service, prisma } = setup({ id: 'student_1' });
    await service.register({
      ...base,
      role: UserRole.PARENT,
      studentId: ' 1001 ',
    });

    expect(prisma.student.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          schoolId: 'school_1',
          isActive: true,
          OR: [{ id: '1001' }, { studentNo: '1001' }],
        },
      }),
    );
    const { data } = prisma.user.create.mock.calls[0][0];
    expect(data.students).toEqual({ connect: { id: 'student_1' } });
    expect(data).not.toHaveProperty('studentId');
    expect(data.isActive).toBe(false);
  });

  it('rejects a parent whose student is not in the school', async () => {
    const { service, prisma } = setup(null);
    await expect(
      service.register({ ...base, role: UserRole.PARENT, studentId: 'x' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.user.create).not.toHaveBeenCalled();
  });

  it('rejects a parent without a student ID', async () => {
    const { service } = setup(null);
    await expect(
      service.register({ ...base, role: UserRole.PARENT }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('ignores a student ID sent for non-parent roles', async () => {
    const { service, prisma } = setup({ id: 'student_1' });
    await service.register({
      ...base,
      role: UserRole.TEACHER,
      studentId: 'student_1',
    });
    const { data } = prisma.user.create.mock.calls[0][0];
    expect(data).not.toHaveProperty('students');
    expect(data).not.toHaveProperty('studentId');
  });
});
