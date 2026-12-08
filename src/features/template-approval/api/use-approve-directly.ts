import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { approveTemplateDirectly } from "@/app/(brand)/_actions/template-approval";

// Admin aprova o template sem passar pelo aprovador externo.
// expected = status que o admin estava vendo; se mudou, a action recusa.
export const useApproveDirectly = () => {
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: async (input: { templateId: string; expected: "pending" | "rejected" }) => {
      const result = await approveTemplateDirectly(input.templateId, input.expected);

      if (!("success" in result) || !result.success) {
        throw new Error("error" in result ? result.error : "Erro ao aprovar");
      }

      return result;
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["templates"] });
      // So o template aprovado (badge do editor le o GET /:id dele)
      queryClient.invalidateQueries({ queryKey: ["project", { id: variables.templateId }] });
    },
    onError: (error: Error) => {
      toast.error(error.message || "Erro ao aprovar");
    },
  });

  return mutation;
};
