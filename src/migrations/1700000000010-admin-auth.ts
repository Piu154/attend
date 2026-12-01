
import { MigrationInterface, QueryRunner } from 'typeorm';

export class AdminAuth1700000000010 implements MigrationInterface {
  name = 'AdminAuth1700000000010';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TYPE admin_users_role_enum
      AS ENUM ('SUPER_ADMIN', 'VENUE_MANAGER')
    `);

    await queryRunner.query(`
      CREATE TABLE admin_users (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        email varchar(255) NOT NULL UNIQUE,
        password_hash varchar NOT NULL,
        full_name varchar(150) NOT NULL,
        role admin_users_role_enum NOT NULL DEFAULT 'VENUE_MANAGER',
        is_active boolean NOT NULL DEFAULT true,
        password_changed_at timestamptz,
        last_login_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `);

    await queryRunner.query(`
      CREATE TABLE admin_sessions (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        admin_id uuid NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
        token_hash varchar(64) NOT NULL UNIQUE,
        expires_at timestamptz NOT NULL,
        last_seen_at timestamptz NOT NULL DEFAULT now(),
        revoked_at timestamptz,
        ip_address varchar,
        user_agent text,
        created_at timestamptz NOT NULL DEFAULT now()
      )
    `);

    await queryRunner.query(`
      CREATE INDEX idx_admin_sessions_admin_id
      ON admin_sessions(admin_id)
    `);

    await queryRunner.query(`
      CREATE TABLE admin_password_resets (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        admin_id uuid NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
        token_hash varchar(64) NOT NULL UNIQUE,
        expires_at timestamptz NOT NULL,
        used_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now()
      )
    `);

    await queryRunner.query(`
      CREATE TABLE admin_activity_logs (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        admin_id uuid REFERENCES admin_users(id) ON DELETE SET NULL,
        action varchar(100) NOT NULL,
        ip_address varchar,
        user_agent text,
        metadata jsonb,
        created_at timestamptz NOT NULL DEFAULT now()
      )
    `);

  await queryRunner.query(`
  CREATE INDEX idx_admin_activity_admin_created
  ON admin_activity_logs(admin_id, created_at)
`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE admin_activity_logs');
    await queryRunner.query('DROP TABLE admin_password_resets');
    await queryRunner.query('DROP TABLE admin_sessions');
    await queryRunner.query('DROP TABLE admin_users');
    await queryRunner.query('DROP TYPE admin_users_role_enum');
  }
}
