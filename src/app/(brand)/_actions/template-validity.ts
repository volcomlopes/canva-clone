"use server";

import { revalidatePath } from "next/cache";
import { eq, and, gte, isNotNull } from "drizzle-orm";

import { db } from "@/db/drizzle";
import { projects } from "@/db/schema";
import { getEffectiveBrand } from "@/lib/effective-brand";
import { logActivity } from "@/lib/activity-log";
import {
  isValidDateString,
  todayInBrazil,
  getValidityStatus,
  isExpiringSoon,
} from "@/lib/date-br";

// Contexto pra GERENCIAR: exige poder de acao (brand_admin ou super_admin atuando).
async function getBrandContext() {
  const { brandId, canAct } = await getEffectiveBrand();

  if (!canAct || !brandId) {
    return { error: "Acesso negado" as const };
  }

  return { brandId };
}

// null, undefined ou "" = sem limite naquela ponta
function normalizeDate(value: string | null | undefined): string | null {
  const v = (value ?? "").trim();
  return v === "" ? null : v;
}

// ============================================
// DEFINIR a validade de um template oficial
// availableFrom / availableUntil: "YYYY-MM-DD" ou null (limpa aquela ponta)
// ============================================
export async function setTemplateValidity(
  templateId: string,
  input: { availableFrom: string | null; availableUntil: string | null }
) {
  const ctx = await getBrandContext();
  if ("error" in ctx) return ctx;

  const availableFrom = normalizeDate(input.availableFrom);
  const availableUntil = normalizeDate(input.availableUntil);

  if (availableFrom && !isValidDateString(availableFrom)) {
    return { error: "Data de inicio invalida" };
  }
  if (availableUntil && !isValidDateString(availableUntil)) {
    return { error: "Data de fim invalida" };
  }

  // Strings YYYY-MM-DD comparam corretamente em ordem alfabetica
  if (availableFrom && availableUntil && availableFrom > availableUntil) {
    return { error: "A data de inicio nao pode ser depois da data de fim" };
  }

  // Validade so se aplica a template OFICIAL da propria marca
  const [template] = await db
    .select({ id: projects.id, name: projects.name })
    .from(projects)
    .where(
      and(
        eq(projects.id, templateId),
        eq(projects.brandId, ctx.brandId),
        eq(projects.isTemplate, true),
        eq(projects.templateVisibility, "official")
      )
    )
    .limit(1);

  if (!template) {
    return { error: "Template nao encontrado" };
  }

  try {
    await db
      .update(projects)
      .set({ availableFrom, availableUntil })
      .where(
        and(eq(projects.id, templateId), eq(projects.brandId, ctx.brandId))
      );
  } catch {
    return { error: "Erro ao salvar a validade. Tente novamente." };
  }

  await logActivity({
    action: "template.validity_changed",
    entityType: "template",
    entityId: templateId,
    metadata: { name: template.name, availableFrom, availableUntil },
    brandId: ctx.brandId,
  });

  revalidatePath("/");

  return { success: true as const, availableFrom, availableUntil };
}

// ============================================
// CONTAR templates oficiais da marca que vencem nos proximos 7 dias
// (contador do topo da galeria, so admin). Conta no servidor porque a
// galeria e paginada. O status usa a MESMA getValidityStatus do selo/modal.
// ============================================
export async function getExpiringTemplatesCount() {
  const ctx = await getBrandContext();
  if ("error" in ctx) return ctx;

  const today = todayInBrazil();

  // Pre-filtro no banco: so quem tem data de fim ainda nao passada
  const rows = await db
    .select({
      availableFrom: projects.availableFrom,
      availableUntil: projects.availableUntil,
    })
    .from(projects)
    .where(
      and(
        eq(projects.brandId, ctx.brandId),
        eq(projects.isTemplate, true),
        eq(projects.templateVisibility, "official"),
        isNotNull(projects.availableUntil),
        gte(projects.availableUntil, today)
      )
    );

  const count = rows.filter((r) =>
    isExpiringSoon(getValidityStatus(r.availableFrom, r.availableUntil, today))
  ).length;

  return { success: true as const, count };
}
