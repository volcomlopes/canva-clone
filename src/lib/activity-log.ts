import { db } from "@/db/drizzle";
import { activityLog } from "@/db/schema";
import { getEffectiveBrand } from "@/lib/effective-brand";
import { auth } from "@/auth";

interface LogActivityInput {
  action: string;                 // "template.created", "art.downloaded", etc.
  entityType?: string;            // "template" | "project" | "asset" ...
  entityId?: string;
  metadata?: Record<string, unknown>;
  // Opcional: forcar um brandId especifico (ex: quando a acao sabe a marca
  // melhor que o contexto). Se omitido, usa getEffectiveBrand().
  brandId?: string | null;
  // Opcional: forcar o userId (ex: rotas Hono, que ja tem o usuario do token).
  // Se omitido, usa auth().
  userId?: string | null;
}

/**
 * Registra um evento no log de atividades.
 * NUNCA lanca erro: se falhar, apenas ignora (um log quebrado jamais
 * pode derrubar a acao real do usuario).
 *
 * Em rotas Hono, passe brandId e userId explicitamente: assim nao ha
 * dependencia do contexto de next/headers (auth/cookies).
 */
export async function logActivity(input: LogActivityInput): Promise<void> {
  try {
    let userId = input.userId ?? null;
    if (input.userId === undefined) {
      const session = await auth();
      userId = session?.user?.id ?? null;
    }

    let brandId = input.brandId ?? null;
    if (input.brandId === undefined) {
      const eff = await getEffectiveBrand();
      brandId = eff.brandId;
    }

    // Sem marca nao ha o que registrar (log e sempre por marca)
    if (!brandId) return;

    await db.insert(activityLog).values({
      brandId,
      userId,
      action: input.action,
      entityType: input.entityType ?? null,
      entityId: input.entityId ?? null,
      metadata: input.metadata ? JSON.stringify(input.metadata) : null,
    });
  } catch {
    // silencioso de proposito
  }
}
