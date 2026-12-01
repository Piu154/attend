
const { Pool } = require('pg');
const argon2 = require('argon2');
const dotenv = require('dotenv');
const readline = require('readline');
const path = require('path');

dotenv.config({
  path: path.resolve(__dirname, '../.env'),
});

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is missing in .env');
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

function ask(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });

    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

function askHidden(question) {
  return new Promise((resolve, reject) => {
    if (!process.stdin.isTTY || !process.stdin.setRawMode) {
      return reject(new Error('Run this script in an interactive terminal.'));
    }

    process.stdout.write(question);

    let password = '';

    const onData = (key) => {
      const char = key.toString();

      if (char === '\r' || char === '\n') {
        process.stdin.setRawMode(false);
        process.stdin.pause();
        process.stdin.removeListener('data', onData);
        process.stdout.write('\n');
        resolve(password);
      } else if (char === '\u0003') {
        process.stdin.setRawMode(false);
        process.stdin.pause();
        process.stdin.removeListener('data', onData);
        reject(new Error('Cancelled by user.'));
      } else if (char === '\u007f' || char === '\b') {
        password = password.slice(0, -1);
        process.stdout.write('\b \b');
      } else if (char >= ' ') {
        password += char;
        process.stdout.write('*');
      }
    };

    process.stdin.setRawMode(true);
    process.stdin.resume();
    process.stdin.on('data', onData);
  });
}

async function bootstrap() {
  const client = await pool.connect();
  let transactionStarted = false;

  try {
    console.log('\n===== ATTEND SUPER ADMIN SETUP =====\n');

    const email = (await ask('Admin email: ')).toLowerCase();
    const fullName = await ask('Full name: ');

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new Error('Invalid email address.');
    }

    if (!fullName || fullName.length > 150) {
      throw new Error('Full name is required (maximum 150 characters).');
    }

    const password = await askHidden('Password (minimum 12 characters): ');
    const confirmPassword = await askHidden('Confirm password: ');

    if (password.length < 12) {
      throw new Error('Password must contain at least 12 characters.');
    }

    if (password !== confirmPassword) {
      throw new Error('Passwords do not match.');
    }

    await client.query('BEGIN');
    transactionStarted = true;

    const tableCheck = await client.query(`
      SELECT to_regclass('public.admin_users') AS table_name
    `);

    if (!tableCheck.rows[0].table_name) {
      throw new Error('admin_users table does not exist. Check migrations.');
    }

    // Prevent concurrent bootstrap operations.
    await client.query(`
      LOCK TABLE admin_users IN EXCLUSIVE MODE
    `);

    const existingSuperAdmin = await client.query(`
      SELECT id, email
      FROM admin_users
      WHERE role = 'SUPER_ADMIN'
      LIMIT 1
    `);

    if (existingSuperAdmin.rowCount > 0) {
      throw new Error(
        'A Super Admin already exists. Bootstrap cancelled.'
      );
    }

    const existingUser = await client.query(
      `SELECT id FROM admin_users WHERE LOWER(email) = $1`,
      [email]
    );

    if (existingUser.rowCount > 0) {
      throw new Error(
        'This email already exists. Bootstrap cancelled.'
      );
    }

    const passwordHash = await argon2.hash(password, {
      type: argon2.argon2id,
    });

    const result = await client.query(
      `INSERT INTO admin_users
        (email, password_hash, full_name, role,
         is_active, password_changed_at)
       VALUES ($1, $2, $3, 'SUPER_ADMIN', true, NOW())
       RETURNING id, email, full_name, role`,
      [email, passwordHash, fullName]
    );

    await client.query('COMMIT');
    transactionStarted = false;

    console.log('\nSuper Admin created successfully!');
    console.table(result.rows);

  } catch (error) {
    if (transactionStarted) {
      await client.query('ROLLBACK');
    }

    console.error('\nBootstrap failed:', error.message);
    process.exitCode = 1;

  } finally {
    client.release();
    await pool.end();
  }
}

bootstrap();
