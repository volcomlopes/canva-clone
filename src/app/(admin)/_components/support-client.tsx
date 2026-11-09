"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2Icon, SearchIcon, ExternalLinkIcon } from "lucide-react";
import { toast } from "sonner";

import { setActingBrand } from "@/app/(brand)/_actions/acting-brand";
import { useGetBrandProjects } from "@/features/projects/api/use-get-brand-projects";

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

interface SupportClientProps {
  brands: BrandOption[];
}

const TYPE_LABEL = (isTemplate: boolean | null, visibility: string | null) => {
  if (!isTemplate) return { label: "Projeto", color: "bg-slate-100 text-slate-600" };
  if (visibility === "official")
    return { label: "Template oficial", color: "bg-blue-100 text-blue-700" };
  return { label: "Template pessoal", color: "bg-amber-100 text-amber-700" };
};

export function SupportClient({ brands }: SupportClientProps) {
  const router = useRouter();
  const [brandId, setBrandId] = useState<string | null>(null);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const { data: projects, isLoading } = useGetBrandProjects(brandId);

  const handleOpen = (projectId: string) => {
    if (!brandId) return;

    setOpeningId(projectId);
    startTransition(async () => {
      // Seta o "atuar como marca" pra o editor ter contexto da marca
      const result = await setActingBrand(brandId);

      if (result.error) {
        toast.error(result.error);
        setOpeningId(null);
        return;
      }

      // Abre o projeto no editor (ja atuando como a marca)
      router.push(`/editor/${projectId}`);
    });
  };

  return (
    <div className="py-6 max-w-7xl mx-auto w-full">
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-slate-900 mb-1">Suporte</h2>
        <p className="text-slate-500 text-sm">
          Escolha uma marca para ver todos os projetos e abrir qualquer um para
          inspecionar ou corrigir.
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
          <SearchIcon className="size-10 mx-auto text-slate-400 mb-3" />
          <p className="text-sm text-slate-500">
            Selecione uma marca acima para listar os projetos.
          </p>
        </div>
      )}

      {brandId && isLoading && (
        <div className="flex items-center justify-center py-16">
          <Loader2Icon className="size-5 animate-spin text-slate-400" />
        </div>
      )}

      {brandId && !isLoading && projects && projects.length === 0 && (
        <div className="bg-slate-50 border-2 border-dashed border-slate-200 rounded-lg p-16 text-center">
          <p className="text-sm text-slate-500">
            Nenhum projeto nessa marca ainda.
          </p>
        </div>
      )}

      {brandId && !isLoading && projects && projects.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {projects.map((p) => {
            const type = TYPE_LABEL(p.isTemplate, p.templateVisibility);
            const opening = openingId === p.id && isPending;

            return (
              <div
                key={p.id}
                className="bg-white border border-slate-200 rounded-lg overflow-hidden hover:shadow-md transition-shadow flex flex-col"
              >
                <div className="aspect-video bg-slate-100 overflow-hidden">
                  {p.thumbnailUrl ? (
                    <img
                      src={p.thumbnailUrl}
                      alt={p.name}
                      className="w-full h-full object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-slate-300 text-xs">
                      Sem preview
                    </div>
                  )}
                </div>

                <div className="p-3 flex flex-col gap-2 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-900 line-clamp-1">
                      {p.name}
                    </p>
                    <span
                      className={`text-[10px] font-medium px-1.5 py-0.5 rounded shrink-0 ${type.color}`}
                    >
                      {type.label}
                    </span>
                  </div>

                  <p className="text-xs text-slate-500">
                    por {p.authorName || p.authorEmail || "desconhecido"}
                  </p>

                  <button
                    type="button"
                    onClick={() => handleOpen(p.id)}
                    disabled={opening}
                    className="mt-auto inline-flex items-center justify-center gap-1.5 text-xs font-medium px-3 py-2 rounded-md bg-slate-900 text-white hover:bg-slate-700 transition-colors disabled:opacity-50"
                  >
                    {opening ? (
                      <Loader2Icon className="size-3.5 animate-spin" />
                    ) : (
                      <ExternalLinkIcon className="size-3.5" />
                    )}
                    Abrir para suporte
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}