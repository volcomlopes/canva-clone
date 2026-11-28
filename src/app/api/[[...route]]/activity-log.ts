import { z } from "zod";
import { Hono } from "hono";
import { eq, desc } from "drizzle-orm";
import { getCookie } from "hono/cookie";
import { verifyAuth } from "@hono/auth-js";
import { zValidator } from "@hono/zod-validator";

import { db } from "@/db/drizzle";
import { users, activityLog, projects } from "@/db/schema";
import { logActivity } from "@/lib/activity-log";

const LIMIT = 100;

// Acoes que o CLIENTE pode registrar. Qualquer outra e recusada
// (o navegador nunca pode forjar eventos de servidor, ex: template.created).
const CLIENT_ACTIONS = ["art.downloaded"] as const;
const DOWNLOAD_FORMATS = ["png", "jpg", "svg", "pdf-screen", "pdf-print"] as const;

const app = new Hono().get(
  "/",
  verifyAuth(),
  zValidator("query", z.object({ brandId: z.string().optional() })),
  async (c) => {
    const auth = c.get("authUser");
    const { brandId: queryBrandId } = c.req.valid("query");

    if (!auth.token?.id) {
      return c.json({ data: [] });
    }

    const [dbUser] = await db
      .select({ brandId: users.brandId, role: users.role })
      .from(users)
      .where(eq(users.id, auth.token.id as string))
      .limit(1);

    if (!dbUser) {
      return c.json({ data: [] });
    }

    // Marca efetiva:
    // super_admin: ?brandId= da query (tela de admin) ou a marca do cookie (atuando)
    // demais: SEMPRE a propria marca (o param da query e ignorado)
    let effectiveBrandId = dbUser.brandId;
    if (dbUser.role === "super_admin") {
      effectiveBrandId =
        queryBrandId || getCookie(c, "acting_brand_id") || null;
    }

    if (!effectiveBrandId) {
      return c.json({ data: [] });
    }

    const data = await db
      .select({
        id: activityLog.id,
        action: activityLog.action,
        entityType: activityLog.entityType,
        entityId: activityLog.entityId,
        metadata: activityLog.metadata,
        createdAt: activityLog.createdAt,
        authorName: users.name,
        authorEmail: users.email,
      })
      .from(activityLog)
      .leftJoin(users, eq(activityLog.userId, users.id))
      .where(eq(activityLog.brandId, effectiveBrandId))
      .orderBy(desc(activityLog.createdAt))
      .limit(LIMIT);

    return c.json({ data });
  },
)
.post(
  "/track",
  verifyAuth(),
  zValidator(
    "json",
    z.object({
      action: z.enum(CLIENT_ACTIONS),
      projectId: z.string(),
      format: z.enum(DOWNLOAD_FORMATS),
    }),
  ),
  async (c) => {
    const auth = c.get("authUser");
    const { action, projectId, format } = c.req.valid("json");

    if (!auth.token?.id) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    const userId = auth.token.id as string;

    const [dbUser] = await db
      .select({ brandId: users.brandId, role: users.role })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    if (!dbUser) {
      return c.json({ error: "Unauthorized" }, 401);
    }

    // Marca sempre resolvida no servidor (nunca vem do cliente)
    let effectiveBrandId = dbUser.brandId;
    if (dbUser.role === "super_admin") {
      effectiveBrandId = getCookie(c, "acting_brand_id") || null;
    }

    const [target] = await db
      .select({
        id: projects.id,
        name: projects.name,
        userId: projects.userId,
        brandId: projects.brandId,
      })
      .from(projects)
      .where(eq(projects.id, projectId))
      .limit(1);

    if (!target) {
      return c.json({ error: "Not found" }, 404);
    }

    // Acesso: dono do projeto, super_admin, ou projeto da mesma marca
    const hasAccess =
      target.userId === userId ||
      dbUser.role === "super_admin" ||
      (!!target.brandId && target.brandId === effectiveBrandId);

    if (!hasAccess) {
      return c.json({ error: "Not found" }, 404);
    }

    await logActivity({
      action,
      entityType: "project",
      entityId: target.id,
      metadata: { format, name: target.name },
      brandId: effectiveBrandId,
      userId,
    });

    return c.json({ data: { ok: true } });
  },
);

export default app;
