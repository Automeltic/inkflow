import { query, queryOne, execute } from '../database/db.js';
import { generateId } from '@inkflow/shared';
import { Operation, OTOperation } from '@inkflow/shared';

let globalLogicalClock = 0;

export function getNextLogicalClock(): number {
  return ++globalLogicalClock;
}

export async function getNextDocumentVersion(documentId: string): Promise<number> {
  const result = await queryOne<{ maxVersion: number }>(
    `SELECT COALESCE(MAX(version), 0) as "maxVersion" FROM operations WHERE document_id = $1`,
    [documentId]
  );
  return (result?.maxVersion || 0) + 1;
}

export async function createOperation(
  documentId: string,
  paragraphId: string,
  userId: string,
  operation: OTOperation,
  version: number
): Promise<Operation> {
  const logicalClock = getNextLogicalClock();
  const id = generateId();

  const result = await queryOne<Operation>(
    `INSERT INTO operations (id, document_id, paragraph_id, user_id, operation, version, logical_clock)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id, document_id as "documentId", paragraph_id as "paragraphId",
               user_id as "userId", operation, version, logical_clock as "logicalClock",
               created_at as "createdAt"`,
    [id, documentId, paragraphId, userId, JSON.stringify(operation), version, logicalClock]
  );

  return result!;
}

export async function getOperationsSinceVersion(
  documentId: string,
  version: number
): Promise<Operation[]> {
  return query<Operation>(
    `SELECT id, document_id as "documentId", paragraph_id as "paragraphId",
            user_id as "userId", operation, version, logical_clock as "logicalClock",
            created_at as "createdAt"
     FROM operations
     WHERE document_id = $1 AND version > $2
     ORDER BY version ASC`,
    [documentId, version]
  );
}

export async function getRecentOperations(
  documentId: string,
  limit: number = 100
): Promise<Operation[]> {
  return query<Operation>(
    `SELECT id, document_id as "documentId", paragraph_id as "paragraphId",
            user_id as "userId", operation, version, logical_clock as "logicalClock",
            created_at as "createdAt"
     FROM operations
     WHERE document_id = $1
     ORDER BY version DESC
     LIMIT $2`,
    [documentId, limit]
  );
}

export async function getOperationCount(documentId: string): Promise<number> {
  const result = await queryOne<{ count: number }>(
    `SELECT COUNT(*)::int as count FROM operations WHERE document_id = $1`,
    [documentId]
  );
  return result?.count || 0;
}

export interface OTDocument {
  paragraphs: Map<string, string>;
}

export function applyOperation(content: string, operation: OTOperation): string {
  switch (operation.type) {
    case 'insert':
      return (
        content.slice(0, operation.position) +
        (operation.content || '') +
        content.slice(operation.position)
      );
    case 'delete':
      return (
        content.slice(0, operation.position) +
        content.slice(operation.position + (operation.length || 0))
      );
    case 'retain':
      return content;
    default:
      return content;
  }
}

export function transformOperation(
  op1: OTOperation,
  op2: OTOperation
): OTOperation {
  if (op1.paragraphId !== op2.paragraphId) {
    return op1;
  }

  if (op1.type === 'insert' && op2.type === 'insert') {
    if (op1.position <= op2.position) {
      return op1;
    }
    return {
      ...op1,
      position: op1.position + (op2.content?.length || 0),
    };
  }

  if (op1.type === 'insert' && op2.type === 'delete') {
    if (op1.position <= op2.position) {
      return op1;
    }
    if (op1.position >= op2.position + (op2.length || 0)) {
      return {
        ...op1,
        position: op1.position - (op2.length || 0),
      };
    }
    return op1;
  }

  if (op1.type === 'delete' && op2.type === 'insert') {
    if (op1.position >= op2.position) {
      return {
        ...op1,
        position: op1.position + (op2.content?.length || 0),
      };
    }
    if (op1.position + (op1.length || 0) <= op2.position) {
      return op1;
    }
    return {
      ...op1,
      length: op1.length,
    };
  }

  if (op1.type === 'delete' && op2.type === 'delete') {
    if (op1.position >= op2.position + (op2.length || 0)) {
      return {
        ...op1,
        position: op1.position - (op2.length || 0),
      };
    }
    if (op1.position + (op1.length || 0) <= op2.position) {
      return op1;
    }
    if (op1.position >= op2.position) {
      const overlapStart = op1.position - op2.position;
      const overlapEnd = Math.min(
        op1.position + (op1.length || 0),
        op2.position + (op2.length || 0)
      );
      const newLength = (op1.length || 0) - (overlapEnd - overlapStart);
      return {
        ...op1,
        length: Math.max(0, newLength),
      };
    }
    return {
      ...op1,
      length: Math.max(0, (op1.length || 0) - (op2.length || 0)),
    };
  }

  return op1;
}

export function composeOperations(op1: OTOperation, op2: OTOperation): OTOperation | null {
  if (op1.paragraphId !== op2.paragraphId) {
    return null;
  }

  if (op1.type === 'insert' && op2.type === 'insert') {
    if (op1.position + (op1.content?.length || 0) === op2.position) {
      return {
        type: 'insert',
        position: op1.position,
        content: (op1.content || '') + (op2.content || ''),
        paragraphId: op1.paragraphId,
      };
    }
  }

  if (op1.type === 'delete' && op2.type === 'delete') {
    if (
      op1.position === op2.position &&
      op1.length === op2.length
    ) {
      return op1;
    }
  }

  return null;
}
