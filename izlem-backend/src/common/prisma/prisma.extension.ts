import { Prisma, PrismaClient } from '@prisma/client';

/**
 * Models that carry a `schoolId` column and therefore belong to one tenant.
 * Add new tenant-owned models here.
 */
export const TENANT_MODELS: ReadonlySet<string> = new Set<Prisma.ModelName>([
  'User',
  'Student',
  'Incident',
  'InfractionCategory',
  'DisciplineRule',
  'SemesterConfig',
  'TriggeredAction',
  'Notification',
  'ChatConversation',
]);

/** Operations whose `where` clause gets the tenant filter. */
const WHERE_OPERATIONS: ReadonlySet<string> = new Set([
  'findUnique',
  'findUniqueOrThrow',
  'findFirst',
  'findFirstOrThrow',
  'findMany',
  'count',
  'aggregate',
  'groupBy',
  'update',
  'updateMany',
  'upsert',
  'delete',
  'deleteMany',
]);

type Args = Record<string, unknown>;

function withSchool(data: unknown, schoolId: string): unknown {
  if (Array.isArray(data)) return data.map((d) => withSchool(d, schoolId));
  if (data && typeof data === 'object') return { ...data, schoolId };
  return data;
}

/** On updates, only pin schoolId if the caller tried to change it. */
function pinSchoolIfPresent(data: unknown, schoolId: string): unknown {
  if (data && typeof data === 'object' && 'schoolId' in data) {
    return { ...data, schoolId };
  }
  return data;
}

/**
 * Returns a copy of `args` scoped to one school:
 * - reads, counts, updates and deletes get `schoolId` added to `where`
 *   (Prisma accepts extra non-unique fields in findUnique/update/delete),
 *   so a record from another school is simply "not found"
 * - creates get `schoolId` set on the data
 * - updates can never move a record to another school
 */
export function scopeArgsToTenant(
  operation: string,
  args: unknown,
  schoolId: string,
): Args {
  const scoped: Args = { ...((args as Args) ?? {}) };

  if (WHERE_OPERATIONS.has(operation)) {
    scoped.where = { ...((scoped.where as Args) ?? {}), schoolId };
  }

  switch (operation) {
    case 'create':
    case 'createMany':
    case 'createManyAndReturn':
      scoped.data = withSchool(scoped.data, schoolId);
      break;
    case 'update':
    case 'updateMany':
    case 'updateManyAndReturn':
      scoped.data = pinSchoolIfPresent(scoped.data, schoolId);
      break;
    case 'upsert':
      scoped.create = withSchool(scoped.create, schoolId);
      scoped.update = pinSchoolIfPresent(scoped.update, schoolId);
      break;
  }

  return scoped;
}

/**
 * Creates a tenant-scoped Prisma client using Prisma's $extends API.
 *
 * Every query on a tenant-owned model (see TENANT_MODELS) is scoped to
 * `schoolId`, so no query or mutation made through this client can read or
 * change another school's data. Nested `include`/`select` relations are not
 * filtered; they follow from a parent record that is already scoped.
 *
 * @param prisma - The base Prisma client
 * @param schoolId - The school ID to scope all queries to
 */
export function createTenantClient(prisma: PrismaClient, schoolId: string) {
  if (!schoolId) {
    throw new Error('createTenantClient requires a schoolId');
  }

  return prisma.$extends({
    name: 'tenant-isolation',
    query: {
      $allModels: {
        $allOperations({ model, operation, args, query }) {
          if (!TENANT_MODELS.has(model)) {
            return query(args);
          }
          return query(
            scopeArgsToTenant(operation, args, schoolId) as typeof args,
          );
        },
      },
    },
  });
}

/**
 * Type for the tenant-scoped Prisma client.
 * Use this when type annotations are needed.
 */
export type TenantPrismaClient = ReturnType<typeof createTenantClient>;
