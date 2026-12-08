// Selo de aprovacao no card (so admin). Mesmas cores dos selos de validade:
// amarelo = atencao, vermelho = problema. Publicado/aprovado = sem selo.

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
  return null;
}
