import { MigrationInterface, QueryRunner } from 'typeorm';

/** A secret, time-limited, single-use link that lets an approved restaurant set its own password. Only a hash is stored. */
export class AccountInvitations1700000000012 implements MigrationInterface {
  name = 'AccountInvitations1700000000012';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`CREATE TABLE "account_invitations" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      "restaurantId" uuid NOT NULL REFERENCES "restaurants"("id") ON DELETE CASCADE,
      "email" varchar(254) NOT NULL,
      "tokenHash" varchar(64) NOT NULL,
      "expiresAt" timestamptz NOT NULL,
      "usedAt" timestamptz,
      "createdAt" timestamptz NOT NULL DEFAULT now()
    )`);
    await q.query(`CREATE UNIQUE INDEX "uq_invitation_token" ON "account_invitations" ("tokenHash")`);
    await q.query(`CREATE INDEX "idx_invitation_restaurant" ON "account_invitations" ("restaurantId", "createdAt" DESC)`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE "account_invitations"`);
  }
}