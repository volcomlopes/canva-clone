import { isExpiringSoon, type ValidityStatus } from "@/lib/date-br";

// Textos e cores do status de validade. Fonte UNICA para o modal e o selo
// do card, para os dois nunca mostrarem coisas diferentes.

export interface ValidityDisplay {
  label: string;             // texto completo (modal)
  shortLabel: string | null; // texto do selo do card (null = sem selo)
  className: string;
}

const NEUTRAL = "bg-slate-100 text-slate-600";
const SCHEDULED = "bg-slate-200 text-slate-700";
const OK = "bg-emerald-100 text-emerald-700";
const WARNING = "bg-amber-100 text-amber-800";
const DANGER = "bg-red-100 text-red-700";

export function describeValidityStatus(status: ValidityStatus): ValidityDisplay {
  switch (status.kind) {
    case "none":
      return { label: "Sem limite de data", shortLabel: null, className: NEUTRAL };

    case "scheduled":
      return {
        label:
          status.daysToStart === 1
            ? "Agendado - começa amanhã"
            : `Agendado - começa em ${status.daysToStart} dias`,
        shortLabel: "Agendado",
        className: SCHEDULED,
      };

    case "expired":
      return { label: "Vencido", shortLabel: "Vencido", className: DANGER };

    case "active": {
      if (status.daysLeft === null) {
        return { label: "Vigente", shortLabel: null, className: OK };
      }

      const when =
        status.daysLeft === 0
          ? "vence hoje"
          : status.daysLeft === 1
            ? "vence amanhã"
            : `vence em ${status.daysLeft} dias`;

      // Selo do card so aparece quando esta perto de vencer (discreto)
      const soon = isExpiringSoon(status);

      return {
        label: `Vigente - ${when}`,
        shortLabel: soon ? when.charAt(0).toUpperCase() + when.slice(1) : null,
        className: soon ? WARNING : OK,
      };
    }
  }
}
