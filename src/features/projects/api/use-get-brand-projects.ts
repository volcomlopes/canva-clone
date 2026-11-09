import { useQuery } from "@tanstack/react-query";

import { client } from "@/lib/hono";

export const useGetBrandProjects = (brandId: string | null) => {
  const query = useQuery({
    enabled: !!brandId,
    queryKey: ["brand-projects", brandId],
    queryFn: async () => {
      const response = await client.api.projects["by-brand"][":brandId"].$get({
        param: { brandId: brandId as string },
      });

      if (!response.ok) {
        throw new Error("Failed to fetch brand projects");
      }

      const { data } = await response.json();
      return data;
    },
  });

  return query;
};