import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { requestTemplateApproval } from "@/app/(brand)/_actions/template-approval";

// Gera (ou renova) o link de aprovacao. O link anterior ainda aberto e cancelado.
export const useRequestApproval = () => {
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: async (templateId: string) => {
      const result = await requestTemplateApproval(templateId);

      if (!("success" in result) || !result.success) {
        throw new Error("error" in result ? result.error : "Erro ao gerar o link");
      }

      return result;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["templates"] });
    },
    onError: (error: Error) => {
      toast.error(error.message || "Erro ao gerar o link");
    },
  });

  return mutation;
};
