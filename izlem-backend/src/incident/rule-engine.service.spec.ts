import { Logger } from '@nestjs/common';
import { ActionType } from '@prisma/client';
import { RuleEngineService } from './rule-engine.service';

const SCHOOL = 'school_1';
const semester = {
  startDate: new Date('2026-09-01'),
  endDate: new Date('2027-01-31'),
};

function rule(id: string, threshold: number, actionType: ActionType) {
  return {
    id,
    threshold,
    actionType,
    description: `rule ${id}`,
    category: { name: 'Late to Class' },
  };
}

function setup(opts: { count: number; rules: ReturnType<typeof rule>[] }) {
  const parent = { id: 'parent_1', email: 'p@test.local' };
  const prisma = {
    semesterConfig: { findFirst: jest.fn().mockResolvedValue(semester) },
    incident: { count: jest.fn().mockResolvedValue(opts.count) },
    disciplineRule: { findMany: jest.fn().mockResolvedValue(opts.rules) },
    student: {
      findUnique: jest.fn().mockResolvedValue({
        id: 'student_1',
        firstName: 'Ali',
        lastName: 'Yılmaz',
        parentUsers: [parent],
      }),
    },
    triggeredAction: {
      create: jest.fn().mockImplementation(({ data }) => ({
        id: `ta_${data.ruleId}`,
        createdAt: new Date(),
      })),
    },
  };
  const gateway = {
    emitRuleTriggered: jest.fn(),
    emitStudentFlagged: jest.fn(),
  };
  const notifications = {
    sendParentNotification: jest.fn(),
    sendPraiseEmail: jest.fn(),
  };
  const service = new RuleEngineService(
    prisma as never,
    gateway as never,
    notifications as never,
  );
  return { service, prisma, gateway, notifications, parent };
}

describe('RuleEngineService.evaluateRules', () => {
  beforeAll(() => {
    for (const level of ['log', 'warn', 'debug', 'error'] as const) {
      jest.spyOn(Logger.prototype, level).mockImplementation(() => undefined);
    }
  });

  const evaluate = (s: RuleEngineService) =>
    s.evaluateRules(SCHOOL, 'student_1', 'cat_1', 'incident_1');

  it('counts only live incidents inside the current semester', async () => {
    const { service, prisma } = setup({ count: 1, rules: [] });
    await evaluate(service);

    expect(prisma.incident.count).toHaveBeenCalledWith({
      where: expect.objectContaining({
        schoolId: SCHOOL,
        studentId: 'student_1',
        categoryId: 'cat_1',
        deletedAt: null,
        createdAt: { gte: semester.startDate, lte: semester.endDate },
      }),
    });
  });

  it('asks for rules reached by the count that have not fired this semester', async () => {
    const { service, prisma } = setup({ count: 4, rules: [] });
    await evaluate(service);

    const { where } = prisma.disciplineRule.findMany.mock.calls[0][0];
    expect(where.threshold).toEqual({ lte: 4 });
    expect(where.isActive).toBe(true);
    expect(where.triggeredActions).toEqual({
      none: {
        studentId: 'student_1',
        deletedAt: null,
        createdAt: { gte: semester.startDate, lte: semester.endDate },
      },
    });
  });

  it('skips evaluation when no semester is active', async () => {
    const { service, prisma } = setup({ count: 3, rules: [] });
    prisma.semesterConfig.findFirst.mockResolvedValue(null);
    await evaluate(service);
    expect(prisma.incident.count).not.toHaveBeenCalled();
  });

  it('creates a triggered action and runs each matching rule', async () => {
    const { service, prisma, gateway, notifications, parent } = setup({
      count: 5,
      rules: [
        rule('r_warn', 3, ActionType.LOG_WARNING),
        rule('r_notify', 5, ActionType.NOTIFY_PARENT),
      ],
    });
    await evaluate(service);

    expect(prisma.triggeredAction.create).toHaveBeenCalledTimes(2);
    expect(prisma.triggeredAction.create.mock.calls[1][0].data).toMatchObject({
      ruleId: 'r_notify',
      count: 5,
      studentId: 'student_1',
      incidentId: 'incident_1',
      schoolId: SCHOOL,
    });
    expect(gateway.emitRuleTriggered).toHaveBeenCalledTimes(2);
    expect(notifications.sendParentNotification).toHaveBeenCalledWith(
      SCHOOL,
      parent,
      expect.objectContaining({ id: 'student_1' }),
      expect.objectContaining({ id: 'r_notify' }),
    );
  });

  it('flags the student for the guide on meetings and detentions', async () => {
    const { service, gateway } = setup({
      count: 2,
      rules: [rule('r_meet', 2, ActionType.REQUIRE_ADMIN_MEETING)],
    });
    await evaluate(service);
    expect(gateway.emitStudentFlagged).toHaveBeenCalledWith(
      SCHOOL,
      expect.objectContaining({ triggeredActionId: 'ta_r_meet', count: 2 }),
    );
  });

  it('does nothing when no rule matches', async () => {
    const { service, prisma } = setup({ count: 1, rules: [] });
    await evaluate(service);
    expect(prisma.triggeredAction.create).not.toHaveBeenCalled();
  });
});
