import { z } from "zod";
import { Hono } from "hono";
import { eq, and, or, desc, asc, inArray } from "drizzle-orm";
import { getCookie } from "hono/cookie";
import { verifyAuth } from "@hono/auth-js";
import { zValidator } from "@hono/zod-validator";
import type { Context } from "hono";

import { db } from "@/db/drizzle";
import { projects, projectsInsertSchema, users, templateCategories } from "@/db/schema";
import { logActivity } from "@/lib/activity-log";
import { getSellerAudienceFilter } from "@/lib/template-audience-filter";
import { getSellerValidityFilter } from "@/lib/template-validity-filter";
import { getSellerApprovalFilter, canSeeApprovalStatus } from "@/lib/template-approval-filter";

// Marca efetiva no contexto Hono:
// super_admin usa a marca do cookie (atuando); os demais, a propria.
function resolveEffectiveBrandId(
  c: Context,
  dbUser: { brandId: string | null; role: string | null } | undefined
): string | null {
  if (!dbUser) return null;
  if (dbUser.role === "super_admin") {
    return getCookie(c, "acting_brand_id") || null;
  }
  return dbUser.brandId;
}

const app = new Hono()
  .get(
    "/templates",
    verifyAuth(),
    zValidator(
      "query",
      z.object({
        page: z.coerce.number(),
        limit: z.coerce.number(),
        // "open" = so templates em aprovacao (pending/rejected). So admin.
        approval: z.enum(["open"]).optional(),
      }),
    ),
    async (c) => {
      const auth = c.get("authUser");
      const { page, limit, approval } = c.req.valid("query");

      if (!auth.token?.id) {
        return c.json({ data: [] });
      }

      const [dbUser] = await db
        .select({
          brandId: users.brandId,
          role: users.role,
          dealershipId: users.dealershipId,
        })
        .from(users)
        .where(eq(users.id, auth.token.id as string))
        .limit(1);

      const effectiveBrandId = resolveEffectiveBrandId(c, dbUser);

      if (!effectiveBrandId) {
        return c.json({ data: [] });
      }

      // Filtro "Pendentes" da galeria (so admin): oficiais da marca em
      // aprovacao. Vendedor nunca ve esse material: recebe lista vazia.
      if (approval === "open") {
        const isAdmin = dbUser?.role === "brand_admin" || dbUser?.role === "super_admin";
        if (!isAdmin) {
          return c.json({ data: [] });
        }

        const data = await db
          .select()
          .from(projects)
          .where(
            and(
              eq(projects.isTemplate, true),
              eq(projects.brandId, effectiveBrandId),
              eq(projects.templateVisibility, "official"),
              inArray(projects.approvalStatus, ["pending", "rejected"]),
            )
          )
          .limit(limit)
          .offset((page - 1) * limit)
          .orderBy(desc(projects.updatedAt));

        return c.json({ data });
      }

      // Publico (segmentacao), validade (datas) e aprovacao: so restringem a
      // visao do VENDEDOR. Admin recebe undefined = sem filtro (and() ignora undefined).
      const audienceFilter = await getSellerAudienceFilter(dbUser);
      const validityFilter = getSellerValidityFilter(dbUser);
      const approvalFilter = getSellerApprovalFilter(dbUser);

      // Lista templates: oficiais da marca (respeitando os filtros) + pessoais do proprio usuario
      const data = await db
        .select()
        .from(projects)
        .where(
          and(
            eq(projects.isTemplate, true),
            eq(projects.brandId, effectiveBrandId),
            or(
              and(eq(projects.templateVisibility, "official"), audienceFilter, validityFilter, approvalFilter),
              and(
                eq(projects.templateVisibility, "personal"),
                eq(projects.userId, auth.token.id as string),
              )
            ),
          )
        )
        .limit(limit)
        .offset((page - 1) * limit)
        .orderBy(
          asc(projects.isPro),
          desc(projects.updatedAt),
        );

      return c.json({ data });
    },
  )
  .get(
    "/by-brand/:brandId",
  verifyAuth(),
    zValidator("param", z.object({ brandId: z.string() })),
    async (c) => {
      const auth = c.get("authUser");
      const { brandId } = c.req.valid("param");

      if (!auth.token?.id) {
        return c.json({ error: "Unauthorized" }, 401);
      }

      // So super_admin pode listar projetos de uma marca (suporte)
      const [dbUser] = await db
        .select({ role: users.role })
        .from(users)
        .where(eq(users.id, auth.token.id as string))
        .limit(1);

      if (dbUser?.role !== "super_admin") {
        return c.json({ error: "Acesso negado" }, 403);
      }

      // Todos os projetos da marca + nome/email do autor (join com users)
      const data = await db
        .select({
          id: projects.id,
          name: projects.name,
          thumbnailUrl: projects.thumbnailUrl,
          isTemplate: projects.isTemplate,
          templateVisibility: projects.templateVisibility,
          updatedAt: projects.updatedAt,
          authorName: users.name,
          authorEmail: users.email,
        })
        .from(projects)
        .leftJoin(users, eq(projects.userId, users.id))
        .where(eq(projects.brandId, brandId))
        .orderBy(desc(projects.updatedAt));

      return c.json({ data });
    },
  )
  .delete(
    "/:id",
    verifyAuth(),
    zValidator("param", z.object({ id: z.string() })),
    async (c) => {
      const auth = c.get("authUser");
      const { id } = c.req.valid("param");

      if (!auth.token?.id) {
        return c.json({ error: "Unauthorized" }, 401);
      }

      // Busca role e brandId
      const [dbUser] = await db
        .select({ brandId: users.brandId, role: users.role })
        .from(users)
        .where(eq(users.id, auth.token.id as string))
        .limit(1);

      // Busca o projeto/template alvo
      const [target] = await db
        .select()
        .from(projects)
        .where(eq(projects.id, id))
        .limit(1);

      if (!target) {
        return c.json({ error: "Not found" }, 404);
      }

      const isAdmin = dbUser?.role === "brand_admin" || dbUser?.role === "super_admin";
      const isOwner = target.userId === auth.token.id;
      const isSameBrand = target.brandId === resolveEffectiveBrandId(c, dbUser);

      // REGRAS DE PERMISSAO:
      // 1. Templates oficiais: so admin da MESMA marca pode deletar
      // 2. Templates pessoais: so o criador pode deletar
      // 3. Projetos normais: so o criador pode deletar
      if (target.isTemplate) {
        if (target.templateVisibility === "official") {
          if (!isAdmin || !isSameBrand) {
            return c.json({ error: "Sem permissao para deletar template oficial" }, 403);
          }
        } else {
          // Template pessoal
          if (!isOwner) {
            return c.json({ error: "Sem permissao para deletar template pessoal de outro usuario" }, 403);
          }
        }
      } else {
        // Projeto normal
        if (!isOwner) {
          return c.json({ error: "Sem permissao" }, 403);
        }
      }

      await db.delete(projects).where(eq(projects.id, id));

      return c.json({ data: { id } });
    },
  )
  .post(
    "/:id/duplicate",
    verifyAuth(),
    zValidator("param", z.object({ id: z.string() })),
    async (c) => {
      const auth = c.get("authUser");
      const { id } = c.req.valid("param");

      if (!auth.token?.id) {
        return c.json({ error: "Unauthorized" }, 401);
      }

      const data = await db
        .select()
        .from(projects)
        .where(
          and(
            eq(projects.id, id),
            eq(projects.userId, auth.token.id),
          ),
        );

      if (data.length === 0) {
        return c.json({ error: "Not found" }, 404);
      }

      const project = data[0];

      const duplicateData = await db
        .insert(projects)
        .values({
          name: `Copy of ${project.name}`,
          json: project.json,
          width: project.width,
          height: project.height,
          userId: auth.token.id,
          createdAt: new Date(),
          updatedAt: new Date(),
        })
        .returning();

      return c.json({ data: duplicateData[0] });
    },
  )
  .get(
    "/",
    verifyAuth(),
    zValidator(
      "query",
      z.object({
        page: z.coerce.number(),
        limit: z.coerce.number(),
      }),
    ),
    async (c) => {
      const auth = c.get("authUser");
      const { page, limit } = c.req.valid("query");

      if (!auth.token?.id) {
        return c.json({ error: "Unauthorized" }, 401);
      }

      const data = await db
        .select()
        .from(projects)
        .where(eq(projects.userId, auth.token.id))
        .limit(limit)
        .offset((page - 1) * limit)
        .orderBy(desc(projects.updatedAt));

      return c.json({
        data,
        nextPage: data.length === limit ? page + 1 : null,
      });
    },
  )
  .patch(
    "/:id",
    verifyAuth(),
    zValidator(
      "param",
      z.object({ id: z.string() }),
    ),
    zValidator(
      "json",
      // ALLOWLIST: so campos de conteudo editaveis pelo editor/renomear.
      // Campos de controle (isTemplate, templateVisibility, brandId, isPro,
      // vinculos de template, pagesLocked, categoria, validade...) NUNCA
      // passam por aqui; tem rotas/actions proprias com permissao.
      // Chaves fora da lista sao descartadas pelo zod (strip).
      projectsInsertSchema
        .pick({
          name: true,
          json: true,
          width: true,
          height: true,
          thumbnailUrl: true,
        })
        .partial()
    ),
    async (c) => {
      const auth = c.get("authUser");
      const { id } = c.req.valid("param");
      const values = c.req.valid("json");

      if (!auth.token?.id) {
        return c.json({ error: "Unauthorized" }, 401);
      }

      // Busca role e brandId
      const [dbUser] = await db
        .select({ brandId: users.brandId, role: users.role })
        .from(users)
        .where(eq(users.id, auth.token.id as string))
        .limit(1);

      // Busca o projeto/template alvo
      const [target] = await db
        .select()
        .from(projects)
        .where(eq(projects.id, id))
        .limit(1);

      if (!target) {
        return c.json({ error: "Not found" }, 404);
      }

      const isAdmin = dbUser?.role === "brand_admin" || dbUser?.role === "super_admin";
      const isOwner = target.userId === auth.token.id;
      const isSameBrand = target.brandId === resolveEffectiveBrandId(c, dbUser);
      const isSuperAdmin = dbUser?.role === "super_admin";

      // SUPER_ADMIN OVERRIDE (suporte): super_admin edita qualquer projeto,
      // de qualquer marca, pra corrigir. Nao muda a propriedade (userId).
      // Pula as regras abaixo quando for super_admin.
      if (!isSuperAdmin) {
        // REGRAS DE PERMISSAO:
        // 1. Template oficial: so admin da MESMA marca
        // 2. Template pessoal: so o criador
        // 3. Projeto normal: so o criador
        if (target.isTemplate) {
          if (target.templateVisibility === "official") {
            if (!isAdmin || !isSameBrand) {
              return c.json({ error: "Sem permissao" }, 403);
            }
          } else {
            if (!isOwner) {
              return c.json({ error: "Sem permissao" }, 403);
            }
          }
        } else {
          if (!isOwner) {
            return c.json({ error: "Sem permissao" }, 403);
          }
        }
      }

      const data = await db
        .update(projects)
        .set({
          ...values,
          updatedAt: new Date(),
        })
        .where(eq(projects.id, id))
        .returning();

      return c.json({ data: data[0] });
    },
  )
  .get(
    "/:id",
    verifyAuth(),
    zValidator("param", z.object({ id: z.string() })),
    async (c) => {
      const auth = c.get("authUser");
      const { id } = c.req.valid("param");

      if (!auth.token?.id) {
        return c.json({ error: "Unauthorized" }, 401);
      }

      // Busca o brandId do usuario logado
      const [dbUser] = await db
        .select({ brandId: users.brandId, role: users.role })
        .from(users)
        .where(eq(users.id, auth.token.id as string))
        .limit(1);

      // Busca o projeto pelo id
      const [target] = await db
        .select()
        .from(projects)
        .where(eq(projects.id, id))
        .limit(1);

      if (!target) {
        return c.json({ error: "Not found" }, 404);
      }

      const effectiveBrandId = resolveEffectiveBrandId(c, dbUser);
      const isOwner = target.userId === auth.token.id;

      // Template oficial da MESMA marca: pode ler (mesmo nao sendo dono).
      // Isso permite ao vendedor ler metadados do template de origem
      // (ex: pagesLocked) sem poder edita-lo.
      // Material NAO aprovado (pending/rejected) so e legivel para admin da
      // marca / super_admin: vendedor recebe 404 (brand protection).
      const isOfficialSameBrand =
        target.isTemplate === true &&
        target.templateVisibility === "official" &&
        !!target.brandId &&
        target.brandId === effectiveBrandId &&
        canSeeApprovalStatus(dbUser?.role, target.approvalStatus);

      // SUPER_ADMIN OVERRIDE (suporte): super_admin abre qualquer projeto,
      // de qualquer marca, pra dar suporte. Nao muda a propriedade (userId).
      const isSuperAdmin = dbUser?.role === "super_admin";

      if (!isOwner && !isOfficialSameBrand && !isSuperAdmin) {
        return c.json({ error: "Not found" }, 404);
      }

      return c.json({ data: target });
    },
  )
  
  .post(
    "/",
    verifyAuth(),
    zValidator(
      "json",
      projectsInsertSchema.pick({
        name: true,
        json: true,
        width: true,
        height: true,
      }),
    ),
    async (c) => {
      const auth = c.get("authUser");
      const { name, json, height, width } = c.req.valid("json");

      if (!auth.token?.id) {
        return c.json({ error: "Unauthorized" }, 401);
      }

      const data = await db
        .insert(projects)
        .values({
          name,
          json,
          width,
          height,
          userId: auth.token.id,
          createdAt: new Date(),
          updatedAt: new Date(),
        })
        .returning();

      if (!data[0]) {
        return c.json({ error: "Something went wrong" }, 400);
      }

      // Log de atividade (marca efetiva do usuario; nao altera a criacao)
      const [logUser] = await db
        .select({ brandId: users.brandId, role: users.role })
        .from(users)
        .where(eq(users.id, auth.token.id as string))
        .limit(1);

      await logActivity({
        action: "project.created",
        entityType: "project",
        entityId: data[0].id,
        metadata: { name: data[0].name },
        brandId: resolveEffectiveBrandId(c, logUser),
        userId: auth.token.id as string,
      });

      return c.json({ data: data[0] });
    },
  )
  .post(
    "/:id/save-as-template",
    verifyAuth(),
    zValidator("param", z.object({ id: z.string() })),
    async (c) => {
      const auth = c.get("authUser");
      const { id } = c.req.valid("param");

      if (!auth.token?.id) {
        return c.json({ error: "Unauthorized" }, 401);
      }

      // Garante que todos os elementos tenham isEditable definido (default: false = travado)
      const ensureEditableDefaults = function (jsonString: string): string {
        try {
          const parsed = JSON.parse(jsonString);
          if (parsed && Array.isArray(parsed.objects)) {
            parsed.objects.forEach(function (obj: any) {
              if (obj && obj.name !== "clip" && typeof obj.isEditable !== "boolean") {
                obj.isEditable = false;
              }
            });
            return JSON.stringify(parsed);
          }
          return jsonString;
        } catch {
          // Se falhar parse, retorna como veio (nao bloqueia o save)
          return jsonString;
        }
      };

      let body: {
        name?: string;
        mode?: "create" | "update";
        targetTemplateId?: string;
        thumbnailUrl?: string;
        categoryId?: string | null;
        pagesLocked?: boolean;
        requiresApproval?: boolean;
        pageThumbnails?: unknown;
      };
      try {
        body = await c.req.json();
      } catch {
        return c.json({ error: "Body invalido" }, 400);
      }

      const mode = body.mode === "update" ? "update" : "create";

      // Laminas (multipagina): lista de URLs https. Ausente = nao mexe (update)
      // / sem laminas (create). Lista vazia = limpa (template virou 1 pagina ou
      // falhou gerar). Qualquer item invalido descarta a lista inteira.
      let pageThumbnails: string | null | undefined = undefined;
      if (Array.isArray(body.pageThumbnails)) {
        const list = body.pageThumbnails;
        const valid =
          list.length <= 30 &&
          list.every(
            (u) => typeof u === "string" && u.length <= 500 && u.startsWith("https://")
          );
        pageThumbnails = valid && list.length > 0 ? JSON.stringify(list) : null;
      }

        
      // Busca role e brandId
      const [dbUser] = await db
        .select({ brandId: users.brandId, role: users.role })
        .from(users)
        .where(eq(users.id, auth.token.id as string))
        .limit(1);

      const effectiveBrandId = resolveEffectiveBrandId(c, dbUser);

      if (!effectiveBrandId) {
        return c.json({ error: "Marca nao identificada" }, 400);
      }

      // Define visibility baseado no role
      const isAdmin = dbUser?.role === "brand_admin" || dbUser?.role === "super_admin";
      const visibility = isAdmin ? "official" : "personal";

      // Busca projeto original
      const [project] = await db
        .select()
        .from(projects)
        .where(
          and(
            eq(projects.id, id),
            eq(projects.userId, auth.token.id),
          ),
        )
        .limit(1);

      if (!project) {
        return c.json({ error: "Projeto nao encontrado" }, 404);
      }

      // MODO ATUALIZAR
      if (mode === "update") {
        // Define qual template atualizar:
        // 1. Se enviou targetTemplateId, usa esse (projeto-filho atualiza template de origem)
        // 2. Senao usa templateChildId (projeto-pai atualiza template gerado)
        const targetId = body.targetTemplateId || project.templateChildId;

                 
        if (!targetId) {
          return c.json({ error: "Nenhum template vinculado" }, 400);
        }

        // Busca template alvo
        const [existingTemplate] = await db
          .select()
          .from(projects)
          .where(
            and(
              eq(projects.id, targetId),
              eq(projects.isTemplate, true),
              eq(projects.brandId, effectiveBrandId),
            ),
          )
          .limit(1);

        if (!existingTemplate) {
          return c.json({ error: "Template nao encontrado" }, 404);
        }

        // Regra de permissao:
        // - Templates oficiais: so admin atualiza
        // - Templates pessoais: so o criador atualiza
        if (existingTemplate.templateVisibility === "official" && !isAdmin) {
          return c.json({ error: "Sem permissao para atualizar template oficial" }, 403);
        }
        if (
          existingTemplate.templateVisibility === "personal" &&
          existingTemplate.userId !== auth.token.id
        ) {
          return c.json({ error: "Sem permissao para atualizar template pessoal de outro usuario" }, 403);
        }

        // Atualiza
        const [updated] = await db
          .update(projects)
          .set({
            json: ensureEditableDefaults(project.json),
            width: project.width,
            height: project.height,
            thumbnailUrl: body.thumbnailUrl || project.thumbnailUrl,
            pagesLocked: body.pagesLocked ?? false,
            ...(pageThumbnails !== undefined ? { pageThumbnails } : {}),
            updatedAt: new Date(),
          })
          .where(eq(projects.id, targetId))
          .returning();

        if (updated) {
          await logActivity({
            action: "template.updated",
            entityType: "template",
            entityId: updated.id,
            metadata: { name: updated.name, mode: "update" },
            brandId: effectiveBrandId,
            userId: auth.token.id as string,
          });
        }

        return c.json({ data: updated, mode: "update" });
      }

      // MODO CRIAR
      const name = body.name?.trim();

      if (!name || name.length === 0) {
        return c.json({ error: "Nome obrigatorio" }, 400);
      }

      if (name.length > 100) {
        return c.json({ error: "Nome muito longo (max 100)" }, 400);
      }

      // A pasta precisa ser da MESMA marca; id de pasta de outra marca
      // (ou inexistente) vira "Sem categoria"
      let categoryId: string | null = null;
      if (body.categoryId) {
        const [category] = await db
          .select({ id: templateCategories.id })
          .from(templateCategories)
          .where(
            and(
              eq(templateCategories.id, body.categoryId),
              eq(templateCategories.brandId, effectiveBrandId),
            ),
          )
          .limit(1);
        categoryId = category?.id ?? null;
      }

      // Cria template com visibility correta
      const [template] = await db
        .insert(projects)
        .values({
          name: name,
          json: ensureEditableDefaults(project.json),
          width: project.width,
          height: project.height,
          thumbnailUrl: body.thumbnailUrl || project.thumbnailUrl,
          userId: auth.token.id,
          brandId: effectiveBrandId,
          isTemplate: true,
          isPro: false,
          templateVisibility: visibility,
          templateCategoryId: categoryId,
          pagesLocked: body.pagesLocked ?? false,
          // Aprovacao: so template OFICIAL pode nascer "pending" (invisivel
          // pro vendedor ate aprovar). Pessoal ignora a flag.
          approvalStatus:
            visibility === "official" && body.requiresApproval === true
              ? "pending"
              : null,
          pageThumbnails: pageThumbnails ?? null,
          createdAt: new Date(),
          updatedAt: new Date(),
        })
        .returning();

      // Vincula projeto ao novo template
      await db
        .update(projects)
        .set({
          templateChildId: template.id,
          updatedAt: new Date(),
        })
        .where(eq(projects.id, id));

      await logActivity({
        action: "template.created",
        entityType: "template",
        entityId: template.id,
        metadata: { name: template.name, mode: "create" },
        brandId: effectiveBrandId,
        userId: auth.token.id as string,
      });

      return c.json({ data: template, mode: "create" });
    },
  )
  .post(
    "/:id/duplicate-from-template",
    verifyAuth(),
    zValidator("param", z.object({ id: z.string() })),
    async (c) => {
      const auth = c.get("authUser");
      const { id } = c.req.valid("param");

      if (!auth.token?.id) {
        return c.json({ error: "Unauthorized" }, 401);
      }

      const [dbUser] = await db
        .select({
          brandId: users.brandId,
          role: users.role,
          dealershipId: users.dealershipId,
        })
        .from(users)
        .where(eq(users.id, auth.token.id as string))
        .limit(1);

      const effectiveBrandId = resolveEffectiveBrandId(c, dbUser);

      if (!effectiveBrandId) {
        return c.json({ error: "Marca nao identificada" }, 400);
      }

      // Mesmas regras de publico, validade e aprovacao da listagem: vendedor
      // fora do publico, do periodo, ou com template nao aprovado nao usa o
      // template nem pelo id direto.
      const audienceFilter = await getSellerAudienceFilter(dbUser);
      const validityFilter = getSellerValidityFilter(dbUser);
      const approvalFilter = getSellerApprovalFilter(dbUser);

      // Busca template (oficial respeitando os filtros OU pessoal do usuario)
      const [template] = await db
        .select()
        .from(projects)
        .where(
          and(
            eq(projects.id, id),
            eq(projects.isTemplate, true),
            eq(projects.brandId, effectiveBrandId),
            or(
              and(eq(projects.templateVisibility, "official"), audienceFilter, validityFilter, approvalFilter),
              and(
                eq(projects.templateVisibility, "personal"),
                eq(projects.userId, auth.token.id as string),
              )
            ),
          ),
        )
        .limit(1);

      if (!template) {
        return c.json({ error: "Template nao encontrado" }, 404);
      }

      const [newProject] = await db
        .insert(projects)
        .values({
          name: template.name,
          json: template.json,
          width: template.width,
          height: template.height,
          thumbnailUrl: template.thumbnailUrl,
          userId: auth.token.id,
          brandId: effectiveBrandId,
          isTemplate: false,
          isPro: false,
          sourceTemplateId: template.id,
          createdAt: new Date(),
          updatedAt: new Date(),
        })
        .returning();

      return c.json({ data: newProject });
    },
  );

export default app;