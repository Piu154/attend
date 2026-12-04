import { MigrationInterface, QueryRunner } from 'typeorm';

export class BranchSharedStaffPassword1700000000013
  implements MigrationInterface
{
  name = 'BranchSharedStaffPassword1700000000013';

  async up(q: QueryRunner): Promise<void> {
    // Allow multiple staff accounts in one branch.
    await q.query(`
      DROP INDEX IF EXISTS "uq_one_staff_per_branch"
    `);

    // Store one shared password hash per branch.
    await q.query(`
      ALTER TABLE "branches"
      ADD COLUMN "staffPasswordHash" varchar NULL
    `);

    // Staff accounts do not need individual passwords.
    // Owner and manager password hashes remain unchanged.
    await q.query(`
      ALTER TABLE "users"
      ALTER COLUMN "passwordHash" DROP NOT NULL
    `);
  }

  async down(q: QueryRunner): Promise<void> {
    const duplicates = await q.query(`
      SELECT "branchId"
      FROM "users"
      WHERE "role" = 'staff'
      GROUP BY "branchId"
      HAVING COUNT(*) > 1
    `);

    if (duplicates.length > 0) {
      throw new Error(
        'Cannot reverse migration: some branches have multiple staff accounts.',
      );
    }

    await q.query(`
      UPDATE "users"
      SET "passwordHash" = 'disabled'
      WHERE "passwordHash" IS NULL
    `);

    await q.query(`
      ALTER TABLE "users"
      ALTER COLUMN "passwordHash" SET NOT NULL
    `);

    await q.query(`
      ALTER TABLE "branches"
      DROP COLUMN "staffPasswordHash"
    `);

    await q.query(`
      CREATE UNIQUE INDEX "uq_one_staff_per_branch"
      ON "users" ("branchId")
      WHERE "role" = 'staff'
    `);
  }
}