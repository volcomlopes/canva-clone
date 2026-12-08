"use server";

import { revalidatePath } from "next/cache";
import { eq, and, desc, gt, isNull, inArray } from "drizzle-orm";

import { auth } from "@/auth";
import { db } from "@/db/drizzle";
import { projects, templateApprovals } from "@/db/schema";
import { getEffectiveBrand } from "@/lib/effective-brand";
import { logActivity } from "@/lib/activity-log";
import {
  generateApprovalToken,
  approvalExpiresAt,
  approvalPath,
} from "@/lib/template-approval";
import { applyDirectApproval } from "@/lib/template-approval-direct";

// Contexto pra GERENCIAR: exige poder de acao (brand_admin ou super_admin atuando).
async function getBrandContext() {
  const { brandId, canAct } = await getEffectiveBrand();

  if (!canAct || !brandId) {
    return { error: "Acesso negado" as const };
  }

  return { brandId };
}

// Template OFICIAL da propria marca (unico tipo que passa por aprovacao)
async function getOfficialTemplate(templateId: string, brandId: string) {
  const [template] = await db
    .select({
      id: projects.id,
      name: projects.name,
      approvalStatus: projects.approvalStatus,
    })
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
// GERAR link de aprovacao (novo ou renovado)
// Regra: so para template "pending" (recem-criado com aprovacao, ou link
// perdido/expirado) ou "rejected" (ajustou e manda de novo).
// Template publicado (null/approved) NAO volta para aprovacao.
// Gera token novo, cancela o link anterior ainda aberto e deixa o template
// em "pending" -- tudo numa transacao (db.batch).
// ============================================
export async function requestTemplateApproval(templateId: string) {
  const ctx = await getBrandContext();
  if ("error" in ctx) return ctx;

  const template = await getOfficialTemplate(templateId, ctx.brandId);
  if (!template) {
    return { error: "Template nao encontrado" };
  }

  if (template.approvalStatus !== "pending" && template.approvalStatus !== "rejected") {
    return { error: "Este template ja esta publicado e nao pode voltar para aprovacao" };
  }

  const session = await auth();
  const now = new Date();
  const token = generateApprovalToken();
  const expiresAt = approvalExpiresAt(now);

  try {
    await db.batch([
      // 1. Cancela links ainda abertos deste template (1 link valido por vez)
      db
        .update(templateApprovals)
        .set({ status: "canceled", usedAt: now })
        .where(
          and(
            eq(templateApprovals.templateId, templateId),
            eq(templateApprovals.brandId, ctx.brandId),
            eq(templateApprovals.status, "pending")
          )
        ),
      // 2. Cria o link novo
      db.insert(templateApprovals).values({
        templateId,
        brandId: ctx.brandId,
        token,
        status: "pending",
        expiresAt,
        createdAt: now,
        createdBy: session?.user?.id ?? null,
      }),
      // 3. Template volta/fica em "pending" (some para o vendedor)
      db
        .update(projects)
        .set({ approvalStatus: "pending" })
        .where(and(eq(projects.id, templateId), eq(projects.brandId, ctx.brandId))),
    ]);
  } catch {
    return { error: "Erro ao gerar o link. Tente novamente." };
  }

  await logActivity({
    action: "template.approval_requested",
    entityType: "template",
    entityId: templateId,
    metadata: {
      name: template.name,
      resubmitted: template.approvalStatus === "rejected",
    },
    brandId: ctx.brandId,
  });

  revalidatePath("/");

  return {
    success: true as const,
    path: approvalPath(token),
    expiresAt: expiresAt.toISOString(),
  };
}

// ============================================
// CONSULTAR o estado de aprovacao de um template (admin)
// - link ativo (pra reabrir o modal pelo menu)
// - ultima decisao (pra mostrar quem aprovou/reprovou e o motivo)
// ============================================
export async function getTemplateApprovalInfo(templateId: string) {
  const ctx = await getBrandContext();
  if ("error" in ctx) return ctx;

  const template = await getOfficialTemplate(templateId, ctx.brandId);
  if (!template) {
    return { error: "Template nao encontrado" };
  }

  const now = new Date();

  const [activeLink] = await db
    .select({
      token: templateApprovals.token,
      expiresAt: templateApprovals.expiresAt,
    })
    .from(templateApprovals)
    .where(
      and(
        eq(templateApprovals.templateId, templateId),
        eq(templateApprovals.brandId, ctx.brandId),
        eq(templateApprovals.status, "pending"),
        isNull(templateApprovals.usedAt),
        gt(templateApprovals.expiresAt, now)
      )
    )
    .orderBy(desc(templateApprovals.createdAt))
    .limit(1);

  const [lastDecision] = await db
    .select({
      status: templateApprovals.status,
      approverName: templateApprovals.approverName,
      comment: templateApprovals.comment,
      decidedAt: templateApprovals.decidedAt,
      method: templateApprovals.method,
    })
    .from(templateApprovals)
    .where(
      and(
        eq(templateApprovals.templateId, templateId),
        eq(templateApprovals.brandId, ctx.brandId),
        inArray(templateApprovals.status, ["approved", "rejected"])
      )
    )
    .orderBy(desc(templateApprovals.decidedAt))
    .limit(1);

  return {
    success: true as const,
    approvalStatus: template.approvalStatus as
      | "pending"
      | "approved"
      | "rejected"
      | null,
    activeLink: activeLink
      ? {
          path: approvalPath(activeLink.token),
          expiresAt: activeLink.expiresAt.toISOString(),
        }
      : null,
    lastDecision: lastDecision
      ? {
          status: lastDecision.status as "approved" | "rejected",
          approverName: lastDecision.approverName,
          comment: lastDecision.comment,
          decidedAt: lastDecision.decidedAt?.toISOString() ?? null,
          // "direct" = admin aprovou sem link externo; senao, via link
          method: (lastDecision.method === "direct" ? "direct" : "link") as "direct" | "link",
        }
      : null,
  };
}

// ============================================
// APROVAR DIRETAMENTE (admin, sem aprovacao de terceiros)
// Para template "pending" (desistiu de esperar o aprovador) ou "rejected".
// NAO usa o caminho do token (decideApprovalByToken fica intocado).
// Atomico e a prova de corrida: ver applyDirectApproval.
// ============================================
// expected = status que o admin estava VENDO (pending/rejected). Se mudou
// nesse meio tempo (ex: aprovador externo decidiu), nao aplica.
export async function approveTemplateDirectly(
  templateId: string,
  expected: "pending" | "rejected"
) {
  const ctx = await getBrandContext();
  if ("error" in ctx) return ctx;

  if (expected !== "pending" && expected !== "rejected") {
    return { error: "Status invalido" };
  }

  const template = await getOfficialTemplate(templateId, ctx.brandId);
  if (!template) {
    return { error: "Template nao encontrado" };
  }

  if (template.approvalStatus !== expected) {
    return { error: "O status deste template mudou. Recarregue e confira antes de aprovar." };
  }

  const session = await auth();
  const adminId = session?.user?.id ?? null;
  const adminName = session?.user?.name || session?.user?.email || "Admin";

  let applied = false;
  try {
    applied = await applyDirectApproval({
      templateId,
      brandId: ctx.brandId,
      expected,
      adminId,
      adminName,
    });
  } catch {
    return { error: "Erro ao aprovar. Tente novamente." };
  }

  if (!applied) {
    return { error: "O status deste template mudou. Recarregue e confira antes de aprovar." };
  }

  await logActivity({
    action: "template.approved_directly",
    entityType: "template",
    entityId: templateId,
    metadata: {
      name: template.name,
      approverName: adminName,
      previousStatus: template.approvalStatus,
    },
    brandId: ctx.brandId,
    userId: adminId,
  });

  revalidatePath("/");

  return { success: true as const };
}
