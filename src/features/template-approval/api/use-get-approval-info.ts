import { useQuery } from "@tanstack/react-query";

import { getTemplateApprovalInfo } from "@/app/(brand)/_actions/template-approval";

// Chave comeca com "templates": salvar/gerar link (que invalida ["templates"])
// tambem atualiza estas informacoes.
export const useGetApprovalInfo = (templateId: string | null) => {
  const query = useQuery({
    queryKey: ["templates", "approval", templateId],
    enabled: !!templateId,
    queryFn: async () => {
      const result = await getTemplateApprovalInfo(templateId as string);

      if (!("success" in result) || !result.success) {
        throw new Error("error" in result ? result.error : "Erro ao carregar aprovacao");
      }

      return result;
    },
  });

  return query;
};
