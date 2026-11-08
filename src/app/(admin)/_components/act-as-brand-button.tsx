"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { LogInIcon, Loader2Icon } from "lucide-react";
import { toast } from "sonner";

import { setActingBrand } from "@/app/(brand)/_actions/acting-brand";

interface ActAsBrandButtonProps {
  brandId: string;
  brandName: string;
}

export function ActAsBrandButton({ brandId, brandName }: ActAsBrandButtonProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const handleClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    startTransition(async () => {
      const result = await setActingBrand(brandId);

      if (result.error) {
        toast.error(result.error);
        return;
      }

      toast.success(`Atuando como ${brandName}`);
      router.push("/brand");
    });
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={isPending}
      className="inline-flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-md bg-slate-900 text-white hover:bg-slate-700 transition-colors disabled:opacity-50"
      title={`Atuar como ${brandName}`}
    >
      {isPending ? (
        <Loader2Icon className="size-3.5 animate-spin" />
      ) : (
        <LogInIcon className="size-3.5" />
      )}
      Atuar como
    </button>
  );
}