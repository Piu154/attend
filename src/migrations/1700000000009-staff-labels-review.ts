import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * - "Staff 1 / Staff 2": the label a phone picks when it accepts or serves a request
 *   (the branch login is shared, so this is a label, not a person's account)
 * - a Google review link per venue, shown to the customer after a bill is served
 */
export class StaffLabelsReview1700000000009 implements MigrationInterface {
  name = 'StaffLabelsReview1700000000009';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "assist_requests" ADD COLUMN "acceptedByLabel" varchar(40), ADD COLUMN "servedByLabel" varchar(40)`);
    await q.query(`ALTER TABLE "restaurants" ADD COLUMN "googleReviewUrl" varchar(500)`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "restaurants" DROP COLUMN "googleReviewUrl"`);
    await q.query(`ALTER TABLE "assist_requests" DROP COLUMN "servedByLabel", DROP COLUMN "acceptedByLabel"`);
  }
}