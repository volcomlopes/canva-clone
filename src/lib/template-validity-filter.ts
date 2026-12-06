import { and, or, isNull, lte, gte, type SQL } from "drizzle-orm";

import { projects } from "@/db/schema";
import { todayInBrazil } from "@/lib/date-br";

interface ValidityUser {
  role: string | null;
}

/**
 * Condicao SQL de validade (datas) para templates OFICIAIS, a ser aplicada
 * na query de "project".
 *
 * - brand_admin / super_admin: retorna undefined (sem filtro, veem tudo).
 * - vendedor (user / dealership_admin): o template aparece se
 *     (availableFrom IS NULL OR availableFrom <= hojeBR)
 *     AND (availableUntil IS NULL OR availableUntil >= hojeBR)
 *
 * As datas sao texto "YYYY-MM-DD", entao comparar strings equivale a comparar
 * datas. hojeBR e o dia atual em America/Sao_Paulo: "until" vale ate o fim
 * do dia em Brasilia e "from" a partir do comeco do dia em Brasilia.
 */
export function getSellerValidityFilter(
  user: ValidityUser | undefined,
  now: Date = new Date()
): SQL | undefined {
  if (!user) return undefined;
  if (user.role === "brand_admin" || user.role === "super_admin") {
    return undefined;
  }

  const today = todayInBrazil(now);

  return and(
    or(isNull(projects.availableFrom), lte(projects.availableFrom, today)),
    or(isNull(projects.availableUntil), gte(projects.availableUntil, today))
  );
}
