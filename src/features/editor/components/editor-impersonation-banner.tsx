"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangleIcon,
  LogOutIcon,
  Loader2Icon,
  ArrowLeftIcon,
} from "lucide-react";
import { toast } from "sonner";

import { clearActingBrand } from "@/app/(brand)/_actions/acting-brand";
import { useGetBrandSettings } from "@/features/brand-settings/api/use-get-brand-settings";

export const EditorImpersonationBanner = () => {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const { data: brandSettings } = useGetBrandSettings();

  // So mostra quando super_admin esta atuando como marca
  if (!brandSettings?.isImpersonating) {
    return null;
  }

  const handleExit = () => {
    startTransition(async () => {
      const result = await clearActingBrand();

      if (result.error) {
        toast.error(result.error);
        return;
      }

      toast.success("Voce saiu do modo atuar");
      router.push("/admin");
    });
  };

  return (
    <div className="bg-amber-400 text-amber-950 px-4 lg:px-6 py-1.5 flex items-center justify-between gap-4 shrink-0">
      <div className="flex items-center gap-2 text-xs font-medium">
        <AlertTriangleIcon className="size-3.5 shrink-0" />
        <span>
          Suporte: editando como{" "}
          <strong className="font-bold">{brandSettings.brandName}</strong>. As
          alteracoes afetam essa marca.
        </span>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={() => router.push("/admin/support")}
          className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-md bg-amber-950/10 text-amber-950 hover:bg-amber-950/20 transition-colors"
        >
          <ArrowLeftIcon className="size-3.5" />
          Voltar ao Suporte
        </button>

        <button
          type="button"
          onClick={handleExit}
          disabled={isPending}
          className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-md bg-amber-950 text-amber-50 hover:bg-amber-900 transition-colors disabled:opacity-50"
        >
          {isPending ? (
            <Loader2Icon className="size-3.5 animate-spin" />
          ) : (
            <LogOutIcon className="size-3.5" />
          )}
          Sair do modo
        </button>
      </div>
    </div>
  );
};