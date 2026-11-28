import { useQuery } from "@tanstack/react-query";

import { client } from "@/lib/hono";

interface UseGetActivityLogOptions {
  // brandId explicito (so tem efeito para super_admin; o servidor ignora para os demais)
  brandId?: string | null;
  enabled?: boolean;
}

export const useGetActivityLog = ({
  brandId,
  enabled = true,
}: UseGetActivityLogOptions = {}) => {
  const query = useQuery({
    enabled,
    queryKey: ["activity-log", brandId ?? null],
    queryFn: async () => {
      const response = await client.api["activity-log"].$get({
        query: brandId ? { brandId } : {},
      });

      if (!response.ok) {
        throw new Error("Failed to fetch activity log");
      }

      const { data } = await response.json();
      return data;
    },
  });

  return query;
};
