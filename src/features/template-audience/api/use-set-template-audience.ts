import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { setTemplateAudience } from "@/app/(brand)/_actions/template-audience";

export const useSetTemplateAudience = () => {
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: async (input: {
      templateId: string;
      unitIds: string[];
      regions: string[];
    }) => {
      const result = await setTemplateAudience(input.templateId, {
        unitIds: input.unitIds,
        regions: input.regions,
      });

      if (!("success" in result) || !result.success) {
        throw new Error("error" in result ? result.error : "Erro ao salvar publico");
      }

      return result;
    },
    onSuccess: (_data, input) => {
      toast.success("Público atualizado");
      queryClient.invalidateQueries({ queryKey: ["template-audience", input.templateId] });
      queryClient.invalidateQueries({ queryKey: ["templates"] });
    },
    onError: (error: Error) => {
      toast.error(error.message || "Erro ao salvar público");
    },
  });

  return mutation;
};
