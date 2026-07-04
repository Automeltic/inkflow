import { query, queryOne, execute, transaction } from '../database/db.js';
import { generateId } from '@inkflow/shared';
import { Document, DocumentPermission, Paragraph } from '@inkflow/shared';

export async function createDocument(
  title: string,
  teamId: string,
  createdBy: string
): Promise<Document> {
  return transaction(async (client) => {
    const docId = generateId();
    const paragraphId = generateId();
    const versionId = generateId();

    const docResult = await client.query(
      `INSERT INTO documents (id, title, team_id, created_by)
       VALUES ($1, $2, $3, $4)
       RETURNING id, title, team_id as "teamId", created_by as "createdBy",
                 created_at as "createdAt", updated_at as "updatedAt"`,
      [docId, title, teamId, createdBy]
    );

    await client.query(
      `INSERT INTO versions (id, paragraph_id, content, author_id)
       VALUES ($1, $2, '', $3)`,
      [versionId, paragraphId, createdBy]
    );

    await client.query(
      `INSERT INTO paragraphs (id, document_id, order_index, content, current_version_id)
       VALUES ($1, $2, 0, '', $3)`,
      [paragraphId, docId, versionId]
    );

    return docResult.rows[0] as Document;
  });
}

export async function findDocumentById(id: string): Promise<Document | null> {
  return queryOne<Document>(
    `SELECT id, title, team_id as "teamId", created_by as "createdBy",
            created_at as "createdAt", updated_at as "updatedAt"
     FROM documents WHERE id = $1`,
    [id]
  );
}

export async function getDocumentsByTeamId(teamId: string): Promise<Document[]> {
  return query<Document>(
    `SELECT id, title, team_id as "teamId", created_by as "createdBy",
            created_at as "createdAt", updated_at as "updatedAt"
     FROM documents
     WHERE team_id = $1
     ORDER BY updated_at DESC`,
    [teamId]
  );
}

export async function getDocumentsByUserId(userId: string): Promise<Document[]> {
  return query<Document>(
    `SELECT DISTINCT d.id, d.title, d.team_id as "teamId", d.created_by as "createdBy",
            d.created_at as "createdAt", d.updated_at as "updatedAt"
     FROM documents d
     LEFT JOIN team_memberships tm ON d.team_id = tm.team_id
     LEFT JOIN document_permissions dp ON d.id = dp.document_id AND dp.user_id = $1
     WHERE d.created_by = $1 OR tm.user_id = $1 OR dp.user_id = $1
     ORDER BY d.updated_at DESC`,
    [userId]
  );
}

export async function updateDocumentTitle(
  id: string,
  title: string
): Promise<Document | null> {
  return queryOne<Document>(
    `UPDATE documents
     SET title = $2, updated_at = NOW()
     WHERE id = $1
     RETURNING id, title, team_id as "teamId", created_by as "createdBy",
               created_at as "createdAt", updated_at as "updatedAt"`,
    [id, title]
  );
}

export async function deleteDocument(id: string): Promise<void> {
  await execute(`DELETE FROM documents WHERE id = $1`, [id]);
}

export async function updateDocumentTimestamp(id: string): Promise<void> {
  await execute(
    `UPDATE documents SET updated_at = NOW() WHERE id = $1`,
    [id]
  );
}

export async function addDocumentPermission(
  documentId: string,
  userId: string,
  role: 'owner' | 'editor' | 'commenter' | 'viewer'
): Promise<void> {
  await query(
    `INSERT INTO document_permissions (document_id, user_id, role)
     VALUES ($1, $2, $3)
     ON CONFLICT (document_id, user_id) DO UPDATE SET role = $3`,
    [documentId, userId, role]
  );
}

export async function removeDocumentPermission(
  documentId: string,
  userId: string
): Promise<void> {
  await execute(
    `DELETE FROM document_permissions WHERE document_id = $1 AND user_id = $2`,
    [documentId, userId]
  );
}

export async function getDocumentPermissions(
  documentId: string
): Promise<DocumentPermission[]> {
  return query<DocumentPermission>(
    `SELECT document_id as "documentId", user_id as "userId", role
     FROM document_permissions
     WHERE document_id = $1`,
    [documentId]
  );
}

export async function getUserDocumentRole(
  documentId: string,
  userId: string
): Promise<string | null> {
  const doc = await findDocumentById(documentId);
  if (!doc) return null;

  if (doc.createdBy === userId) return 'owner';

  const perm = await queryOne<{ role: string }>(
    `SELECT role FROM document_permissions
     WHERE document_id = $1 AND user_id = $2`,
    [documentId, userId]
  );

  return perm?.role || null;
}

export async function canUserEditDocument(
  documentId: string,
  userId: string
): Promise<boolean> {
  const role = await getUserDocumentRole(documentId, userId);
  return role === 'owner' || role === 'editor';
}

export async function canUserViewDocument(
  documentId: string,
  userId: string
): Promise<boolean> {
  const role = await getUserDocumentRole(documentId, userId);
  return role !== null;
}
