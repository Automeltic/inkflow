import { query, queryOne } from '../database/db.js';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { generateId } from '@inkflow/shared';
import { User, AuthPayload } from '@inkflow/shared';

const JWT_SECRET = process.env.JWT_SECRET || 'inkflow-secret-key-change-in-production';
const JWT_EXPIRES_IN = '7d';

export async function createUser(
  email: string,
  password: string,
  displayName: string
): Promise<User> {
  const passwordHash = await bcrypt.hash(password, 12);
  const id = generateId();

  const result = await queryOne<User>(
    `INSERT INTO users (id, email, password_hash, display_name)
     VALUES ($1, $2, $3, $4)
     RETURNING id, email, display_name, avatar_url as "avatarUrl", created_at as "createdAt"`,
    [id, email, passwordHash, displayName]
  );

  return result!;
}

export async function findUserByEmail(email: string): Promise<(User & { passwordHash: string }) | null> {
  return queryOne(
    `SELECT id, email, password_hash as "passwordHash", display_name as "displayName",
            avatar_url as "avatarUrl", created_at as "createdAt"
     FROM users WHERE email = $1`,
    [email]
  );
}

export async function findUserById(id: string): Promise<User | null> {
  return queryOne<User>(
    `SELECT id, email, display_name as "displayName", avatar_url as "avatarUrl",
            created_at as "createdAt"
     FROM users WHERE id = $1`,
    [id]
  );
}

export async function validatePassword(user: User & { passwordHash: string }, password: string): Promise<boolean> {
  return bcrypt.compare(password, user.passwordHash);
}

export function generateToken(user: User): string {
  return jwt.sign(
    { userId: user.id, email: user.email },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES_IN }
  );
}

export function verifyToken(token: string): { userId: string; email: string } {
  return jwt.verify(token, JWT_SECRET) as { userId: string; email: string };
}

export async function login(email: string, password: string): Promise<AuthPayload | null> {
  const user = await findUserByEmail(email);
  if (!user) return null;

  const isValid = await validatePassword(user, password);
  if (!isValid) return null;

  const token = generateToken(user);
  return { token, user };
}

export async function register(
  email: string,
  password: string,
  displayName: string
): Promise<AuthPayload> {
  const existing = await findUserByEmail(email);
  if (existing) {
    throw new Error('User already exists');
  }

  const user = await createUser(email, password, displayName);
  const token = generateToken(user);
  return { token, user };
}

export async function updateUserProfile(
  userId: string,
  displayName?: string,
  avatarUrl?: string
): Promise<User | null> {
  const updates: string[] = [];
  const values: unknown[] = [];
  let paramIndex = 1;

  if (displayName !== undefined) {
    updates.push(`display_name = $${paramIndex++}`);
    values.push(displayName);
  }
  if (avatarUrl !== undefined) {
    updates.push(`avatar_url = $${paramIndex++}`);
    values.push(avatarUrl);
  }

  if (updates.length === 0) return findUserById(userId);

  values.push(userId);
  return queryOne<User>(
    `UPDATE users SET ${updates.join(', ')}
     WHERE id = $${paramIndex}
     RETURNING id, email, display_name as "displayName", avatar_url as "avatarUrl", created_at as "createdAt"`,
    values
  );
}

export async function getUsersByIds(ids: string[]): Promise<User[]> {
  if (ids.length === 0) return [];
  return query<User>(
    `SELECT id, email, display_name as "displayName", avatar_url as "avatarUrl", created_at as "createdAt"
     FROM users WHERE id = ANY($1)`,
    [ids]
  );
}
