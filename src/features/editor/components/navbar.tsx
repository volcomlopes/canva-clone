"use client";

import { useState } from "react";
import { toast } from "sonner";
import { CiFileOn } from "react-icons/ci";
import { BsCloudCheck, BsCloudSlash } from "react-icons/bs";
import { useFilePicker } from "use-file-picker";
import { useMutationState } from "@tanstack/react-query";
import {
  ChevronDown,
  Download,
  Loader,
  MousePointerClick,
  Redo2,
  Undo2,
  BookmarkPlus,
  RefreshCw,
  Plus,
} from "lucide-react";

import { UserButton } from "@/features/auth/components/user-button";

import { ActiveTool, Editor } from "@/features/editor/types";
import { Logo } from "@/features/editor/components/logo";

import { useSaveAsTemplate } from "@/features/projects/api/use-save-as-template";
import { useGetProject } from "@/features/projects/api/use-get-project";
import { useGetBrandSettings } from "@/features/brand-settings/api/use-get-brand-settings";
import { useGetTemplateCategories } from "@/features/template-categories/api/use-get-template-categories";
import { useTrackActivity } from "@/features/activity-log/api/use-track-activity";
import { useRequestApproval } from "@/features/template-approval/api/use-request-approval";
import { ApprovalLinkModal, type ApprovalTemplate } from "@/features/template-approval/components/approval-link-modal";
import { EditorApprovalBadge } from "@/features/template-approval/components/editor-approval-badge";
import { useApproveDirectly } from "@/features/template-approval/api/use-approve-directly";
import { useEditorApproval } from "@/features/template-approval/hooks/use-editor-approval";

import { cn } from "@/lib/utils";
import { Hint } from "@/components/hint";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectTrigger,
  SelectContent,
  SelectItem,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const NO_CATEGORY = "__none__";

interface NavbarProps {
  id: string;
  editor: Editor | undefined;
  activeTool: ActiveTool;
  onChangeActiveTool: (tool: ActiveTool) => void;
};

type ModalView = "choice" | "name";

// O que fazer com a APROVACAO do template vinculado ao atualizar
type ApprovalAction = "keep" | "resubmit" | "direct";

