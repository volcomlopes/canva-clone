"use client";

/* eslint-disable @next/next/no-img-element */
// <img> puro de proposito: next/image passaria as imagens pelo otimizador
// (/_next/image) e exigiria liberar os dominios; aqui queremos so exibir,
// com referrerPolicy="no-referrer" (o token nao vaza no Referer).

import { useEffect, useRef, useState, useTransition } from "react";
import {
  CheckIcon,
  XIcon,
  ArrowDownIcon,
  Loader2Icon,
  CheckCircle2Icon,
  XCircleIcon,
  ImageOffIcon,
} from "lucide-react";

import type { PublicApproval } from "@/lib/template-approval";
import { decideTemplateApproval } from "@/app/_actions/decide-template-approval";

import { ApprovalUnavailable } from "./approval-unavailable";

type OkApproval = Extract<PublicApproval, { state: "ok" }>;

interface ApprovalViewProps {
  token: string;
  approval: OkApproval;
}

type Step = "idle" | "confirm-approve" | "reject";

// Texto legivel sobre a cor da marca (preto ou branco, por luminancia)
function textOnColor(hex: string): string {
  let h = hex.replace("#", "");
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.6 ? "#0F172A" : "#FFFFFF";
}

function formatDateTimeBr(iso: string) {
  const d = new Date(iso);
  const date = d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
  const time = d.toLocaleTimeString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    hour: "2-digit",
    minute: "2-digit",
  });
  return `${date} às ${time}`;
}

const BrandHeader = ({ approval }: { approval: OkApproval }) => (
  <>
    <div className="h-1.5" style={{ backgroundColor: approval.brandColor }} />
    <header className="bg-white border-b border-slate-200">
      <div className="mx-auto max-w-5xl px-4 sm:px-6 py-3.5 flex items-center gap-3">
        {approval.brandLogoUrl ? (
          <img
            src={approval.brandLogoUrl}
            alt={approval.brandName}
            referrerPolicy="no-referrer"
            className="h-9 w-auto max-w-[140px] object-contain"
          />
        ) : (
          <div
            className="size-9 rounded-lg flex items-center justify-center font-semibold"
            style={{
              backgroundColor: approval.brandColor,
              color: textOnColor(approval.brandColor),
            }}
          >
            {approval.brandName.charAt(0).toUpperCase()}
          </div>
        )}
        <div className="min-w-0 leading-tight">
          <p className="text-sm font-semibold text-slate-900 truncate">{approval.brandName}</p>
          <p className="text-xs text-slate-500">Aprovação de arte</p>
        </div>
      </div>
    </header>
  </>
);

