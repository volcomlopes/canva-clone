"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  AlertTriangleIcon,
  LogOutIcon,
  Loader2Icon,
  PaletteIcon,
} from "lucide-react";
import { toast } from "sonner";

import { clearActingBrand } from "@/app/(brand)/_actions/acting-brand";

interface ImpersonationBannerProps {
  brandName: string;
}

export function ImpersonationBanner({ brandName }: ImpersonationBannerProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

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
    <div className="bg-amber-400 text-amber-950 px-6 lg:px-8 py-2 flex items-center justify-between gap-4">
      <div className="flex items-center gap-2 text-sm font-medium">
        <AlertTriangleIcon className="size-4 shrink-0" />
        <span>
          Voce esta atuando como{" "}
          <strong className="font-bold">{brandName}</strong>. Tudo que fizer
          afeta essa marca.
        </span>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-md bg-amber-950/10 text-amber-950 hover:bg-amber-950/20 transition-colors"
        >
          <PaletteIcon className="size-3.5" />
          Ir para o editor
        </Link>

        <button
          type="button"
          onClick={handleExit}
          disabled={isPending}
          className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-md bg-amber-950 text-amber-50 hover:bg-amber-900 transition-colors disabled:opacity-50"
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
}