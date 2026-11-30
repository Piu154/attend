import { MigrationInterface, QueryRunner } from 'typeorm';

/** Adds "order" (Place an Order) to the request types the database accepts. */
export class FiveServices1700000000008 implements MigrationInterface {
  name = 'FiveServices1700000000008';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "assist_requests" DROP CONSTRAINT "assist_requests_type_check"`);
    await q.query(`ALTER TABLE "assist_requests" ADD CONSTRAINT "assist_requests_type_check" CHECK ("type" IN
      ('staff','supplies','bill','other','call_waiter','water','menu','cleaning','assistance',
       'clean_table','spill','baby_chair','extra_dip','order_status','order'))`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "assist_requests" DROP CONSTRAINT "assist_requests_type_check"`);
    await q.query(`ALTER TABLE "assist_requests" ADD CONSTRAINT "assist_requests_type_check" CHECK ("type" IN
      ('staff','supplies','bill','other','call_waiter','water','menu','cleaning','assistance',
       'clean_table','spill','baby_chair','extra_dip','order_status'))`);
  }
}