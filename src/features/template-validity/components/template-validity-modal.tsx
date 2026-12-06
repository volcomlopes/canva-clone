"use client";

import { useEffect, useState } from "react";
import { Loader2Icon, InfoIcon } from "lucide-react";

import { useSetTemplateValidity } from "@/features/template-validity/api/use-set-template-validity";
import { getValidityStatus } from "@/lib/date-br";
import { describeValidityStatus } from "@/features/template-validity/lib/validity-display";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export interface ValidityTemplate {
  id: string;
  name: string;
  availableFrom: string | null;
  availableUntil: string | null;
}

interface TemplateValidityModalProps {
  template: ValidityTemplate | null;
  onClose: () => void;
}

// "YYYY-MM-DD" -> "DD/MM/YYYY"
function formatBr(date: string) {
  const [y, m, d] = date.split("-");
  return `${d}/${m}/${y}`;
}

export const TemplateValidityModal = ({
  template,
  onClose,
}: TemplateValidityModalProps) => {
  const open = !!template;
  const saveMutation = useSetTemplateValidity();

  const [from, setFrom] = useState("");
  const [until, setUntil] = useState("");

  // Carrega as datas atuais sempre que abrir/trocar de template
  useEffect(() => {
    if (template) {
      setFrom(template.availableFrom ?? "");
      setUntil(template.availableUntil ?? "");
    }
  }, [template]);

  const invalidRange = !!from && !!until && from > until;
  const status = getValidityStatus(from || null, until || null);
  const statusInfo = describeValidityStatus(status);

  const unchanged =
    (template?.availableFrom ?? "") === from &&
    (template?.availableUntil ?? "") === until;

  const handleSave = () => {
    if (!template || invalidRange) return;

    saveMutation.mutate(
      {
        templateId: template.id,
        availableFrom: from || null,
        availableUntil: until || null,
      },
      { onSuccess: () => onClose() }
    );
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Validade do template</DialogTitle>
          <DialogDescription className="truncate">
            {template?.name}
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-start gap-2 rounded-md bg-slate-50 border border-slate-200 p-3 text-xs text-slate-600">
          <InfoIcon className="size-4 shrink-0 mt-0.5" />
          <p>
            Deixe em branco para o material valer sem limite de data. O material
            some para os vendedores fora do período; você (admin) continua vendo.
          </p>
        </div>

        <div className="space-y-4">
          <div>
            <label className="text-sm font-medium text-slate-700 mb-1.5 block">
              Disponível a partir de
            </label>
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
                className="flex-1 h-9 rounded-md border border-slate-200 px-3 text-sm"
              />
              {from && (
                <Button variant="ghost" size="sm" onClick={() => setFrom("")}>
                  Limpar
                </Button>
              )}
            </div>
          </div>

          <div>
            <label className="text-sm font-medium text-slate-700 mb-1.5 block">
              Disponível até (inclusive)
            </label>
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={until}
                min={from || undefined}
                onChange={(e) => setUntil(e.target.value)}
                className="flex-1 h-9 rounded-md border border-slate-200 px-3 text-sm"
              />
              {until && (
                <Button variant="ghost" size="sm" onClick={() => setUntil("")}>
                  Limpar
                </Button>
              )}
            </div>
          </div>

          {invalidRange ? (
            <p className="text-xs text-red-600">
              A data de início não pode ser depois da data de fim.
            </p>
          ) : (
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span>Status:</span>
              <span className={`font-medium px-2 py-0.5 rounded ${statusInfo.className}`}>
                {statusInfo.label}
              </span>
              {until && status.kind !== "expired" && (
                <span>até o fim de {formatBr(until)} (horário de Brasília)</span>
              )}
            </div>
          )}
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="outline" onClick={onClose} disabled={saveMutation.isPending}>
            Cancelar
          </Button>
          <Button
            onClick={handleSave}
            disabled={invalidRange || unchanged || saveMutation.isPending}
          >
            {saveMutation.isPending && (
              <Loader2Icon className="size-4 mr-2 animate-spin" />
            )}
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
