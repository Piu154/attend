
import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddOwnerName1700000000011
  implements MigrationInterface
{
  name = 'AddOwnerName1700000000011';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE restaurants
      ADD COLUMN owner_name varchar(120)
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE restaurants
      DROP COLUMN owner_name
    `);
  }
}
