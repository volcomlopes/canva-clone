import { Hono } from "hono";
import { eq, desc } from "drizzle-orm";
import { getCookie } from "hono/cookie";
import { verifyAuth } from "@hono/auth-js";

import { db } from "@/db/drizzle";
import { users, brandSvgs } from "@/db/schema";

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

  let effectiveBrandId = dbUser.brandId;
  if (dbUser.role === "super_admin") {
    effectiveBrandId = getCookie(c, "acting_brand_id") || null;
  }

  if (!effectiveBrandId) {
    return c.json({ data: [] });
  }

  const data = await db
    .select()
    .from(brandSvgs)
    .where(eq(brandSvgs.brandId, effectiveBrandId))
    .orderBy(desc(brandSvgs.createdAt));

  return c.json({ data });
});

export default app;