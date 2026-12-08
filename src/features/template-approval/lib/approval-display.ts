// Selo de aprovacao (so admin). Mesmas cores dos selos de validade:
// amarelo = atencao, vermelho = problema, verde = ok.
// Galeria: o card so mostra selo para pending/rejected (aprovado fica sem
// selo la). O verde "Aprovado" e usado so no aviso do editor.

export interface ApprovalBadge {
  label: string;
  hint: string;      // tooltip / acessibilidade
  className: string;
}

export function describeApprovalStatus(
  status: string | null | undefined
): ApprovalBadge | null {
  if (status === "pending") {
    return {
      label: "Aguardando aprovação",
      hint: "Ver link de aprovação",
      className: "bg-amber-100 text-amber-800",
    };
  }
  if (status === "rejected") {
    return {
      label: "Reprovado",
      hint: "Ver motivo da reprovação",
      className: "bg-red-100 text-red-700",
    };
  }
  if (status === "approved") {
    return {
      label: "Aprovado",
      hint: "Ver quem aprovou",
      className: "bg-emerald-100 text-emerald-700",
    };
  }
  return null;
}

// ISO -> "DD/MM/AAAA as HH:mm" no horario de Brasilia
export function formatDateTimeBr(iso: string) {
  const d = new Date(iso);
  const date = d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
  const time = d.toLocaleTimeString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    hour: "2-digit",
    minute: "2-digit",
  });
  return `${date} às ${time}`;
}

type ProjectLike = {
  id: string;
  name: string;
  isTemplate?: boolean | null;
  templateVisibility?: string | null;
  approvalStatus?: string | null;
  templateChildId?: string | null;
  sourceTemplateId?: string | null;
};

/**
 * Qual template o aviso do editor descreve:
 * - o proprio item aberto, se ele E um template (caso raro: /editor/<templateId>);
 * - senao, o template VINCULADO (templateChildId || sourceTemplateId), o mesmo
 *   que o botao "Atualizar Template" atualiza.
 */
export function getLinkedTemplateId(project: ProjectLike | null | undefined): string | null {
  if (!project || project.isTemplate) return null;
  return project.templateChildId || project.sourceTemplateId || null;
}

export type ApprovalTarget = {
  id: string;
  name: string;
  status: "pending" | "approved" | "rejected";
};

/**
 * Template alvo do aviso, ou null quando nao ha aviso:
 * sem template, template pessoal, ou sem processo de aprovacao (status null).
 */
export function pickApprovalTarget(
  project: ProjectLike | null | undefined,
  linkedTemplate: ProjectLike | null | undefined
): ApprovalTarget | null {
  const template = project?.isTemplate ? project : linkedTemplate;
  if (!template || !template.isTemplate) return null;
  if (template.templateVisibility !== "official") return null;

  const s = template.approvalStatus;
  if (s !== "pending" && s !== "approved" && s !== "rejected") return null;

  return { id: template.id, name: template.name, status: s };
}