export const Navbar = ({
  id,
  editor,
  activeTool,
  onChangeActiveTool,
}: NavbarProps) => {
  const { mutate: trackActivity } = useTrackActivity();

  // Roda o export e SO DEPOIS de concluir registra o download (sem bloquear)
  const handleExport = async (
    format: "png" | "jpg" | "svg" | "pdf-screen" | "pdf-print",
    run: () => void | Promise<void>,
  ) => {
    if (!editor) return;
    await run();
    trackActivity({ action: "art.downloaded", projectId: id, format });
  };

  const [modalOpen, setModalOpen] = useState(false);
  const [modalView, setModalView] = useState("choice" as ModalView);
  const [templateName, setTemplateName] = useState("");
  const [selectedCategory, setSelectedCategory] = useState(NO_CATEGORY);
  const [pagesLocked, setPagesLocked] = useState(false);
  const [requiresApproval, setRequiresApproval] = useState(false);
  const [approvalTemplate, setApprovalTemplate] = useState<ApprovalTemplate | null>(null);
  const requestApproval = useRequestApproval();
  const approveDirectly = useApproveDirectly();
  const [approvalAction, setApprovalAction] = useState("keep" as ApprovalAction);
  const [directConfirmed, setDirectConfirmed] = useState(false);

  const { data: project } = useGetProject(id);
  const { data: brandSettings } = useGetBrandSettings();
  const { data: categories } = useGetTemplateCategories();

  const projectAny = project as any;
  const childTemplateId: string | null = projectAny?.templateChildId || null;
  const sourceTemplateId: string | null = projectAny?.sourceTemplateId || null;

  const { data: sourceTemplate } = useGetProject(sourceTemplateId || "");
  const sourceTemplateAny = sourceTemplate as any;
  const sourceVisibility: string | null = sourceTemplateAny?.templateVisibility || null;
  const sourceOwnerId: string | null = sourceTemplateAny?.userId || null;

  const userRole = brandSettings?.userRole;
  // @ts-ignore - userId existe no endpoint
  const currentUserId = brandSettings?.userId;
  const isAdmin = userRole === "brand_admin" || userRole === "super_admin";
  const pageCount = editor?.getPages().length || 1;
  const isMultiPage = pageCount > 1;

  const canUpdateLinkedTemplate = (() => {
    if (childTemplateId) return true;
    if (!sourceTemplateId) return false;
    if (!sourceVisibility) return false;
    if (sourceVisibility === "official") {
      return isAdmin;
    }
    if (sourceVisibility === "personal") {
      return sourceOwnerId === currentUserId;
    }
    return false;
  })();

  const linkedTemplateId = childTemplateId || sourceTemplateId;
  const hasLinkedTemplate = !!linkedTemplateId;

  // Status de aprovacao do template vinculado (mesma fonte da pilula da barra)
  const editorApproval = useEditorApproval(projectAny, isAdmin);
  const linkedApprovalStatus =
    isAdmin &&
    canUpdateLinkedTemplate &&
    !!linkedTemplateId &&
    editorApproval.target?.id === linkedTemplateId &&
    (editorApproval.status === "pending" || editorApproval.status === "rejected")
      ? (editorApproval.status as "pending" | "rejected")
      : null;
  const linkedTemplateName = editorApproval.target?.name || "template vinculado";
  const blockedByConfirmation = approvalAction === "direct" && !directConfirmed;

  const data = useMutationState({
    filters: {
      mutationKey: ["project", { id }],
      exact: true,
    },
    select: (mutation) => mutation.state.status,
  });

  const currentStatus = data[data.length - 1];
  const isError = currentStatus === "error";
  const isPending = currentStatus === "pending";

  const saveAsTemplate = useSaveAsTemplate(id);
  // Captura das imagens (capa + laminas) roda ANTES da mutation e pode levar
  // alguns segundos em carrossel: trava os botoes nesse intervalo tambem
  const [isCapturing, setIsCapturing] = useState(false);
  const isSaving = isCapturing || saveAsTemplate.isPending;

  const { openFilePicker } = useFilePicker({
    accept: ".json",
    onFilesSuccessfullySelected: ({ plainFiles }: any) => {
      if (plainFiles && plainFiles.length > 0) {
        const file = plainFiles[0];
        const reader = new FileReader();
        reader.readAsText(file, "UTF-8");
        reader.onload = () => {
          editor?.loadJson(reader.result as string);
        };
      }
    },
  });

  const openTemplateModal = () => {
    if (!canUpdateLinkedTemplate) {
      setModalView("name");
      if (hasLinkedTemplate) {
        const baseName = project?.name || "Sem nome";
        setTemplateName(`${baseName} 2`);
      } else {
        setTemplateName("");
      }
      setSelectedCategory(NO_CATEGORY);
      setModalOpen(true);
      return;
    }

    setModalView("choice");
    setModalOpen(true);
  };

  // Laminas ANTES da capa: generatePageThumbnails so termina depois de
  // devolver o canvas a pagina do usuario, entao a capa nao disputa o canvas
  const captureImages = async () => {
    setIsCapturing(true);
    try {
      const pageDataUrls = (await editor?.generatePageThumbnails()) ?? [];
      const thumbnailDataUrl = await editor?.generateCoverThumbnail();
      return { pageDataUrls, thumbnailDataUrl };
    } finally {
      setIsCapturing(false);
    }
  };

  const handleUpdateExisting = async () => {
    if (isSaving || blockedByConfirmation) return;
    // Congela a escolha: o modal fecha e reseta o estado no sucesso
    const action = linkedApprovalStatus ? approvalAction : "keep";
    const expected = linkedApprovalStatus;
    const targetId = linkedTemplateId;
    const targetName = linkedTemplateName;
    const { pageDataUrls, thumbnailDataUrl } = await captureImages();

    saveAsTemplate.mutate(
      {
        mode: "update",
        targetTemplateId: linkedTemplateId || undefined,
        thumbnailDataUrl: thumbnailDataUrl,
        pageDataUrls: pageDataUrls,
      },
      {
        onSuccess: () => {
          handleCloseModal();
          if (!targetId || !expected) return;

          if (action === "resubmit") {
            // Link novo (o anterior ainda aberto e cancelado) e ja mostra pra copiar
            requestApproval.mutate(targetId, {
              onSuccess: () => setApprovalTemplate({ id: targetId, name: targetName }),
              onError: () =>
                toast.error(
                  "Template atualizado, mas o link não foi gerado. Gere pelo menu do template na galeria."
                ),
            });
          } else if (action === "direct") {
            approveDirectly.mutate(
              { templateId: targetId, expected },
              {
                onSuccess: () => toast.success("Template atualizado e aprovado. Já está liberado para os vendedores."),
                onError: () =>
                  toast.error("Template atualizado, mas não foi aprovado. Confira o status na galeria."),
              }
            );
          }
        },
      }
    );
  };

  const handleGoToCreateNew = () => {
    const baseName = project?.name || "Sem nome";
    setTemplateName(`${baseName} 2`);
    setSelectedCategory(NO_CATEGORY);
    setModalView("name");
  };

  const handleConfirmCreate = async () => {
    const trimmed = templateName.trim();
    if (!trimmed || isSaving) return;

    const { pageDataUrls, thumbnailDataUrl } = await captureImages();
    const categoryId =
      selectedCategory === NO_CATEGORY ? null : selectedCategory;
    const wantsApproval = isAdmin && requiresApproval;

    saveAsTemplate.mutate(
      {
        mode: "create",
        name: trimmed,
        thumbnailDataUrl: thumbnailDataUrl,
        pageDataUrls: pageDataUrls,
        categoryId: categoryId,
        pagesLocked: pagesLocked,
        requiresApproval: wantsApproval,
      },
      {
        onSuccess: (response) => {
          setModalOpen(false);
          setTemplateName("");
          setSelectedCategory(NO_CATEGORY);
          setRequiresApproval(false);

          // Nasceu aguardando aprovacao: gera o link e ja mostra pra copiar
          const created = response?.data;
          if (wantsApproval && created?.approvalStatus === "pending") {
            requestApproval.mutate(created.id, {
              onSuccess: () => setApprovalTemplate({ id: created.id, name: created.name }),
              onError: () =>
                toast.error(
                  "Template salvo, mas o link não foi gerado. Gere pelo menu do template na galeria."
                ),
            });
          }
        },
      }
    );
  };

  const handleCloseModal = () => {
    setModalOpen(false);
    setTemplateName("");
    setSelectedCategory(NO_CATEGORY);
    setPagesLocked(false);
    setRequiresApproval(false);
    setApprovalAction("keep");
    setDirectConfirmed(false);
    setModalView("choice");
  };

  const updateButtonLabel = childTemplateId
    ? "Atualizar template gerado deste projeto"
    : "Atualizar template de origem";

  const updateButtonDescription = childTemplateId
    ? "Substitui o template que voce salvou a partir deste projeto."
    : "Substitui o template original que deu origem a este projeto.";

  return (
    <>
      <Dialog open={modalOpen} onOpenChange={handleCloseModal}>
        <DialogContent>
          {modalView === "choice" && (
            <>
              <DialogHeader>
                <DialogTitle>Salvar template</DialogTitle>
                <DialogDescription>
                  Este projeto ja esta vinculado a um template. O que voce quer fazer?
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-3 py-2">
                {linkedApprovalStatus && (
                  <div
                    className={cn(
                      "rounded-lg border p-3 space-y-2",
                      linkedApprovalStatus === "rejected"
                        ? "border-red-200 bg-red-50/60"
                        : "border-amber-200 bg-amber-50/60"
                    )}
                  >
                    <div>
                      <p className="text-sm font-medium text-slate-900">
                        {linkedApprovalStatus === "rejected"
                          ? "O template vinculado foi reprovado"
                          : "O template vinculado está aguardando aprovação"}
                      </p>
                      <p className="text-xs text-slate-600 mt-0.5">
                        Estas opções valem para o TEMPLATE{" "}
                        <strong className="font-medium">{linkedTemplateName}</strong>, não para
                        este projeto. Escolha antes de clicar em atualizar.
                      </p>
                    </div>

                    <div className="space-y-1.5" role="radiogroup">
                      <label className="flex items-start gap-2 cursor-pointer">
                        <input
                          type="radio"
                          name="approval-action"
                          checked={approvalAction === "keep"}
                          onChange={() => setApprovalAction("keep")}
                          disabled={isSaving}
                          className="mt-0.5 size-4 cursor-pointer"
                        />
                        <span className="text-sm text-slate-800">
                          Só atualizar
                          <span className="block text-xs text-slate-500">
                            {linkedApprovalStatus === "rejected"
                              ? "Continua reprovado e escondido dos vendedores."
                              : "Continua aguardando; o link atual segue valendo."}
                          </span>
                        </span>
                      </label>

                      <label className="flex items-start gap-2 cursor-pointer">
                        <input
                          type="radio"
                          name="approval-action"
                          checked={approvalAction === "resubmit"}
                          onChange={() => setApprovalAction("resubmit")}
                          disabled={isSaving}
                          className="mt-0.5 size-4 cursor-pointer"
                        />
                        <span className="text-sm text-slate-800">
                          {linkedApprovalStatus === "rejected"
                            ? "Atualizar e reenviar para aprovação"
                            : "Atualizar e gerar um novo link de aprovação"}
                          <span className="block text-xs text-slate-500">
                            {linkedApprovalStatus === "rejected"
                              ? "Volta a aguardar aprovação e gera um link novo para enviar."
                              : "O link atual deixa de funcionar; envie o novo a quem vai aprovar."}
                          </span>
                        </span>
                      </label>

                      <label className="flex items-start gap-2 cursor-pointer">
                        <input
                          type="radio"
                          name="approval-action"
                          checked={approvalAction === "direct"}
                          onChange={() => setApprovalAction("direct")}
                          disabled={isSaving}
                          className="mt-0.5 size-4 cursor-pointer"
                        />
                        <span className="text-xs text-slate-600">
                          Atualizar e aprovar diretamente
                          <span className="block text-slate-500">
                            Publica para os vendedores sem passar pelo aprovador.
                          </span>
                        </span>
                      </label>

                      {approvalAction === "direct" && (
                        <label className="ml-6 flex items-start gap-2 rounded-md border border-slate-200 bg-white p-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={directConfirmed}
                            onChange={(e) => setDirectConfirmed(e.target.checked)}
                            disabled={isSaving}
                            className="mt-0.5 size-4 cursor-pointer"
                          />
                          <span className="text-xs text-slate-700">
                            Confirmo que estou publicando sem aprovação de terceiros. Fica
                            registrado no histórico com o meu nome.
                          </span>
                        </label>
                      )}
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleUpdateExisting}
                  disabled={isSaving || blockedByConfirmation}
                  className="w-full text-left bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg p-4 transition-colors disabled:opacity-50"
                >
                  <div className="flex items-start gap-3">
                    <div className="p-2 bg-blue-600 rounded-md">
                      <RefreshCw className="size-4 text-white" />
                    </div>
                    <div>
                      <p className="font-semibold text-sm text-slate-900">
                        {updateButtonLabel}
                      </p>
                      <p className="text-xs text-slate-600 mt-1">
                        {updateButtonDescription}
                      </p>
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={handleGoToCreateNew}
                  disabled={isSaving}
                  className="w-full text-left bg-white hover:bg-slate-50 border border-slate-200 rounded-lg p-4 transition-colors disabled:opacity-50"
                >
                  <div className="flex items-start gap-3">
                    <div className="p-2 bg-slate-100 rounded-md">
                      <Plus className="size-4 text-slate-700" />
                    </div>
                    <div>
                      <p className="font-semibold text-sm text-slate-900">
                        Criar como NOVO template
                      </p>
                      <p className="text-xs text-slate-600 mt-1">
                        Gera outro template com nome diferente. Util pra criar variacoes.
                      </p>
                    </div>
                  </div>
                </button>
              </div>

              <DialogFooter>
                <Button variant="outline" onClick={handleCloseModal}>
                  Cancelar
                </Button>
              </DialogFooter>
            </>
          )}

          {modalView === "name" && (
            <>
              <DialogHeader>
                <DialogTitle>
                  {hasLinkedTemplate ? "Salvar como novo template" : "Salvar como template"}
                </DialogTitle>
                <DialogDescription>
                  Esse template ficara disponivel na galeria.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-4">
                <div className="space-y-2">
                  <label htmlFor="template-name" className="text-sm font-medium">
                    Nome do template
                  </label>
                  <Input
                    id="template-name"
                    value={templateName}
                    onChange={(e) => setTemplateName(e.target.value)}
                    placeholder="Ex: Promo Acai Janeiro"
                    autoFocus
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && templateName.trim()) {
                        handleConfirmCreate();
                      }
                    }}
                    maxLength={100}
                  />
                  <p className="text-xs text-muted-foreground">
                    {templateName.length}/100 caracteres
                  </p>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium">
                    Pasta
                  </label>
                  <Select
                    value={selectedCategory}
                    onValueChange={setSelectedCategory}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Sem categoria" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NO_CATEGORY}>Sem categoria</SelectItem>
                      {categories?.map((cat) => (
                        <SelectItem key={cat.id} value={cat.id}>
                          {cat.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    Escolha onde o template ficara guardado.
                  </p>
                </div>

                {isMultiPage && isAdmin && (
                  <div className="flex items-start gap-3 rounded-lg border border-slate-200 p-3">
                    <input
                      type="checkbox"
                      id="pages-locked"
                      checked={pagesLocked}
                      onChange={(e) => setPagesLocked(e.target.checked)}
                      className="mt-0.5 size-4 cursor-pointer"
                    />
                    <label htmlFor="pages-locked" className="cursor-pointer">
                      <p className="text-sm font-medium text-slate-900">
                        Bloquear estrutura de paginas
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Impede adicionar, remover, duplicar ou reordenar paginas
                        ao editar este template. O conteudo editavel continua livre.
                      </p>
                    </label>
                  </div>
                )}

                {isAdmin && (
                  <div className="flex items-start gap-3 rounded-lg border border-slate-200 p-3">
                    <input
                      type="checkbox"
                      id="requires-approval"
                      checked={requiresApproval}
                      onChange={(e) => setRequiresApproval(e.target.checked)}
                      className="mt-0.5 size-4 cursor-pointer"
                    />
                    <label htmlFor="requires-approval" className="cursor-pointer">
                      <p className="text-sm font-medium text-slate-900">
                        Esta arte precisa de aprovação antes de ser publicada
                      </p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        O template fica escondido dos vendedores até ser aprovado. Você
                        recebe um link para enviar a quem vai aprovar (não precisa de login).
                      </p>
                    </label>
                  </div>
                )}
              </div>

              <DialogFooter>
                {canUpdateLinkedTemplate && (
                  <Button
                    variant="ghost"
                    onClick={() => setModalView("choice")}
                    disabled={isSaving}
                  >
                    Voltar
                  </Button>
                )}
                <Button
                  variant="outline"
                  onClick={handleCloseModal}
                  disabled={isSaving}
                >
                  Cancelar
                </Button>
                <Button
                  onClick={handleConfirmCreate}
                  disabled={!templateName.trim() || isSaving}
                >
                  {isSaving ? (
                    <>
                      <Loader className="size-4 mr-2 animate-spin" />
                      Salvando...
                    </>
                  ) : (
                    "Salvar Template"
                  )}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <ApprovalLinkModal
        template={approvalTemplate}
        onClose={() => setApprovalTemplate(null)}
      />

      <nav className="w-full flex items-center p-4 h-[68px] shrink-0 gap-x-8 border-b lg:pl-[34px]">
        <Logo />
        <div className="w-full flex items-center gap-x-1 h-full">
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
              <Button size="sm" variant="ghost">
                File
                <ChevronDown className="size-4 ml-2" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="min-w-60">
              <DropdownMenuItem
                onClick={() => openFilePicker()}
                className="flex items-center gap-x-2"
              >
                <CiFileOn className="size-8" />
                <div>
                  <p>Open</p>
                  <p className="text-xs text-muted-foreground">
                    Open a JSON file
                  </p>
                </div>
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={openTemplateModal}
                className="flex items-center gap-x-2"
              >
                <BookmarkPlus className="size-8" />
                <div>
                  <p>Salvar como Template</p>
                  <p className="text-xs text-muted-foreground">
                    Salva como template
                  </p>
                </div>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Separator orientation="vertical" className="mx-2" />
          <Hint label="Select" side="bottom" sideOffset={10}>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => onChangeActiveTool("select")}
              className={cn(activeTool === "select" && "bg-gray-100")}
            >
              <MousePointerClick className="size-4" />
            </Button>
          </Hint>
          <Hint label="Undo" side="bottom" sideOffset={10}>
            <Button
              disabled={!editor?.canUndo()}
              variant="ghost"
              size="icon"
              onClick={() => editor?.onUndo()}
            >
              <Undo2 className="size-4" />
            </Button>
          </Hint>
          <Hint label="Redo" side="bottom" sideOffset={10}>
            <Button
              disabled={!editor?.canRedo()}
              variant="ghost"
              size="icon"
              onClick={() => editor?.onRedo()}
            >
              <Redo2 className="size-4" />
            </Button>
          </Hint>
          <Separator orientation="vertical" className="mx-2" />
          {isPending && (
            <div className="flex items-center gap-x-2">
              <Loader className="size-4 animate-spin text-muted-foreground" />
              <div className="text-xs text-muted-foreground">
                Saving...
              </div>
            </div>
          )}
          {!isPending && isError && (
            <div className="flex items-center gap-x-2">
              <BsCloudSlash className="size-[20px] text-muted-foreground" />
              <div className="text-xs text-muted-foreground">
                Failed to save
              </div>
            </div>
          )}
          {!isPending && !isError && (
            <div className="flex items-center gap-x-2">
              <BsCloudCheck className="size-[20px] text-muted-foreground" />
              <div className="text-xs text-muted-foreground">
                Saved
              </div>
            </div>
          )}
          <div className="ml-auto flex items-center gap-x-4">
            <EditorApprovalBadge project={projectAny} isAdmin={isAdmin} />
            <Hint
              label={canUpdateLinkedTemplate ? "Atualizar/Criar Template" : "Salvar como Template"}
              side="bottom"
              sideOffset={10}
            >
              <Button
                variant="outline"
                size="sm"
                onClick={openTemplateModal}
                disabled={isSaving}
              >
                {isSaving ? (
                  <Loader className="size-4 mr-2 animate-spin" />
                ) : canUpdateLinkedTemplate ? (
                  <RefreshCw className="size-4 mr-2" />
                ) : (
                  <BookmarkPlus className="size-4 mr-2" />
                )}
                {canUpdateLinkedTemplate ? "Atualizar Template" : "Salvar Template"}
              </Button>
            </Hint>
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <Button size="sm" variant="ghost">
                  Export
                  <Download className="size-4 ml-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-60">
                <DropdownMenuItem
                  className="flex items-center gap-x-2"
                  onClick={() => editor?.saveJson()}
                >
                  <CiFileOn className="size-8" />
                  <div>
                    <p>JSON</p>
                    <p className="text-xs text-muted-foreground">
                      Save for later editing
                    </p>
                  </div>
                </DropdownMenuItem>
                <DropdownMenuItem
                  className="flex items-center gap-x-2"
                  onClick={() => handleExport("png", () => editor?.savePng())}
                >
                  <CiFileOn className="size-8" />
                  <div>
                    <p>PNG</p>
                    <p className="text-xs text-muted-foreground">
                      Best for sharing on the web
                    </p>
                  </div>
                </DropdownMenuItem>
                <DropdownMenuItem
                  className="flex items-center gap-x-2"
                  onClick={() => handleExport("jpg", () => editor?.saveJpg())}
                >
                  <CiFileOn className="size-8" />
                  <div>
                    <p>JPG</p>
                    <p className="text-xs text-muted-foreground">
                      Best for printing
                    </p>
                  </div>
                </DropdownMenuItem>
                <DropdownMenuItem
                  className="flex items-center gap-x-2"
                  onClick={() => handleExport("svg", () => editor?.saveSvg())}
                >
                  <CiFileOn className="size-8" />
                  <div>
                    <p>SVG</p>
                    <p className="text-xs text-muted-foreground">
                      Best for editing in vector software
                    </p>
                  </div>
                </DropdownMenuItem>
                <DropdownMenuItem
                  className="flex items-center gap-x-2"
                  onClick={() => handleExport("pdf-screen", () => editor?.savePdf("screen"))}
                >
                  <CiFileOn className="size-8" />
                  <div>
                    <p>PDF (Tela)</p>
                    <p className="text-xs text-muted-foreground">
                      72dpi - leve, para visualizar
                    </p>
                  </div>
                </DropdownMenuItem>
                <DropdownMenuItem
                  className="flex items-center gap-x-2"
                  onClick={() => handleExport("pdf-print", () => editor?.savePdf("print"))}
                >
                  <CiFileOn className="size-8" />
                  <div>
                    <p>PDF (Impressao)</p>
                    <p className="text-xs text-muted-foreground">
                      300dpi - pesado, para grafica
                    </p>
                  </div>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <UserButton />
          </div>
        </div>
      </nav>
    </>
  );
};