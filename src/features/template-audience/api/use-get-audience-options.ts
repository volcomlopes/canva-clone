import { useQuery } from "@tanstack/react-query";

import { getAudienceOptions } from "@/app/(brand)/_actions/template-audience";

export const useGetAudienceOptions = (enabled: boolean) => {
  const query = useQuery({
    enabled,
    queryKey: ["audience-options"],
    queryFn: async () => {
      const result = await getAudienceOptions();

      if (!("success" in result) || !result.success) {
        throw new Error("error" in result ? result.error : "Erro ao buscar unidades");
      }

      return { units: result.units, regions: result.regions };
    },
  });

  return query;
};
