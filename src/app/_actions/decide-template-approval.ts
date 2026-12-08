"use server";

import { revalidatePath } from "next/cache";

import {
  decideApprovalByToken,
  type ApprovalDecisionInput,
  type ApprovalDecisionResult,
} from "@/lib/template-approval";

// ============================================
// Action PUBLICA (sem login) da pagina /aprovar/[token].
// Nao confia em nada do cliente: o token e a entrada sao validados no
// servidor em decideApprovalByToken (formato, existe, pending, nao usado,
// nao expirado; uso unico atomico). So afeta o template daquele token.
// ============================================
export async function decideTemplateApproval(
  token: string,
  input: ApprovalDecisionInput
): Promise<ApprovalDecisionResult> {
  const result = await decideApprovalByToken(token, input);

  if ("success" in result) {
    // Galeria reflete na hora (aprovado aparece pro vendedor)
    revalidatePath("/");
  }

  return result;
}
