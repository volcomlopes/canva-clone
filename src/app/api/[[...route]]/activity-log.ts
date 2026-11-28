import { z } from "zod";
import { Hono } from "hono";
import { eq, desc } from "drizzle-orm";
import { getCookie } from "hono/cookie";
import { verifyAuth } from "@hono/auth-js";
import { zValidator } from "@hono/zod-validator";

import { db } from "@/db/drizzle";
import { users, activityLog } from "@/db/schema";

const LIMIT = 100;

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
);

export default app;
