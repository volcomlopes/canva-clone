import { LinkIcon } from "lucide-react";

// Mesma tela para expirado, ja usado, cancelado ou inexistente:
// nao revela o motivo nem a marca (nao confirma que o token existiu).
export const ApprovalUnavailable = () => {
  return (
    <main className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <div className="w-full max-w-sm text-center">
        <div className="mx-auto mb-5 size-14 rounded-full bg-slate-100 flex items-center justify-center">
          <LinkIcon className="size-6 text-slate-400" />
        </div>
        <h1 className="text-xl font-semibold text-slate-900">
          Este link expirou ou já foi usado
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-500">
          Links de aprovação valem por tempo limitado e para uma única decisão. Se você
          ainda precisa revisar esta arte, peça um novo link a quem te enviou.
        </p>
      </div>
    </main>
  );
};
