import { query, queryOne, execute, transaction } from '../database/db.js';
import { generateId } from '@inkflow/shared';
import { Paragraph, ParagraphVersion } from '@inkflow/shared';

export async function getParagraphsByDocumentId(documentId: string): Promise<Paragraph[]> {
  return query<Paragraph>(
    `SELECT id, document_id as "documentId", order_index as "orderIndex",
            content, current_version_id as "versionId",
            created_at as "createdAt", updated_at as "updatedAt"
     FROM paragraphs
     WHERE document_id = $1
     ORDER BY order_index`,
    [documentId]
  );
}

export async function getParagraphById(id: string): Promise<Paragraph | null> {
  return queryOne<Paragraph>(
    `SELECT id, document_id as "documentId", order_index as "orderIndex",
            content, current_version_id as "versionId",
            created_at as "createdAt", updated_at as "updatedAt"
     FROM paragraphs WHERE id = $1`,
    [id]
  );
}

export async function createParagraph(
  documentId: string,
  orderIndex: number,
  content: string,
  authorId: string
): Promise<Paragraph> {
  return transaction(async (client) => {
    const paragraphId = generateId();
    const versionId = generateId();

    await client.query(
      `INSERT INTO versions (id, paragraph_id, content, author_id)
       VALUES ($1, $2, $3, $4)`,
      [versionId, paragraphId, content, authorId]
    );

    const result = await client.query(
      `INSERT INTO paragraphs (id, document_id, order_index, content, current_version_id)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, document_id as "documentId", order_index as "orderIndex",
                 content, current_version_id as "versionId",
                 created_at as "createdAt", updated_at as "updatedAt"`,
      [paragraphId, documentId, orderIndex, content, versionId]
    );

    return result.rows[0] as Paragraph;
  });
}

export async function updateParagraphContent(
  paragraphId: string,
  content: string,
  authorId: string,
  documentId: string
): Promise<Paragraph | null> {
  return transaction(async (client) => {
    const versionId = generateId();

    await client.query(
      `INSERT INTO versions (id, paragraph_id, content, author_id)
       VALUES ($1, $2, $3, $4)`,
      [versionId, paragraphId, content, authorId]
    );

    const result = await client.query(
      `UPDATE paragraphs
       SET content = $2, current_version_id = $3, updated_at = NOW()
       WHERE id = $1
       RETURNING id, document_id as "documentId", order_index as "orderIndex",
                 content, current_version_id as "versionId",
                 created_at as "createdAt", updated_at as "updatedAt"`,
      [paragraphId, content, versionId]
    );

    await client.query(
      `UPDATE documents SET updated_at = NOW() WHERE id = $1`,
      [documentId]
    );

    return result.rows[0] as Paragraph | null;
  });
}

export async function deleteParagraph(paragraphId: string): Promise<void> {
  await execute(`DELETE FROM paragraphs WHERE id = $1`, [paragraphId]);
}

export async function reorderParagraphs(
  documentId: string,
  paragraphIds: string[]
): Promise<void> {
  await transaction(async (client) => {
    for (let i = 0; i < paragraphIds.length; i++) {
      await client.query(
        `UPDATE paragraphs SET order_index = $3 WHERE id = $1 AND document_id = $2`,
        [paragraphIds[i], documentId, i]
      );
    }
  });
}

export async function getParagraphVersions(paragraphId: string): Promise<ParagraphVersion[]> {
  return query<ParagraphVersion>(
    `SELECT id, paragraph_id as "paragraphId", content, author_id as "authorId",
            parent_version_id as "parentVersionId", created_at as "createdAt"
     FROM versions
     WHERE paragraph_id = $1
     ORDER BY created_at DESC`,
    [paragraphId]
  );
}

export async function getParagraphVersionById(versionId: string): Promise<ParagraphVersion | null> {
  return queryOne<ParagraphVersion>(
    `SELECT id, paragraph_id as "paragraphId", content, author_id as "authorId",
            parent_version_id as "parentVersionId", created_at as "createdAt"
     FROM versions WHERE id = $1`,
    [versionId]
  );
}

export async function revertParagraphToVersion(
  paragraphId: string,
  versionId: string,
  authorId: string,
  documentId: string
): Promise<Paragraph | null> {
  const version = await getParagraphVersionById(versionId);
  if (!version) return null;

  return updateParagraphContent(paragraphId, version.content, authorId, documentId);
}