export const ApprovalView = ({ token, approval }: ApprovalViewProps) => {
  const [step, setStep] = useState<Step>("idle");
  const [name, setName] = useState("");
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<null | { decision: "approved" | "rejected"; name: string }>(
    null
  );
  const [unavailable, setUnavailable] = useState(false);
  const [isPending, startTransition] = useTransition();

  const nameRef = useRef<HTMLInputElement>(null);
  const commentRef = useRef<HTMLTextAreaElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [panelVisible, setPanelVisible] = useState(true);

  const total = approval.images.length;
  const ratio = approval.width / approval.height;

  // Celular: botao flutuante "Registrar decisao" enquanto o painel nao aparece
  useEffect(() => {
    const el = panelRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      ([entry]) => setPanelVisible(entry.isIntersecting),
      { threshold: 0.15 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [done, unavailable]);

  useEffect(() => {
    if (step === "reject") commentRef.current?.focus();
  }, [step]);

  const nameOk = name.trim().length >= 2;

  const requireName = () => {
    if (nameOk) return true;
    setError("Informe seu nome para registrar a decisão.");
    nameRef.current?.focus();
    return false;
  };

  const submit = (decision: "approve" | "reject") => {
    setError(null);
    if (!requireName()) return;
    if (decision === "reject" && comment.trim().length === 0) {
      setError("Conte o que precisa mudar na arte.");
      commentRef.current?.focus();
      return;
    }

    startTransition(async () => {
      try {
        const result = await decideTemplateApproval(token, {
          decision,
          approverName: name,
          comment: decision === "reject" ? comment : undefined,
        });

        if ("success" in result) {
          setDone({ decision: result.decision, name: name.trim() });
          window.scrollTo({ top: 0 });
          return;
        }

        if (result.code === "unavailable") {
          setUnavailable(true);
          return;
        }

        setError(result.error);
      } catch {
        setError("Não foi possível registrar agora. Verifique sua conexão e tente de novo.");
      }
    });
  };

  if (unavailable) return <ApprovalUnavailable />;

  // ========== Confirmacao ==========
  if (done) {
    const approved = done.decision === "approved";
    const firstName = done.name.split(/\s+/)[0];
    return (
      <main className="min-h-screen bg-slate-50">
        <BrandHeader approval={approval} />
        <div className="mx-auto max-w-md px-6 py-16 text-center">
          <div
            className={`mx-auto mb-5 size-16 rounded-full flex items-center justify-center ${
              approved ? "bg-emerald-100" : "bg-red-100"
            }`}
          >
            {approved ? (
              <CheckCircle2Icon className="size-8 text-emerald-600" />
            ) : (
              <XCircleIcon className="size-8 text-red-600" />
            )}
          </div>
          <h1 className="text-2xl font-semibold text-slate-900">Obrigado, {firstName}!</h1>
          <p className="mt-2 text-slate-600">
            {approved
              ? "Sua aprovação foi registrada. A arte já está liberada para uso."
              : "Sua reprovação foi registrada e o seu comentário foi enviado para o time ajustar a arte."}
          </p>
          <p className="mt-1 text-sm text-slate-500 truncate">“{approval.templateName}”</p>
          <p className="mt-8 text-xs text-slate-400">
            Você já pode fechar esta página. Este link não pode mais ser usado.
          </p>
        </div>
      </main>
    );
  }

  // ========== Revisao + decisao ==========
  return (
    <main className="min-h-screen bg-slate-50 pb-24 lg:pb-10">
      <BrandHeader approval={approval} />

      <div className="mx-auto max-w-5xl px-4 sm:px-6 py-6 lg:py-10 lg:grid lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-10">
        {/* Arte */}
        <section>
          <div className="mb-5">
            <h1 className="text-xl sm:text-2xl font-semibold text-slate-900 break-words">
              {approval.templateName}
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              {total > 1
                ? `Confira as ${total} lâminas abaixo e registre sua decisão.`
                : "Confira a arte abaixo e registre sua decisão."}
            </p>
          </div>

          {total === 0 ? (
            <div className="rounded-xl bg-white ring-1 ring-slate-200 py-16 flex flex-col items-center text-slate-400">
              <ImageOffIcon className="size-8 mb-2" />
              <p className="text-sm">Pré-visualização indisponível</p>
            </div>
          ) : (
            <div className="space-y-6">
              {approval.images.map((src, i) => (
                <figure key={src + i} className="mx-auto w-full" style={{ maxWidth: `calc(78vh * ${ratio})` }}>
                  {total > 1 && (
                    <figcaption className="mb-2 text-xs font-medium text-slate-500">
                      Lâmina {i + 1} de {total}
                    </figcaption>
                  )}
                  <div
                    className="overflow-hidden rounded-xl bg-white shadow-sm ring-1 ring-slate-200"
                    style={{ aspectRatio: `${approval.width} / ${approval.height}` }}
                  >
                    <img
                      src={src}
                      alt={total > 1 ? `Lâmina ${i + 1} de ${total}` : approval.templateName}
                      referrerPolicy="no-referrer"
                      loading={i === 0 ? "eager" : "lazy"}
                      className="h-full w-full object-contain"
                    />
                  </div>
                </figure>
              ))}
            </div>
          )}
        </section>

        {/* Decisao */}
        <aside className="mt-10 lg:mt-0" aria-label="Sua decisão">
          <div
            ref={panelRef}
            className="lg:sticky lg:top-6 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200"
          >
            <h2 className="text-base font-semibold text-slate-900">Sua decisão</h2>

            <div className="mt-4">
              <label htmlFor="approver-name" className="block text-sm font-medium text-slate-700">
                Seu nome
              </label>
              <input
                ref={nameRef}
                id="approver-name"
                type="text"
                autoComplete="name"
                maxLength={100}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (error) setError(null);
                }}
                disabled={isPending}
                placeholder="Nome e sobrenome"
                className="mt-1.5 h-11 w-full rounded-lg border border-slate-300 px-3 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-slate-900/20 focus:border-slate-400 disabled:bg-slate-50"
              />
              <p className="mt-1 text-xs text-slate-500">Fica registrado junto com a decisão.</p>
            </div>

            {step === "idle" && (
              <div className="mt-5 space-y-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    if (requireName()) setStep("confirm-approve");
                  }}
                  className="h-11 w-full rounded-lg bg-emerald-600 text-white font-medium inline-flex items-center justify-center gap-2 hover:bg-emerald-700 active:bg-emerald-800 transition-colors"
                >
                  <CheckIcon className="size-4" />
                  Aprovar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setStep("reject");
                  }}
                  className="h-11 w-full rounded-lg border border-red-200 bg-white text-red-700 font-medium inline-flex items-center justify-center gap-2 hover:bg-red-50 active:bg-red-100 transition-colors"
                >
                  <XIcon className="size-4" />
                  Reprovar
                </button>
              </div>
            )}

            {step === "confirm-approve" && (
              <div className="mt-5 space-y-3">
                <div className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">
                  Você está aprovando <strong className="break-words">“{approval.templateName}”</strong>.
                  A arte será liberada para uso. Essa decisão não pode ser desfeita.
                </div>
                <button
                  type="button"
                  onClick={() => submit("approve")}
                  disabled={isPending}
                  className="h-11 w-full rounded-lg bg-emerald-600 text-white font-medium inline-flex items-center justify-center gap-2 hover:bg-emerald-700 disabled:opacity-70 transition-colors"
                >
                  {isPending ? <Loader2Icon className="size-4 animate-spin" /> : <CheckIcon className="size-4" />}
                  {isPending ? "Registrando..." : "Confirmar aprovação"}
                </button>
                <button
                  type="button"
                  onClick={() => setStep("idle")}
                  disabled={isPending}
                  className="h-10 w-full rounded-lg text-sm text-slate-600 hover:bg-slate-100 disabled:opacity-50"
                >
                  Voltar
                </button>
              </div>
            )}

            {step === "reject" && (
              <div className="mt-5 space-y-3">
                <div>
                  <label htmlFor="reject-comment" className="block text-sm font-medium text-slate-700">
                    O que precisa mudar?
                  </label>
                  <textarea
                    ref={commentRef}
                    id="reject-comment"
                    rows={4}
                    maxLength={1000}
                    value={comment}
                    onChange={(e) => {
                      setComment(e.target.value);
                      if (error) setError(null);
                    }}
                    disabled={isPending}
                    placeholder={
                      total > 1
                        ? "Ex: na lâmina 2, trocar a foto; o preço da lâmina 3 está errado."
                        : "Ex: trocar a foto; o preço está errado."
                    }
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-sm resize-y focus:outline-none focus:ring-2 focus:ring-slate-900/20 focus:border-slate-400 disabled:bg-slate-50"
                  />
                  <p className="mt-1 text-right text-xs text-slate-400">{comment.length}/1000</p>
                </div>
                <button
                  type="button"
                  onClick={() => submit("reject")}
                  disabled={isPending}
                  className="h-11 w-full rounded-lg bg-red-600 text-white font-medium inline-flex items-center justify-center gap-2 hover:bg-red-700 disabled:opacity-70 transition-colors"
                >
                  {isPending ? <Loader2Icon className="size-4 animate-spin" /> : <XIcon className="size-4" />}
                  {isPending ? "Registrando..." : "Enviar reprovação"}
                </button>
                <button
                  type="button"
                  onClick={() => setStep("idle")}
                  disabled={isPending}
                  className="h-10 w-full rounded-lg text-sm text-slate-600 hover:bg-slate-100 disabled:opacity-50"
                >
                  Voltar
                </button>
              </div>
            )}

            {error && (
              <p role="alert" className="mt-3 text-sm text-red-600">
                {error}
              </p>
            )}

            <p className="mt-5 border-t border-slate-100 pt-4 text-xs leading-relaxed text-slate-400">
              Link válido até {formatDateTimeBr(approval.expiresAt)}, para uma única decisão.
            </p>
          </div>
        </aside>
      </div>

      {/* Celular: atalho ate o painel (carrossel longo) */}
      {!panelVisible && (
        <div className="fixed inset-x-0 bottom-0 p-4 lg:hidden bg-gradient-to-t from-slate-50 via-slate-50/90 to-transparent">
          <button
            type="button"
            onClick={() => panelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
            className="h-12 w-full rounded-xl text-white font-medium shadow-lg inline-flex items-center justify-center gap-2 bg-slate-900"
          >
            Registrar decisão
            <ArrowDownIcon className="size-4" />
          </button>
        </div>
      )}
    </main>
  );
};
