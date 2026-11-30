"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2Icon, InfoIcon } from "lucide-react";

import { useGetAudienceOptions } from "@/features/template-audience/api/use-get-audience-options";
import { useGetTemplateAudience } from "@/features/template-audience/api/use-get-template-audience";
import { useSetTemplateAudience } from "@/features/template-audience/api/use-set-template-audience";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface TemplateAudienceModalProps {
  template: { id: string; name: string } | null;
  onClose: () => void;
}

export const TemplateAudienceModal = ({
  template,
  onClose,
}: TemplateAudienceModalProps) => {
  const open = !!template;
  const templateId = template?.id ?? null;

  const options = useGetAudienceOptions(open);
  const audience = useGetTemplateAudience(templateId);
  const saveMutation = useSetTemplateAudience();

  const [selectedUnits, setSelectedUnits] = useState<Set<string>>(new Set());
  const [selectedRegions, setSelectedRegions] = useState<Set<string>>(new Set());

  // Carrega o publico salvo no estado local sempre que abrir/trocar de template
  useEffect(() => {
    if (audience.data) {
      setSelectedUnits(new Set(audience.data.unitIds));
      setSelectedRegions(new Set(audience.data.regions));
    }
  }, [audience.data, templateId]);

  const activeUnitIds = useMemo(
    () => new Set((options.data?.units || []).map((u) => u.id)),
    [options.data]
  );

  // Unidades da regra que NAO estao na lista (desativadas): ficam escondidas,
  // mas sao reenviadas ao salvar para a regra nao ser apagada.
  const hiddenUnitIds = useMemo(
    () => (audience.data?.unitIds || []).filter((id) => !activeUnitIds.has(id)),
    [audience.data, activeUnitIds]
  );

  // Estados: os das unidades ativas + os ja salvos na regra (mesmo sem unidade ativa)
  const regionList = useMemo(() => {
    const fromUnits = options.data?.regions || [];
    const saved = audience.data?.regions || [];
    return Array.from(new Set([...fromUnits, ...saved])).sort();
  }, [options.data, audience.data]);

  const regionsWithUnits = useMemo(
    () => new Set(options.data?.regions || []),
    [options.data]
  );

  const toggle = (
    set: Set<string>,
    setter: (s: Set<string>) => void,
    value: string
  ) => {
    const next = new Set(set);
    if (next.has(value)) next.delete(value);
    else next.add(value);
    setter(next);
  };

  const isLoading = options.isLoading || audience.isLoading;
  const isError = options.isError || audience.isError;
  const nothingSelected =
    selectedUnits.size === 0 && selectedRegions.size === 0 && hiddenUnitIds.length === 0;

  const handleSave = () => {
    if (!templateId) return;

    const unitIds = Array.from(new Set([...Array.from(selectedUnits), ...hiddenUnitIds]));

    saveMutation.mutate(
      { templateId, unitIds, regions: Array.from(selectedRegions) },
      { onSuccess: () => onClose() }
    );
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Quem vê este template?</DialogTitle>
          <DialogDescription className="truncate">
            {template?.name}
          </DialogDescription>
        </DialogHeader>

        <div className="flex items-start gap-2 rounded-md bg-slate-50 border border-slate-200 p-3 text-xs text-slate-600">
          <InfoIcon className="size-4 shrink-0 mt-0.5" />
          <p>
            Sem nada marcado = <strong>todos os vendedores da marca</strong> veem
            este template. Marcando unidades ou estados, só quem estiver neles verá.
          </p>
        </div>

        {isLoading && (
          <div className="flex items-center justify-center py-10">
            <Loader2Icon className="size-5 animate-spin text-slate-400" />
          </div>
        )}

        {!isLoading && isError && (
          <p className="text-sm text-red-600 py-6 text-center">
            Não foi possível carregar o público deste template.
          </p>
        )}

        {!isLoading && !isError && (
          <div className="space-y-5 max-h-[50vh] overflow-y-auto pr-1">
            {/* Unidades */}
            <section>
              <h4 className="text-sm font-semibold text-slate-900 mb-2">
                Unidades
              </h4>
              {(options.data?.units || []).length === 0 ? (
                <p className="text-xs text-slate-500">
                  Nenhuma unidade ativa nesta marca.
                </p>
              ) : (
                <div className="space-y-1">
                  {options.data?.units.map((unit) => {
                    const location = [unit.city, unit.state]
                      .filter(Boolean)
                      .join(" - ");
                    return (
                      <label
                        key={unit.id}
                        className="flex items-center gap-2 rounded px-2 py-1.5 hover:bg-slate-50 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          className="size-4 accent-slate-900"
                          checked={selectedUnits.has(unit.id)}
                          onChange={() =>
                            toggle(selectedUnits, setSelectedUnits, unit.id)
                          }
                        />
                        <span className="text-sm text-slate-800">{unit.name}</span>
                        {location && (
                          <span className="text-xs text-slate-400">{location}</span>
                        )}
                      </label>
                    );
                  })}
                </div>
              )}
              {hiddenUnitIds.length > 0 && (
                <p className="text-xs text-slate-500 mt-2">
                  + {hiddenUnitIds.length} unidade(s) desativada(s) já estão na
                  regra e serão mantidas.
                </p>
              )}
            </section>

            {/* Regioes */}
            <section>
              <h4 className="text-sm font-semibold text-slate-900 mb-2">
                Regiões (estados)
              </h4>
              {regionList.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Nenhuma unidade com estado cadastrado.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {regionList.map((region) => {
                    const checked = selectedRegions.has(region);
                    return (
                      <label
                        key={region}
                        className={`flex items-center gap-2 rounded-md border px-3 py-1.5 cursor-pointer text-sm ${
                          checked
                            ? "border-slate-900 bg-slate-900 text-white"
                            : "border-slate-200 text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        <input
                          type="checkbox"
                          className="sr-only"
                          checked={checked}
                          onChange={() =>
                            toggle(selectedRegions, setSelectedRegions, region)
                          }
                        />
                        {region}
                        {!regionsWithUnits.has(region) && (
                          <span className="text-[10px] opacity-70">
                            (sem unidade ativa)
                          </span>
                        )}
                      </label>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        )}

        <DialogFooter className="gap-2 sm:gap-0">
          <p className="text-xs text-slate-500 mr-auto self-center">
            {nothingSelected
              ? "Visível para todos da marca"
              : `${selectedUnits.size + hiddenUnitIds.length} unidade(s), ${selectedRegions.size} estado(s)`}
          </p>
          <Button variant="outline" onClick={onClose} disabled={saveMutation.isPending}>
            Cancelar
          </Button>
          <Button
            onClick={handleSave}
            disabled={isLoading || isError || saveMutation.isPending}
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
