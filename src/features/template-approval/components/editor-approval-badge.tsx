"use client";

import { useState } from "react";
import { toast } from "sonner";
import {
  CheckCircle2Icon,
  ChevronDownIcon,
  ClockIcon,
  CopyIcon,
  Loader2Icon,
  XCircleIcon,
} from "lucide-react";

import { useEditorApproval } from "@/features/template-approval/hooks/use-editor-approval";
import {
  describeApprovalStatus,
  formatDateTimeBr,
} from "@/features/template-approval/lib/approval-display";

import { cn } from "@/lib/utils";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

interface EditorApprovalBadgeProps {
  project: Parameters<typeof useEditorApproval>[0];
  isAdmin: boolean;
}

const STATUS_ICON = {
  pending: ClockIcon,
  rejected: XCircleIcon,
  approved: CheckCircle2Icon,
} as const;

/**
 * Aviso de status de aprovacao na barra do editor (so admin).
 * So leitura: acoes (gerar/reenviar link) continuam na galeria.
 * Numa linha so (whitespace-nowrap) para nao mudar a altura da barra;
 * o detalhe abre num popover (portal, flutua por cima, fecha ao clicar fora).
 */
export const EditorApprovalBadge = ({ project, isAdmin }: EditorApprovalBadgeProps) => {
  const { target, status, info, infoLoading } = useEditorApproval(project, isAdmin);
  const [open, setOpen] = useState(false);

  if (!target || !status) return null;

  const display = describeApprovalStatus(status);
  if (!display) return null;

  const Icon = STATUS_ICON[status as keyof typeof STATUS_ICON] ?? ClockIcon;
  const last = info?.lastDecision ?? null;
  const link = info?.activeLink ?? null;
  const fullUrl = link && typeof window !== "undefined" ? `${window.location.origin}${link.path}` : "";

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(fullUrl);
      toast.success("Link copiado");
    } catch {
      toast.error("Não foi possível copiar o link.");
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          title={display.hint}
          aria-label={`${display.label}. ${display.hint}`}
          className={cn(
            "inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 text-xs font-medium transition hover:brightness-95",
            display.className,
            status === "rejected" && "ring-1 ring-red-300"
          )}
        >
          <Icon className="size-3.5 shrink-0" />
          {/* Telas estreitas: so o icone (a barra nao pode quebrar linha) */}
          <span className="hidden md:inline">{display.label}</span>
          <ChevronDownIcon className="size-3 shrink-0 opacity-60" />
        </button>
      </PopoverTrigger>

      <PopoverContent align="end" sideOffset={8} className="w-80 p-0">
        <div className="border-b border-slate-100 px-4 py-3">
          <span className={cn("inline-flex items-center gap-1.5 rounded px-2 py-0.5 text-xs font-medium", display.className)}>
            <Icon className="size-3.5" />
            {display.label}
          </span>
          <p className="mt-1.5 truncate text-sm font-medium text-slate-900" title={target.name}>
            {target.name}
          </p>
          <p className="text-xs text-slate-500">
            {target.id === project?.id ? "Este template" : "Template vinculado a este projeto"}
          </p>
        </div>

        <div className="space-y-3 px-4 py-3 text-sm">
          {infoLoading ? (
            <div className="flex justify-center py-2">
              <Loader2Icon className="size-4 animate-spin text-slate-400" />
            </div>
          ) : (
            <>
              {status === "rejected" && (
                <>
                  {last?.status === "rejected" ? (
                    <p className="text-slate-700">
                      Reprovado por <strong>{last.approverName}</strong>
                      {last.decidedAt && <> em {formatDateTimeBr(last.decidedAt)}</>}.
                    </p>
                  ) : (
                    <p className="text-slate-700">Este template foi reprovado.</p>
                  )}
                  {last?.comment && (
                    <div className="rounded-md border border-red-200 bg-red-50 p-2.5">
                      <p className="mb-0.5 text-xs font-medium text-red-800">Motivo</p>
                      <p className="max-h-40 overflow-y-auto whitespace-pre-wrap break-words text-red-700">
                        {last.comment}
                      </p>
                    </div>
                  )}
                  <p className="text-xs text-slate-500">
                    Ajuste a arte e clique em <strong>Atualizar Template</strong>. Depois, reenvie para
                    aprovação pelo menu do template na galeria.
                  </p>
                </>
              )}

              {status === "pending" && (
                <>
                  <p className="text-slate-700">
                    Escondido dos vendedores até ser aprovado.
                  </p>
                  {link ? (
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2">
                        <input
                          readOnly
                          value={fullUrl}
                          onFocus={(e) => e.currentTarget.select()}
                          className="h-8 min-w-0 flex-1 rounded-md border border-slate-200 bg-slate-50 px-2 text-xs text-slate-700"
                        />
                        <button
                          type="button"
                          onClick={handleCopy}
                          className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md bg-slate-900 px-2.5 text-xs font-medium text-white hover:bg-slate-800"
                        >
                          <CopyIcon className="size-3.5" />
                          Copiar
                        </button>
                      </div>
                      <p className="text-xs text-slate-500">
                        Link ativo até {formatDateTimeBr(link.expiresAt)}.
                      </p>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500">
                      Sem link válido (expirou ou não foi gerado). Gere um novo pelo menu do
                      template na galeria.
                    </p>
                  )}
                </>
              )}

              {status === "approved" && (
                <p className="text-slate-700">
                  {last?.status === "approved" ? (
                    <>
                      {last.method === "direct" ? "Aprovado diretamente por " : "Aprovado por "}
                      <strong>{last.approverName}</strong>
                      {last.method === "direct" ? " (sem aprovação de terceiros)" : " via link"}
                      {last.decidedAt && <> em {formatDateTimeBr(last.decidedAt)}</>}. Já está
                      liberado para os vendedores.
                    </>
                  ) : (
                    "Aprovado e liberado para os vendedores."
                  )}
                </p>
              )}
            </>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
};
