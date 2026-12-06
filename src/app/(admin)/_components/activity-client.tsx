"use client";

import { useState } from "react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Loader2Icon, ScrollTextIcon } from "lucide-react";

import { useGetActivityLog } from "@/features/activity-log/api/use-get-activity-log";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface BrandOption {
  id: string;
  name: string;
}

interface ActivityClientProps {
  brands: BrandOption[];
}

// Mapa action -> rotulo legivel. Action desconhecida mostra a propria string.
const ACTION_LABELS: Record<string, string> = {
  "template.created": "Criou um template",
  "template.updated": "Atualizou um template",
  "project.created": "Criou um projeto",
  "art.downloaded": "Baixou uma arte",
  "user.login": "Fez login",
  "template.audience_changed": "Alterou o público de um template",
  "template.validity_changed": "Alterou a validade de um template",
};

const ENTITY_LABELS: Record<string, string> = {
  template: "Template",
  project: "Projeto",
  asset: "Asset",
  user: "Usuário",
};

const ACTION_COLORS: Record<string, string> = {
  template: "bg-blue-100 text-blue-700",
  project: "bg-slate-100 text-slate-600",
  art: "bg-emerald-100 text-emerald-700",
  user: "bg-amber-100 text-amber-700",
};

function getActionLabel(action: string) {
  return ACTION_LABELS[action] ?? action;
}

function getActionColor(action: string) {
  const prefix = action.split(".")[0];
  return ACTION_COLORS[prefix] ?? "bg-slate-100 text-slate-600";
}

// Le o "name" do metadata (JSON string), se houver
function getMetadataName(metadata: string | null): string | null {
  if (!metadata) return null;
  try {
    const parsed = JSON.parse(metadata);
    return typeof parsed?.name === "string" ? parsed.name : null;
  } catch {
    return null;
  }
}

export function ActivityClient({ brands }: ActivityClientProps) {
  const [brandId, setBrandId] = useState<string | null>(null);

  const { data: events, isLoading } = useGetActivityLog({
    brandId,
    enabled: !!brandId,
  });

  return (
    <div className="py-6 max-w-5xl mx-auto w-full">
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-slate-900 mb-1">Atividade</h2>
        <p className="text-slate-500 text-sm">
          Escolha uma marca para ver os últimos 100 eventos registrados.
        </p>
      </div>

      {/* Seletor de marca */}
      <div className="mb-6 max-w-sm">
        <label className="text-sm font-medium text-slate-700 mb-1.5 block">
          Marca
        </label>
        <Select
          value={brandId ?? undefined}
          onValueChange={(v) => setBrandId(v)}
        >
          <SelectTrigger className="w-full">
            <SelectValue placeholder="Selecione uma marca" />
          </SelectTrigger>
          <SelectContent>
            {brands.map((b) => (
              <SelectItem key={b.id} value={b.id}>
                {b.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Estados */}
      {!brandId && (
        <div className="bg-slate-50 border-2 border-dashed border-slate-200 rounded-lg p-16 text-center">
          <ScrollTextIcon className="size-10 mx-auto text-slate-400 mb-3" />
          <p className="text-sm text-slate-500">
            Selecione uma marca acima para ver a atividade.
          </p>
        </div>
      )}

      {brandId && isLoading && (
        <div className="flex items-center justify-center py-16">
          <Loader2Icon className="size-5 animate-spin text-slate-400" />
        </div>
      )}

      {brandId && !isLoading && events && events.length === 0 && (
        <div className="bg-slate-50 border-2 border-dashed border-slate-200 rounded-lg p-16 text-center">
          <p className="text-sm text-slate-500">
            Nenhuma atividade registrada nessa marca ainda.
          </p>
        </div>
      )}

      {brandId && !isLoading && events && events.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-100">
          {events.map((e) => {
            const name = getMetadataName(e.metadata);
            const entityLabel = e.entityType
              ? ENTITY_LABELS[e.entityType] ?? e.entityType
              : null;

            return (
              <div
                key={e.id}
                className="flex items-center justify-between gap-4 px-4 py-3"
              >
                <div className="flex flex-col gap-1 min-w-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`text-[11px] font-medium px-1.5 py-0.5 rounded shrink-0 ${getActionColor(e.action)}`}
                    >
                      {getActionLabel(e.action)}
                    </span>
                    {name && (
                      <span className="text-sm font-medium text-slate-900 truncate">
                        {name}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 truncate">
                    por {e.authorName || e.authorEmail || "desconhecido"}
                    {entityLabel && <> · {entityLabel}</>}
                  </p>
                </div>

                <span className="text-xs text-slate-400 shrink-0 tabular-nums">
                  {format(new Date(e.createdAt), "dd/MM/yyyy HH:mm", {
                    locale: ptBR,
                  })}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
