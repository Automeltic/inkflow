import { query, queryOne, execute } from '../database/db.js';
import { generateId } from '@inkflow/shared';
import { Team, TeamMembership, User } from '@inkflow/shared';

export async function createTeam(name: string, ownerId: string): Promise<Team> {
  const id = generateId();
  const result = await queryOne<Team>(
    `INSERT INTO teams (id, name, owner_id)
     VALUES ($1, $2, $3)
     RETURNING id, name, owner_id as "ownerId", created_at as "createdAt"`,
    [id, name, ownerId]
  );

  await query(
    `INSERT INTO team_memberships (user_id, team_id, role)
     VALUES ($1, $2, 'admin')`,
    [ownerId, id]
  );

  return result!;
}

export async function findTeamById(id: string): Promise<Team | null> {
  return queryOne<Team>(
    `SELECT id, name, owner_id as "ownerId", created_at as "createdAt"
     FROM teams WHERE id = $1`,
    [id]
  );
}

export async function getTeamsByUserId(userId: string): Promise<Team[]> {
  return query<Team>(
    `SELECT t.id, t.name, t.owner_id as "ownerId", t.created_at as "createdAt"
     FROM teams t
     INNER JOIN team_memberships tm ON t.id = tm.team_id
     WHERE tm.user_id = $1
     ORDER BY t.created_at DESC`,
    [userId]
  );
}

export async function getTeamMembers(teamId: string): Promise<(User & { role: string })[]> {
  return query(
    `SELECT u.id, u.email, u.display_name as "displayName", u.avatar_url as "avatarUrl",
            u.created_at as "createdAt", tm.role
     FROM users u
     INNER JOIN team_memberships tm ON u.id = tm.user_id
     WHERE tm.team_id = $1
     ORDER BY tm.role, u.display_name`,
    [teamId]
  );
}

export async function addTeamMember(
  teamId: string,
  userId: string,
  role: 'admin' | 'editor' | 'viewer'
): Promise<void> {
  await query(
    `INSERT INTO team_memberships (user_id, team_id, role)
     VALUES ($1, $2, $3)
     ON CONFLICT (user_id, team_id) DO UPDATE SET role = $3`,
    [userId, teamId, role]
  );
}

export async function removeTeamMember(teamId: string, userId: string): Promise<void> {
  await execute(
    `DELETE FROM team_memberships WHERE team_id = $1 AND user_id = $2`,
    [teamId, userId]
  );
}

export async function updateMemberRole(
  teamId: string,
  userId: string,
  role: 'admin' | 'editor' | 'viewer'
): Promise<void> {
  await execute(
    `UPDATE team_memberships SET role = $3 WHERE team_id = $1 AND user_id = $2`,
    [teamId, userId, role]
  );
}

export async function getUserRoleInTeam(teamId: string, userId: string): Promise<string | null> {
  const result = await queryOne<{ role: string }>(
    `SELECT role FROM team_memberships WHERE team_id = $1 AND user_id = $2`,
    [teamId, userId]
  );
  return result?.role || null;
}

export async function deleteTeam(teamId: string): Promise<void> {
  await execute(`DELETE FROM teams WHERE id = $1`, [teamId]);
}
