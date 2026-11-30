import { and, eq, or, sql, exists, notExists, type SQL } from "drizzle-orm";

import { db } from "@/db/drizzle";
import { dealerships, projects, templateAudience } from "@/db/schema";

interface AudienceUser {
  role: string | null;
  brandId: string | null;
  dealershipId: string | null;
}

/**
 * Condicao SQL de publico para templates OFICIAIS, a ser aplicada na query
 * de "project" (correlacionada por projects.id).
 *
 * - brand_admin / super_admin: retorna undefined (sem filtro, veem tudo).
 * - vendedor (user / dealership_admin): o template aparece se
 *     NAO tem nenhuma regra de publico (sem restricao = todos veem)
 *     OU tem regra "unit" = unidade do vendedor
 *     OU tem regra "region" = estado da unidade do vendedor.
 * - vendedor sem unidade (ou com unidade inativa/de outra marca): so os
 *   templates sem restricao.
 *
 * Regras "group" ficam reservadas: nao dao encaixe nesta fase.
 */
export async function getSellerAudienceFilter(
  user: AudienceUser | undefined
): Promise<SQL | undefined> {
  if (!user) return undefined;
  if (user.role === "brand_admin" || user.role === "super_admin") {
    return undefined;
  }

  let unitId: string | null = null;
  let state: string | null = null;

  if (user.dealershipId && user.brandId) {
    const [unit] = await db
      .select({
        id: dealerships.id,
        state: dealerships.state,
        active: dealerships.active,
      })
      .from(dealerships)
      .where(
        and(
          eq(dealerships.id, user.dealershipId),
          eq(dealerships.brandId, user.brandId)
        )
      )
      .limit(1);

    // Unidade inativa = tratada como sem unidade (regras dela ficam sem efeito)
    if (unit && unit.active) {
      unitId = unit.id;
      // Estado normalizado: maiusculas, sem espacos nas pontas
      state = (unit.state || "").trim().toUpperCase() || null;
    }
  }

  const noRules = notExists(
    db
      .select({ one: sql`1` })
      .from(templateAudience)
      .where(eq(templateAudience.templateId, projects.id))
  );

  const matches: SQL[] = [];
  if (unitId) {
    matches.push(
      and(
        eq(templateAudience.targetType, "unit"),
        eq(templateAudience.targetValue, unitId)
      )!
    );
  }
  if (state) {
    matches.push(
      and(
        eq(templateAudience.targetType, "region"),
        sql`upper(trim(${templateAudience.targetValue})) = ${state}`
      )!
    );
  }

  if (matches.length === 0) {
    return noRules;
  }

  const hasMatch = exists(
    db
      .select({ one: sql`1` })
      .from(templateAudience)
      .where(
        and(
          eq(templateAudience.templateId, projects.id),
          or(...matches)
        )
      )
  );

  return or(noRules, hasMatch);
}
