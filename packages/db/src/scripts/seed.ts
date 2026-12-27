/**
 * Development seed. Creates a platform super admin and two demo tenants (to make tenant isolation
 * visible). All e-mail addresses use the reserved .test domain. Passwords come from
 * SEED_DEFAULT_PASSWORD — nothing is hard-coded. Refuses to run in production. Idempotent.
 */
import { checkPasswordPolicy } from '@qbuzz/auth';
import { and, eq } from 'drizzle-orm';
import { createDatabase, createPool, withContext } from '../client.js';
import { requireEnv } from '../env.js';
import { memberships, platformStaff, tenants, users } from '../schema/index.js';
import {
  insertLocation,
  insertMembership,
  insertPlatformStaff,
  insertTenant,
  insertUser,
} from '../testing/factories.js';

if (process.env.NODE_ENV === 'production') {
  console.error('The development seed must not run in production.');
  process.exit(1);
}

const password = requireEnv('SEED_DEFAULT_PASSWORD');
const problems = checkPasswordPolicy(password);
if (problems.length > 0) {
  console.error(`SEED_DEFAULT_PASSWORD is too weak: ${problems.join(', ')}`);
  process.exit(1);
}

const pool = createPool(requireEnv('DATABASE_URL'), { applicationName: 'qbuzz-seed' });
const db = createDatabase(pool);

async function ensureUser(email: string, displayName: string): Promise<string> {
  const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, email));
  if (existing[0] !== undefined) return existing[0].id;
  return (await insertUser(db, { email, displayName, password })).id;
}

async function tenantExists(slug: string): Promise<boolean> {
  const rows = await db.select({ id: tenants.id }).from(tenants).where(eq(tenants.slug, slug));
  return rows.length > 0;
}

try {
  const adminEmail = process.env.SEED_ADMIN_EMAIL ?? 'admin@demo.qbuzz.test';
  const adminId = await ensureUser(adminEmail, 'Platform Admin');
  const staffRows = await db
    .select({ userId: platformStaff.userId })
    .from(platformStaff)
    .where(eq(platformStaff.userId, adminId));
  if (staffRows.length === 0) await insertPlatformStaff(db, adminId, 'super_admin');

  if (!(await tenantExists('demo-cafe'))) {
    const cafe = await insertTenant(db, {
      slug: 'demo-cafe',
      name: 'Demo Cafe',
      createdByUserId: adminId,
    });
    await insertLocation(db, cafe.id, { code: 'CAFE-RSP', name: 'R.S. Puram', city: 'Coimbatore' });
    const pollachi = await insertLocation(db, cafe.id, {
      code: 'CAFE-PLC',
      name: 'Pollachi',
      city: 'Pollachi',
    });
    const owner = await ensureUser('owner@demo-cafe.qbuzz.test', 'Arun Kumar');
    const marketer = await ensureUser('marketer@demo-cafe.qbuzz.test', 'Meena Iyer');
    const cashier = await ensureUser('cashier@demo-cafe.qbuzz.test', 'Priya Raman');
    await insertMembership(db, cafe.id, { userId: owner, role: 'owner', allLocations: true });
    await insertMembership(db, cafe.id, { userId: marketer, role: 'marketer', allLocations: true });
    await insertMembership(db, cafe.id, {
      userId: cashier,
      role: 'cashier',
      locationIds: [pollachi.id],
    });
  }

  // Finance for Demo Cafe (Sprint 2): reads the rewards report, downloads it for the accounts and
  // approves undo requests from the dashboard. Added on its own so older seeded databases get it too.
  const cafe = (
    await db.select({ id: tenants.id }).from(tenants).where(eq(tenants.slug, 'demo-cafe'))
  )[0];
  if (cafe !== undefined) {
    const finance = await ensureUser('finance@demo-cafe.qbuzz.test', 'Kavitha Selvam');
    const member = await withContext(db, { tenantId: cafe.id, userId: null }, (tx) =>
      tx
        .select({ id: memberships.id })
        .from(memberships)
        .where(and(eq(memberships.tenantId, cafe.id), eq(memberships.userId, finance))),
    );
    if (member.length === 0) {
      await insertMembership(db, cafe.id, { userId: finance, role: 'finance', allLocations: true });
    }
  }

  if (!(await tenantExists('demo-retail'))) {
    const retail = await insertTenant(db, {
      slug: 'demo-retail',
      name: 'Demo Retail',
      createdByUserId: adminId,
    });
    await insertLocation(db, retail.id, { code: 'RTL-01', name: 'T. Nagar', city: 'Chennai' });
    const owner = await ensureUser('owner@demo-retail.qbuzz.test', 'Retail Owner');
    await insertMembership(db, retail.id, { userId: owner, role: 'owner', allLocations: true });
  }

  console.log('Seed complete. Sign in with the seeded e-mails and SEED_DEFAULT_PASSWORD.');
} finally {
  await pool.end();
}
