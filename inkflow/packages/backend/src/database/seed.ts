import { Pool } from 'pg';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';

dotenv.config();

async function seed() {
  const pool = new Pool({
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '5432'),
    database: process.env.DB_NAME || 'inkflow',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'postgres',
  });

  try {
    console.log('Seeding database...');

    const passwordHash = await bcrypt.hash('password123', 12);
    const userId = uuidv4();
    const teamId = uuidv4();
    const docId = uuidv4();

    await pool.query(
      `INSERT INTO users (id, email, password_hash, display_name)
       VALUES ($1, 'admin@inkflow.dev', $2, 'Admin User')`,
      [userId, passwordHash]
    );

    await pool.query(
      `INSERT INTO teams (id, name, owner_id)
       VALUES ($1, 'My Team', $2)`,
      [teamId, userId]
    );

    await pool.query(
      `INSERT INTO team_memberships (user_id, team_id, role)
       VALUES ($1, $2, 'admin')`,
      [userId, teamId]
    );

    await pool.query(
      `INSERT INTO documents (id, title, team_id, created_by)
       VALUES ($1, 'Welcome Document', $2, $3)`,
      [docId, teamId, userId]
    );

    console.log('Seeding completed successfully!');
  } catch (error) {
    console.error('Seeding failed:', error);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

seed();
