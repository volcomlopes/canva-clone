import { Hono } from "hono";
import { eq, desc } from "drizzle-orm";
import { getCookie } from "hono/cookie";
import { verifyAuth } from "@hono/auth-js";

import { db } from "@/db/drizzle";
import { users, brandAssets } from "@/db/schema";

const app = new Hono().get("/", verifyAuth(), async (c) => {
  const auth = c.get("authUser");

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

  // super_admin atuando usa a marca do cookie; os demais, a propria
  let effectiveBrandId = dbUser.brandId;
  if (dbUser.role === "super_admin") {
    effectiveBrandId = getCookie(c, "acting_brand_id") || null;
  }

  if (!effectiveBrandId) {
    return c.json({ data: [] });
  }

  const data = await db
    .select()
    .from(brandAssets)
    .where(eq(brandAssets.brandId, effectiveBrandId))
    .orderBy(desc(brandAssets.createdAt));

  return c.json({ data });
});

export default app;