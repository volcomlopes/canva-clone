"use client";

import Link from "next/link";
import { Loader, TriangleAlert } from "lucide-react";

import { useGetProject } from "@/features/projects/api/use-get-project";

import { Editor } from "@/features/editor/components/editor";
import { EditorImpersonationBanner } from "@/features/editor/components/editor-impersonation-banner";
import { Button } from "@/components/ui/button";

interface EditorProjectIdPageProps {
  params: {
    projectId: string;
  };
};

const EditorProjectIdPage = ({
  params,
}: EditorProjectIdPageProps) => {
  const {
    data,
    isLoading,
    isError
  } = useGetProject(params.projectId);

  // Erro primeiro: com erro, data fica vazio e o loader prenderia a tela
  // num spinner infinito (projeto inexistente ou sem permissao)
  if (isError) {
    return (
      <div className="h-full flex flex-col gap-y-5 items-center justify-center">
        <TriangleAlert className="size-6 text-muted-foreground" />
        <p className="text-muted-foreground text-sm">
          Failed to fetch project
        </p>
        <Button asChild variant="secondary">
          <Link href="/">
            Back to Home
          </Link>
        </Button>
      </div>
    );
  }

  if (isLoading || !data) {
    return (
      <div className="h-full flex flex-col items-center justify-center">
        <Loader className="size-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col">
      <EditorImpersonationBanner />
      <div className="flex-1 min-h-0">
        <Editor initialData={data} />
      </div>
    </div>
  );
};

export default EditorProjectIdPage;