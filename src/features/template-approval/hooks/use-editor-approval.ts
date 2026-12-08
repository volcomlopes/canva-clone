import { useGetProject } from "@/features/projects/api/use-get-project";
import { useGetApprovalInfo } from "@/features/template-approval/api/use-get-approval-info";
import {
  getLinkedTemplateId,
  pickApprovalTarget,
} from "@/features/template-approval/lib/approval-display";

/**
 * Status de aprovacao do template ligado ao que esta aberto no editor.
 *
 * Dados (sem rota/action nova):
 * - status: GET /:id do template vinculado (devolve a linha inteira,
 *   com approvalStatus). Mesma query/cache que o navbar ja usa para o
 *   template de origem.
 * - quem/quando/motivo: getTemplateApprovalInfo (action da fase de
 *   aprovacao; exige admin da marca + template oficial). So e chamada
 *   quando o usuario e admin E o template tem status.
 *
 * Retorna target = null quando nao ha aviso (projeto sem template, template
 * pessoal, sem status, ou usuario nao-admin).
 */
export const useEditorApproval = (
  project: Parameters<typeof pickApprovalTarget>[0],
  isAdmin: boolean
) => {
  const linkedId = getLinkedTemplateId(project);
  const { data: linkedTemplate } = useGetProject(isAdmin && linkedId ? linkedId : "");

  const target = isAdmin ? pickApprovalTarget(project, linkedTemplate as any) : null;

  const { data: info, isLoading: infoLoading } = useGetApprovalInfo(target?.id ?? null);

  return {
    target,
    // Status "oficial" vem da action quando ja carregou (mesma fonte do modal
    // da galeria); antes disso, o do GET /:id
    status: info?.approvalStatus ?? target?.status ?? null,
    info,
    infoLoading,
  };
};
