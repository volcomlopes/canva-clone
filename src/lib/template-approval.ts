import { randomBytes } from "crypto";
import { eq, and, gt, isNull, exists, sql } from "drizzle-orm";

import { db } from "@/db/drizzle";
import { templateApprovals, projects, brands, brandKits } from "@/db/schema";
import { logActivity } from "@/lib/activity-log";

// Uso so no SERVIDOR (importa db e crypto do Node).

// Quantos dias o link de aprovacao vale
export const APPROVAL_LINK_DAYS = 7;

// Caminho publico da pagina do aprovador
export const approvalPath = (token: string) => `/aprovar/${token}`;

// 32 bytes aleatorios = 256 bits, em hex (64 caracteres). Imprevisivel.
export function generateApprovalToken(): string {
  return randomBytes(32).toString("hex");
}

// Formato exato do token: barra lixo antes de tocar no banco
const TOKEN_RE = /^[a-f0-9]{64}$/;
export function isValidTokenFormat(token: unknown): token is string {
  return typeof token === "string" && TOKEN_RE.test(token);
}

export function approvalExpiresAt(now: Date = new Date()): Date {
  return new Date(now.getTime() + APPROVAL_LINK_DAYS * 24 * 60 * 60 * 1000);
}

// pageThumbnails e um JSON array de URLs; qualquer coisa estranha vira []
export function parsePageThumbnails(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((u): u is string => typeof u === "string" && u.startsWith("https://"))
      : [];
  } catch {
    return [];
  }
}

// So aceita URL https (evita esquemas estranhos vindos do banco no <img>)
const safeUrl = (u: string | null | undefined) =>
  u && u.startsWith("https://") ? u : null;

// So aceita cor hex (#RGB ou #RRGGBB): vai para style, nada de CSS livre
const safeHex = (c: string | null | undefined) =>
  c && /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(c) ? c : null;

export type PublicApproval =
  | { state: "unavailable" }
  | {
      state: "ok";
      templateName: string;
      images: string[];        // laminas (ou so a capa)
      width: number;
      height: number;
      brandName: string;
      brandLogoUrl: string | null;
      brandColor: string;
      expiresAt: string;       // ISO
    };

const DEFAULT_BRAND_COLOR = "#3B82F6";

/**
 * Dados MINIMOS para a pagina publica do aprovador (sem login).
 * Valida no servidor: token no formato, existe, status pending, nao usado,
 * nao expirado, e o template ainda esta pending.
 * Qualquer falha = "unavailable" (nao diferencia, nao vaza o motivo).
 * NAO retorna ids, json do canvas, emails nem nada alem do necessario.
 */
export async function getPublicApprovalByToken(
  token: unknown,
  now: Date = new Date()
): Promise<PublicApproval> {
  if (!isValidTokenFormat(token)) return { state: "unavailable" };

  const [row] = await db
    .select({
      status: templateApprovals.status,
      usedAt: templateApprovals.usedAt,
      expiresAt: templateApprovals.expiresAt,
      approvalBrandId: templateApprovals.brandId,
      templateName: projects.name,
      templateBrandId: projects.brandId,
      templateStatus: projects.approvalStatus,
      thumbnailUrl: projects.thumbnailUrl,
      pageThumbnails: projects.pageThumbnails,
      width: projects.width,
      height: projects.height,
      brandName: brands.name,
      brandLogoUrl: brands.logoUrl,
      brandColor: brands.primaryColor,
      kitLogo: brandKits.logoPrimary,
      kitColor: brandKits.colorPrimary,
    })
    .from(templateApprovals)
    .innerJoin(projects, eq(projects.id, templateApprovals.templateId))
    .innerJoin(brands, eq(brands.id, templateApprovals.brandId))
    .leftJoin(brandKits, eq(brandKits.brandId, templateApprovals.brandId))
    .where(eq(templateApprovals.token, token))
    .limit(1);

  if (
    !row ||
    row.status !== "pending" ||
    row.usedAt !== null ||
    row.expiresAt.getTime() <= now.getTime() ||
    row.templateStatus !== "pending" ||
    row.templateBrandId !== row.approvalBrandId
  ) {
    return { state: "unavailable" };
  }

  const pages = parsePageThumbnails(row.pageThumbnails);
  const cover = safeUrl(row.thumbnailUrl);
  const images = pages.length > 0 ? pages : cover ? [cover] : [];

  return {
    state: "ok",
    templateName: row.templateName,
    images,
    width: row.width,
    height: row.height,
    brandName: row.brandName,
    // Fallback: kit -> brand -> (pagina mostra a inicial)
    brandLogoUrl: safeUrl(row.kitLogo) ?? safeUrl(row.brandLogoUrl),
    brandColor: safeHex(row.kitColor) ?? safeHex(row.brandColor) ?? DEFAULT_BRAND_COLOR,
    expiresAt: row.expiresAt.toISOString(),
  };
}

