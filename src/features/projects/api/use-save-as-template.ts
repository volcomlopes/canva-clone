import { toast } from "sonner";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { genUploader } from "uploadthing/client";

import type { OurFileRouter } from "@/app/api/uploadthing/core";

const { uploadFiles } = genUploader<OurFileRouter>();

interface SaveTemplateArgs {
  mode: "create" | "update";
  name?: string;
  targetTemplateId?: string;
  thumbnailDataUrl?: string;
  // Laminas (multipagina), na ordem das paginas. [] = sem laminas.
  pageDataUrls?: string[];
  categoryId?: string | null;
  pagesLocked?: boolean;
  requiresApproval?: boolean;
}

const dataUrlToFile = async function (dataUrl: string, filename: string): Promise<File> {
  const response = await fetch(dataUrl);
  const blob = await response.blob();
  return new File([blob], filename, { type: blob.type });
};

// Sobe as laminas num envio so e devolve as URLs NA ORDEM das paginas.
// Tudo ou nada: se faltar alguma, devolve null.
const uploadPages = async function (dataUrls: string[]): Promise<string[] | null> {
  const stamp = Date.now();
  const files = await Promise.all(
    dataUrls.map((d, i) =>
      dataUrlToFile(d, `template-${stamp}-page-${String(i + 1).padStart(2, "0")}.jpg`)
    )
  );

  const result = await uploadFiles("templatePageUploader", { files });
  if (!result || result.length !== files.length) return null;

  // Ordena pelo nome do arquivo (page-01, page-02, ...), nao pela ordem de chegada
  const byName = new Map(result.map((r) => [r.name, r.url]));
  const urls = files.map((f) => byName.get(f.name));
  return urls.every((u): u is string => !!u) ? urls : null;
};

export const useSaveAsTemplate = (projectId: string) => {
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: async function (args: SaveTemplateArgs) {
      let thumbnailUrl: string | undefined;

      if (args.thumbnailDataUrl) {
        try {
          const file = await dataUrlToFile(
            args.thumbnailDataUrl,
            `template-${Date.now()}.png`
          );

          const uploadResult = await uploadFiles("templateThumbnailUploader", {
            files: [file],
          });

          if (uploadResult && uploadResult[0]) {
            thumbnailUrl = uploadResult[0].url;
          }
        } catch (error) {
          console.warn("Falha no upload do thumbnail:", error);
        }
      }

      // Laminas: undefined = nao mexe; [] = limpa; lista = substitui
      let pageThumbnails: string[] | undefined;
      let pagesFailed = false;
      if (args.pageDataUrls) {
        if (args.pageDataUrls.length === 0) {
          pageThumbnails = [];
        } else {
          try {
            const urls = await uploadPages(args.pageDataUrls);
            pageThumbnails = urls ?? [];
            pagesFailed = !urls;
          } catch (error) {
            console.warn("Falha no upload das laminas:", error);
            pageThumbnails = [];
            pagesFailed = true;
          }
        }
      }

      const response = await fetch(
        `/api/projects/${projectId}/save-as-template`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            mode: args.mode,
            name: args.name,
            targetTemplateId: args.targetTemplateId,
            thumbnailUrl: thumbnailUrl,
            categoryId: args.categoryId ?? null,
            pagesLocked: args.pagesLocked ?? false,
            requiresApproval: args.requiresApproval ?? false,
            pageThumbnails: pageThumbnails,
          }),
        }
      );

      if (!response.ok) {
        throw new Error("Failed to save as template");
      }

      const json = await response.json();
      return { ...json, pagesFailed };
    },
    onSuccess: async function (data) {
      const mode = data.mode || "create";
      if (mode === "update") {
        toast.success("Template atualizado!");
      } else {
        toast.success("Template salvo!");
      }

      if (data.pagesFailed) {
        toast.warning("Não foi possível gerar as imagens de todas as páginas. Ficou só a capa.");
      }

      await queryClient.invalidateQueries({ queryKey: ["templates"] });
      await queryClient.invalidateQueries({ queryKey: ["projects"] });
      await queryClient.refetchQueries({
        queryKey: ["project", { id: projectId }],
        exact: true,
      });
    },
    onError: function () {
      toast.error("Erro ao salvar template");
    },
  });

  return mutation;
};
