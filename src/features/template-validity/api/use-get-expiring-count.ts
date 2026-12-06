import { useQuery } from "@tanstack/react-query";

import { getExpiringTemplatesCount } from "@/app/(brand)/_actions/template-validity";

// Chave comeca com "templates": salvar validade (que invalida ["templates"])
// tambem atualiza o contador.
export const useGetExpiringCount = (enabled: boolean) => {
  const query = useQuery({
    queryKey: ["templates", "expiring-count"],
    enabled,
    queryFn: async () => {
      const result = await getExpiringTemplatesCount();

      if (!("success" in result) || !result.success) {
        throw new Error("error" in result ? result.error : "Erro ao contar templates");
      }

      return result.count;
    },
  });

  return query;
};