// ============================================
// DECISAO do aprovador (publica, sem login)
// ============================================

export type ApprovalDecisionInput = {
  decision: unknown;
  approverName: unknown;
  comment?: unknown;
};

export type ApprovalDecisionResult =
  | { success: true; decision: "approved" | "rejected" }
  | { error: string; code?: "unavailable" };

const UNAVAILABLE = "Este link expirou ou já foi usado.";

/**
 * Registra a decisao. Valida TUDO no servidor (token + entrada).
 *
 * Uso unico a prova de corrida, numa unica transacao (db.batch):
 *  1. "Reivindica" o token: UPDATE ... WHERE token = ? AND status = 'pending'
 *     AND usedAt IS NULL AND expiresAt > agora RETURNING. So UMA requisicao
 *     consegue (as outras acham 0 linhas).
 *  2. Muda o template SO se o passo 1 acabou de marcar ESTE token (mesmo
 *     decidedAt) e o template ainda esta "pending" na mesma marca.
 *     Reenviar um token antigo nunca mexe no template.
 * A decisao nunca passa pelo PATCH de projeto.
 */
export async function decideApprovalByToken(
  token: unknown,
  input: ApprovalDecisionInput,
  now: Date = new Date()
): Promise<ApprovalDecisionResult> {
  if (!isValidTokenFormat(token)) return { error: UNAVAILABLE, code: "unavailable" };

  const decision =
    input.decision === "approve"
      ? "approved"
      : input.decision === "reject"
        ? "rejected"
        : null;
  if (!decision) return { error: "Decisão inválida." };

  const approverName =
    typeof input.approverName === "string" ? input.approverName.trim() : "";
  if (approverName.length < 2) return { error: "Informe seu nome." };
  if (approverName.length > 100) return { error: "Nome muito longo (máx. 100 caracteres)." };

  const commentRaw = typeof input.comment === "string" ? input.comment.trim() : "";
  if (decision === "rejected" && commentRaw.length === 0) {
    return { error: "Conte o que precisa mudar na arte." };
  }
  if (commentRaw.length > 1000) return { error: "Comentário muito longo (máx. 1000 caracteres)." };
  const comment = decision === "rejected" ? commentRaw : commentRaw || null;

  let claimed: { templateId: string; brandId: string }[];
  try {
    const [claimRows] = await db.batch([
      // 1. Reivindica o token (atomico)
      db
        .update(templateApprovals)
        .set({ status: decision, approverName, comment, decidedAt: now, usedAt: now })
        .where(
          and(
            eq(templateApprovals.token, token),
            eq(templateApprovals.status, "pending"),
            isNull(templateApprovals.usedAt),
            gt(templateApprovals.expiresAt, now)
          )
        )
        .returning({
          templateId: templateApprovals.templateId,
          brandId: templateApprovals.brandId,
        }),
      // 2. Aplica no template so se o passo 1 marcou ESTE token agora
      db
        .update(projects)
        .set({ approvalStatus: decision })
        .where(
          and(
            eq(projects.approvalStatus, "pending"),
            exists(
              db
                .select({ one: sql`1` })
                .from(templateApprovals)
                .where(
                  and(
                    eq(templateApprovals.token, token),
                    eq(templateApprovals.templateId, projects.id),
                    eq(templateApprovals.brandId, projects.brandId),
                    eq(templateApprovals.status, decision),
                    eq(templateApprovals.decidedAt, now)
                  )
                )
            )
          )
        ),
    ]);
    claimed = claimRows;
  } catch {
    return { error: "Não foi possível registrar agora. Tente novamente." };
  }

  if (claimed.length === 0) return { error: UNAVAILABLE, code: "unavailable" };

  const { templateId, brandId } = claimed[0];

  // Log (aprovador nao tem login: userId null, marca explicita)
  const [tpl] = await db
    .select({ name: projects.name })
    .from(projects)
    .where(eq(projects.id, templateId))
    .limit(1);

  await logActivity({
    action: decision === "approved" ? "template.approved" : "template.rejected",
    entityType: "template",
    entityId: templateId,
    metadata: {
      name: tpl?.name ?? null,
      approverName,
      ...(comment ? { comment } : {}),
    },
    brandId,
    userId: null,
  });

  return { success: true, decision };
}
