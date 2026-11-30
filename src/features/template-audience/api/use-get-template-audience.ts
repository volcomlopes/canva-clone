import { useQuery } from "@tanstack/react-query";

import { getTemplateAudience } from "@/app/(brand)/_actions/template-audience";

export const useGetTemplateAudience = (templateId: string | null) => {
  const query = useQuery({
    enabled: !!templateId,
    queryKey: ["template-audience", templateId],
    queryFn: async () => {
      const result = await getTemplateAudience(templateId as string);

      if (!("success" in result) || !result.success) {
        throw new Error("error" in result ? result.error : "Erro ao buscar publico");
      }

      return { unitIds: result.unitIds, regions: result.regions };
    },
  });

  return query;
};
