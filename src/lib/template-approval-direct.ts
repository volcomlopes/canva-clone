import { and, eq, sql } from "drizzle-orm";

import { db } from "@/db/drizzle";
import { templateApprovals } from "@/db/schema";
import { generateApprovalToken } from "@/lib/template-approval";

// Uso so no SERVIDOR. Nucleo da aprovacao DIRETA pelo admin (sem link).
// Separado de decideApprovalByToken de proposito: o caminho do token
// (pagina publica) fica intocado.

export type DirectApprovalExpected = "pending" | "rejected";

/**
 * Aprova o template direto. Uma transacao (db.batch) com 2 comandos:
 *
 *  1. Trava (FOR UPDATE) os links abertos do template ANTES de tocar no
 *     template -- mesma ordem de travas do caminho do token (que trava o
 *     link e depois o template). Sem isso, aprovar direto ao mesmo tempo
 *     que o aprovador externo decide dava deadlock.
 *  2. Um comando com CTEs:
 *     upd  -> muda o template SO se o status ainda e o que o admin estava
 *             vendo (expected), oficial, na marca
 *     canc -> cancela links abertos SO se upd mudou o template
 *     ins  -> grava o historico (method "direct") SO se upd mudou
 *
 * Se o aprovador externo decidiu antes, o status mudou -> upd acha 0 linhas
 * e nada e gravado (o admin nao aprova "por cima" de algo que nao viu).
 * Retorna true se aplicou. Quem chama garante a permissao e registra o log.
 */
export async function applyDirectApproval(input: {
  templateId: string;
  brandId: string;
  expected: DirectApprovalExpected;
  adminId: string | null;
  adminName: string;
  now?: Date;
}): Promise<boolean> {
  const now = (input.now ?? new Date()).toISOString();
  // Token so para cumprir NOT NULL/UNIQUE; a linha ja nasce decidida e
  // usada, entao a pagina publica nunca a aceita
  const token = generateApprovalToken();

  const [, result] = await db.batch([
    db
      .select({ id: templateApprovals.id })
      .from(templateApprovals)
      .where(
        and(
          eq(templateApprovals.templateId, input.templateId),
          eq(templateApprovals.brandId, input.brandId),
          eq(templateApprovals.status, "pending")
        )
      )
      .for("update"),
    db.execute(sql`
      WITH upd AS (
        UPDATE "project"
        SET "approvalStatus" = 'approved'
        WHERE "id" = ${input.templateId}
          AND "brandId" = ${input.brandId}
          AND "isTemplate" = true
          AND "templateVisibility" = 'official'
          AND "approvalStatus" = ${input.expected}
        RETURNING "id", "brandId"
      ),
      canc AS (
        UPDATE "templateApprovals"
        SET "status" = 'canceled', "usedAt" = ${now}
        WHERE "templateId" IN (SELECT "id" FROM upd)
          AND "brandId" = ${input.brandId}
          AND "status" = 'pending'
        RETURNING "id"
      ),
      ins AS (
        INSERT INTO "templateApprovals"
          ("id", "templateId", "brandId", "token", "status", "method", "approverName",
           "decidedAt", "usedAt", "expiresAt", "createdAt", "createdBy")
        SELECT gen_random_uuid()::text, upd."id", upd."brandId", ${token}, 'approved', 'direct',
               ${input.adminName}, ${now}, ${now}, ${now}, ${now}, ${input.adminId}
        FROM upd
        RETURNING "id"
      )
      SELECT (SELECT count(*) FROM upd)::int AS "updated"
    `),
  ]);

  const row = (result as { rows?: { updated?: number | string }[] }).rows?.[0];
  return Number(row?.updated ?? 0) > 0;
}
