import type { Metadata } from "next";

import { getPublicApprovalByToken } from "@/lib/template-approval";

import { ApprovalView } from "./_components/approval-view";
import { ApprovalUnavailable } from "./_components/approval-unavailable";

// Pagina PUBLICA (sem login) do aprovador.
// - Fora dos grupos com protecao; o middleware nao bloqueia rotas.
// - Token validado no servidor a cada acesso (getPublicApprovalByToken).
// - Sempre dinamica: nunca servir uma versao em cache de um link ja usado.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Aprovação de arte",
  description: "Revise a arte e registre sua decisão.",
  // Nao indexar e nao vazar o token no header Referer ao carregar
  // imagens de outros dominios (UploadThing, logo da marca)
  robots: { index: false, follow: false, nocache: true },
  referrer: "no-referrer",
};

interface ApprovePageProps {
  params: { token: string };
}

export default async function ApprovePage({ params }: ApprovePageProps) {
  const approval = await getPublicApprovalByToken(params.token);

  if (approval.state !== "ok") {
    return <ApprovalUnavailable />;
  }

  return <ApprovalView token={params.token} approval={approval} />;
}
