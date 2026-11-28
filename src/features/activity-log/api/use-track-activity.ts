import { InferRequestType } from "hono";
import { useMutation } from "@tanstack/react-query";

import { client } from "@/lib/hono";

type RequestType = InferRequestType<
  (typeof client.api)["activity-log"]["track"]["$post"]
>["json"];

// Registro de atividade disparado pelo cliente (ex: download de arte).
// Falha silenciosa: um log nunca pode atrapalhar o usuario.
export const useTrackActivity = () => {
  const mutation = useMutation<void, Error, RequestType>({
    mutationFn: async (json) => {
      try {
        await client.api["activity-log"].track.$post({ json });
      } catch {
        // silencioso de proposito
      }
    },
  });

  return mutation;
};
