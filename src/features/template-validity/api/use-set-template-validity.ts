import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { setTemplateValidity } from "@/app/(brand)/_actions/template-validity";

export const useSetTemplateValidity = () => {
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: async (input: {
      templateId: string;
      availableFrom: string | null;
      availableUntil: string | null;
    }) => {
      const result = await setTemplateValidity(input.templateId, {
        availableFrom: input.availableFrom,
        availableUntil: input.availableUntil,
      });

      if (!("success" in result) || !result.success) {
        throw new Error("error" in result ? result.error : "Erro ao salvar validade");
      }

      return result;
    },
    onSuccess: () => {
      toast.success("Validade atualizada");
      queryClient.invalidateQueries({ queryKey: ["templates"] });
    },
    onError: (error: Error) => {
      toast.error(error.message || "Erro ao salvar validade");
    },
  });

  return mutation;
};
