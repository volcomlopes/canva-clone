"use client";

import { useState } from "react";
import { toast } from "sonner";
import { CheckIcon, CopyIcon, Loader2Icon, LinkIcon, XCircleIcon, CheckCircle2Icon } from "lucide-react";

import { useGetApprovalInfo } from "@/features/template-approval/api/use-get-approval-info";
import { useRequestApproval } from "@/features/template-approval/api/use-request-approval";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export interface ApprovalTemplate {
  id: string;
  name: string;
}

interface ApprovalLinkModalProps {
  template: ApprovalTemplate | null;
  onClose: () => void;
}

// ISO -> "DD/MM/AAAA as HH:mm" no horario de Brasilia
function formatDateTimeBr(iso: string) {
  const d = new Date(iso);
  const date = d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
  const time = d.toLocaleTimeString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    hour: "2-digit",
    minute: "2-digit",
  });
  return `${date} às ${time}`;
}

export const ApprovalLinkModal = ({ template, onClose }: ApprovalLinkModalProps) => {
  const open = !!template;
  const { data: info, isLoading, isError } = useGetApprovalInfo(template?.id ?? null);
  const requestMutation = useRequestApproval();
  const [copied, setCopied] = useState(false);

  const fullUrl =
    info?.activeLink && typeof window !== "undefined"
      ? `${window.location.origin}${info.activeLink.path}`
      : "";

  const handleCopy = async () => {
    if (!fullUrl) return;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopied(true);
      toast.success("Link copiado");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Não foi possível copiar. Selecione o link e copie manualmente.");
    }
  };

  const handleGenerate = () => {
    if (!template) return;
    if (
      info?.activeLink &&
      !window.confirm("Gerar um novo link? O link atual deixa de funcionar.")
    ) {
      return;
    }
    requestMutation.mutate(template.id, {
      onSuccess: () => toast.success("Novo link gerado"),
    });
  };

  const status = info?.approvalStatus ?? null;
  const last = info?.lastDecision ?? null;
  const canGenerate = status === "pending" || status === "rejected";

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Link de aprovação</DialogTitle>
          <DialogDescription className="truncate">{template?.name}</DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <div className="flex justify-center py-8">
            <Loader2Icon className="size-5 animate-spin text-slate-400" />
          </div>
        ) : isError || !info ? (
          <p className="text-sm text-red-600 py-4">Não foi possível carregar a aprovação.</p>
        ) : (
          <div className="space-y-4">
            {/* Reprovado: mostra quem reprovou e o motivo */}
            {status === "rejected" && last?.status === "rejected" && (
              <div className="flex gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-sm">
                <XCircleIcon className="size-4 shrink-0 mt-0.5 text-red-600" />
                <div className="min-w-0">
                  <p className="font-medium text-red-800">
                    Reprovado por {last.approverName}
                    {last.decidedAt && (
                      <span className="font-normal"> em {formatDateTimeBr(last.decidedAt)}</span>
                    )}
                  </p>
                  {last.comment && (
                    <p className="text-red-700 mt-1 whitespace-pre-wrap break-words">
                      “{last.comment}”
                    </p>
                  )}
                  <p className="text-xs text-red-700/80 mt-2">
                    Ajuste a arte e gere um novo link para enviar de novo.
                  </p>
                </div>
              </div>
            )}

            {/* Publicado: nao ha o que aprovar */}
            {!canGenerate && (
              <div className="flex gap-2 rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
                <CheckCircle2Icon className="size-4 shrink-0 mt-0.5" />
                <p>
                  {status === "approved" && last?.status === "approved"
                    ? `Aprovado por ${last.approverName}${last.decidedAt ? ` em ${formatDateTimeBr(last.decidedAt)}` : ""}. O template já está publicado.`
                    : "Este template já está publicado."}
                </p>
              </div>
            )}

            {/* Link ativo */}
            {info.activeLink ? (
              <div className="space-y-2">
                <p className="text-sm text-slate-600">
                  Envie este link para quem vai aprovar. Não precisa de login.
                </p>
                <div className="flex items-center gap-2">
                  <input
                    readOnly
                    value={fullUrl}
                    onFocus={(e) => e.currentTarget.select()}
                    className="flex-1 min-w-0 h-9 rounded-md border border-slate-200 bg-slate-50 px-3 text-xs text-slate-700"
                  />
                  <Button size="sm" onClick={handleCopy}>
                    {copied ? (
                      <CheckIcon className="size-4 mr-1.5" />
                    ) : (
                      <CopyIcon className="size-4 mr-1.5" />
                    )}
                    {copied ? "Copiado" : "Copiar"}
                  </Button>
                </div>
                <p className="text-xs text-slate-500">
                  Vale até {formatDateTimeBr(info.activeLink.expiresAt)} (horário de Brasília) e só
                  pode ser usado uma vez.
                </p>
              </div>
            ) : (
              status === "pending" && (
                <p className="text-sm text-slate-600">
                  Este template está aguardando aprovação, mas não tem link válido (expirou ou
                  ainda não foi gerado).
                </p>
              )
            )}
          </div>
        )}

        <DialogFooter className="gap-2 sm:gap-0">
          {info && canGenerate && (
            <Button
              variant={info.activeLink ? "ghost" : "default"}
              onClick={handleGenerate}
              disabled={requestMutation.isPending}
              title={info.activeLink ? "O link atual deixa de funcionar" : undefined}
            >
              {requestMutation.isPending ? (
                <Loader2Icon className="size-4 mr-2 animate-spin" />
              ) : (
                <LinkIcon className="size-4 mr-2" />
              )}
              {info.activeLink ? "Gerar novo link" : "Gerar link"}
            </Button>
          )}
          <Button variant="outline" onClick={onClose}>
            Fechar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
