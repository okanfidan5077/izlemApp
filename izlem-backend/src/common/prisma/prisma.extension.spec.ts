import { scopeArgsToTenant, TENANT_MODELS } from './prisma.extension';

const SCHOOL = 'school_1';

describe('scopeArgsToTenant', () => {
  it.each([
    'findUnique',
    'findFirst',
    'findMany',
    'count',
    'update',
    'updateMany',
    'delete',
    'deleteMany',
  ])('adds schoolId to the where clause of %s', (operation) => {
    const scoped = scopeArgsToTenant(operation, { where: { id: 'x' } }, SCHOOL);
    expect(scoped.where).toEqual({ id: 'x', schoolId: SCHOOL });
  });

  it('overrides a schoolId the caller put in the where clause', () => {
    const scoped = scopeArgsToTenant(
      'findMany',
      { where: { schoolId: 'other_school' } },
      SCHOOL,
    );
    expect(scoped.where).toEqual({ schoolId: SCHOOL });
  });

  it('adds a where clause when none was given', () => {
    expect(scopeArgsToTenant('findMany', undefined, SCHOOL).where).toEqual({
      schoolId: SCHOOL,
    });
  });

  it('sets schoolId on created records', () => {
    const scoped = scopeArgsToTenant(
      'create',
      { data: { name: 'Late', schoolId: 'other_school' } },
      SCHOOL,
    );
    expect(scoped.data).toEqual({ name: 'Late', schoolId: SCHOOL });
  });

  it('sets schoolId on every row of createMany', () => {
    const scoped = scopeArgsToTenant(
      'createMany',
      { data: [{ name: 'a' }, { name: 'b' }] },
      SCHOOL,
    );
    expect(scoped.data).toEqual([
      { name: 'a', schoolId: SCHOOL },
      { name: 'b', schoolId: SCHOOL },
    ]);
  });

  it('stops an update from moving a record to another school', () => {
    const scoped = scopeArgsToTenant(
      'update',
      { where: { id: 'x' }, data: { name: 'n', schoolId: 'other_school' } },
      SCHOOL,
    );
    expect(scoped.data).toEqual({ name: 'n', schoolId: SCHOOL });
  });

  it('leaves update data alone when it does not touch schoolId', () => {
    const scoped = scopeArgsToTenant(
      'update',
      { where: { id: 'x' }, data: { name: 'n' } },
      SCHOOL,
    );
    expect(scoped.data).toEqual({ name: 'n' });
  });

  it('scopes both branches of an upsert', () => {
    const scoped = scopeArgsToTenant(
      'upsert',
      { where: { id: 'x' }, create: { name: 'n' }, update: { name: 'm' } },
      SCHOOL,
    );
    expect(scoped.where).toEqual({ id: 'x', schoolId: SCHOOL });
    expect(scoped.create).toEqual({ name: 'n', schoolId: SCHOOL });
    expect(scoped.update).toEqual({ name: 'm' });
  });

  it('does not mutate the caller args', () => {
    const args = { where: { id: 'x' } };
    scopeArgsToTenant('findFirst', args, SCHOOL);
    expect(args).toEqual({ where: { id: 'x' } });
  });

  it('covers every model that has a schoolId column', () => {
    expect([...TENANT_MODELS].sort()).toEqual(
      [
        'ChatConversation',
        'DisciplineRule',
        'Incident',
        'InfractionCategory',
        'Notification',
        'SemesterConfig',
        'Student',
        'TriggeredAction',
        'User',
      ].sort(),
    );
  });
});
