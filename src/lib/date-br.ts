// Utilitarios de data "YYYY-MM-DD" no fuso de Brasilia.
// Sem dependencia de banco: pode ser usado no servidor e no cliente.

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const BR_DATE_FORMAT = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Sao_Paulo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/**
 * Data de hoje em America/Sao_Paulo como "YYYY-MM-DD".
 * O locale en-CA ja formata nesse padrao; o timeZone garante o dia de
 * Brasilia mesmo com o servidor em UTC (o dia vira as 03:00 UTC).
 */
export function todayInBrazil(now: Date = new Date()): string {
  return BR_DATE_FORMAT.format(now);
}

// Diferenca em dias entre duas datas "YYYY-MM-DD" (to - from)
export function daysBetween(from: string, to: string): number {
  const [fy, fm, fd] = from.split("-").map(Number);
  const [ty, tm, td] = to.split("-").map(Number);
  const ms = Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd);
  return Math.round(ms / 86400000);
}

export type ValidityStatus =
  | { kind: "none" }                          // sem datas: vale sempre
  | { kind: "scheduled"; daysToStart: number } // ainda nao comecou
  | { kind: "active"; daysLeft: number | null } // vigente (null = sem fim)
  | { kind: "expired" };                       // ja venceu

/**
 * Status da validade em relacao a "hoje" (dia de Brasilia).
 * Mesma regra do filtro do servidor: from <= hoje <= until.
 * daysLeft = 0 significa que hoje e o ultimo dia.
 */
export function getValidityStatus(
  availableFrom: string | null | undefined,
  availableUntil: string | null | undefined,
  today: string = todayInBrazil()
): ValidityStatus {
  if (!availableFrom && !availableUntil) return { kind: "none" };

  if (availableFrom && availableFrom > today) {
    return { kind: "scheduled", daysToStart: daysBetween(today, availableFrom) };
  }

  if (availableUntil && availableUntil < today) {
    return { kind: "expired" };
  }

  return {
    kind: "active",
    daysLeft: availableUntil ? daysBetween(today, availableUntil) : null,
  };
}

// Janela de "vence em breve" (selo amarelo e contador da galeria)
export const EXPIRING_SOON_DAYS = 7;

// Vigente e vence nos proximos EXPIRING_SOON_DAYS dias (0 = vence hoje)
export function isExpiringSoon(status: ValidityStatus): boolean {
  return (
    status.kind === "active" &&
    status.daysLeft !== null &&
    status.daysLeft <= EXPIRING_SOON_DAYS
  );
}

/**
 * true se for uma data real no formato "YYYY-MM-DD"
 * (rejeita formato errado e datas inexistentes como 2026-02-30).
 */
export function isValidDateString(value: string): boolean {
  if (!DATE_RE.test(value)) return false;

  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));

  return (
    date.getUTCFullYear() === y &&
    date.getUTCMonth() === m - 1 &&
    date.getUTCDate() === d
  );
}
