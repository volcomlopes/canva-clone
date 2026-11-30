"use server";

import { revalidatePath } from "next/cache";
import { eq, and, asc, inArray } from "drizzle-orm";

import { db } from "@/db/drizzle";
import { templateAudience, projects, dealerships } from "@/db/schema";
import { getEffectiveBrand } from "@/lib/effective-brand";
import { logActivity } from "@/lib/activity-log";

// Limites de seguranca (evita payload absurdo)
const MAX_UNITS = 500;
const MAX_REGIONS = 50;
const MAX_REGION_LENGTH = 40;

// Estados sempre comparados em maiusculas e sem espacos nas pontas
// (mesma normalizacao usada no filtro de leitura).
function normalizeRegion(value: string) {
  return (value || "").trim().toUpperCase();
}

// Contexto pra GERENCIAR: exige poder de acao (brand_admin ou super_admin atuando).
async function getBrandContext() {
  const { brandId, canAct } = await getEffectiveBrand();

  if (!canAct || !brandId) {
    return { error: "Acesso negado" as const };
  }

  return { brandId };
}

// Publico so se aplica a template OFICIAL da propria marca.
async function findOfficialTemplate(templateId: string, brandId: string) {
  const [template] = await db
    .select({ id: projects.id, name: projects.name })
    .from(projects)
    .where(
      and(
        eq(projects.id, templateId),
        eq(projects.brandId, brandId),
        eq(projects.isTemplate, true),
        eq(projects.templateVisibility, "official")
      )
    )
    .limit(1);

  return template ?? null;
}

// ============================================
// OPCOES do modal: unidades ATIVAS da marca + estados distintos delas
// ============================================
export async function getAudienceOptions() {
  const ctx = await getBrandContext();
  if ("error" in ctx) return ctx;

  const units = await db
    .select({
      id: dealerships.id,
      name: dealerships.name,
      city: dealerships.city,
      state: dealerships.state,
    })
    .from(dealerships)
    .where(
      and(eq(dealerships.brandId, ctx.brandId), eq(dealerships.active, true))
    )
    .orderBy(asc(dealerships.name));

  const regions = Array.from(
    new Set(units.map((u) => normalizeRegion(u.state || "")).filter(Boolean))
  ).sort();

  return { success: true as const, units, regions };
}

// ============================================
// LER o publico atual de um template
// ============================================
export async function getTemplateAudience(templateId: string) {
  const ctx = await getBrandContext();
  if ("error" in ctx) return ctx;

  const template = await findOfficialTemplate(templateId, ctx.brandId);
  if (!template) {
    return { error: "Template nao encontrado" };
  }

  const rules = await db
    .select({
      targetType: templateAudience.targetType,
      targetValue: templateAudience.targetValue,
    })
    .from(templateAudience)
    .where(
      and(
        eq(templateAudience.templateId, templateId),
        eq(templateAudience.brandId, ctx.brandId)
      )
    );

  // "group" fica reservado para o futuro: nao e lido nem exibido nesta fase
  const unitIds = rules
    .filter((r) => r.targetType === "unit")
    .map((r) => r.targetValue);
  const regions = rules
    .filter((r) => r.targetType === "region")
    .map((r) => r.targetValue);

  return { success: true as const, unitIds, regions };
}

// ============================================
// DEFINIR o publico (substitui TODAS as regras de uma vez)
// Listas vazias = sem restricao (todos da marca veem).
// ============================================
export async function setTemplateAudience(
  templateId: string,
  input: { unitIds: string[]; regions: string[] }
) {
  const ctx = await getBrandContext();
  if ("error" in ctx) return ctx;

  const template = await findOfficialTemplate(templateId, ctx.brandId);
  if (!template) {
    return { error: "Template nao encontrado" };
  }

  // Normaliza e remove duplicatas
  const unitIds = Array.from(
    new Set((input.unitIds || []).map((id) => (id || "").trim()).filter(Boolean))
  );
  const regions = Array.from(
    new Set((input.regions || []).map(normalizeRegion).filter(Boolean))
  );

  if (unitIds.length > MAX_UNITS) {
    return { error: "Unidades demais selecionadas" };
  }
  if (regions.length > MAX_REGIONS) {
    return { error: "Regioes demais selecionadas" };
  }
  if (regions.some((r) => r.length > MAX_REGION_LENGTH)) {
    return { error: "Regiao invalida" };
  }

  // Toda unidade precisa ser da MESMA marca (unidade inativa da marca e aceita:
  // a regra fica salva, so nao tem efeito enquanto a unidade estiver inativa)
  if (unitIds.length > 0) {
    const validUnits = await db
      .select({ id: dealerships.id })
      .from(dealerships)
      .where(
        and(
          eq(dealerships.brandId, ctx.brandId),
          inArray(dealerships.id, unitIds)
        )
      );

    if (validUnits.length !== unitIds.length) {
      return { error: "Unidade invalida" };
    }
  }

  const rows = [
    ...unitIds.map((id) => ({
      templateId,
      brandId: ctx.brandId,
      targetType: "unit",
      targetValue: id,
    })),
    ...regions.map((region) => ({
      templateId,
      brandId: ctx.brandId,
      targetType: "region",
      targetValue: region,
    })),
  ];

  const deleteRules = db
    .delete(templateAudience)
    .where(
      and(
        eq(templateAudience.templateId, templateId),
        eq(templateAudience.brandId, ctx.brandId)
      )
    );

  try {
    // neon-http nao suporta db.transaction(); db.batch() roda tudo numa
    // unica transacao (apaga + insere, ou nada)
    if (rows.length > 0) {
      await db.batch([deleteRules, db.insert(templateAudience).values(rows)]);
    } else {
      await deleteRules;
    }
  } catch {
    return { error: "Erro ao salvar o publico. Tente novamente." };
  }

  await logActivity({
    action: "template.audience_changed",
    entityType: "template",
    entityId: templateId,
    metadata: {
      name: template.name,
      units: unitIds.length,
      regions: regions.length,
    },
    brandId: ctx.brandId,
  });

  revalidatePath("/");

  return { success: true as const, unitIds, regions };
}
