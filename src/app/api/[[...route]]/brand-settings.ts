import { Hono } from "hono";
import { eq } from "drizzle-orm";
import { getCookie } from "hono/cookie";
import { verifyAuth } from "@hono/auth-js";

import { db } from "@/db/drizzle";
import { users, brands } from "@/db/schema";

const app = new Hono().get("/", verifyAuth(), async (c) => {
  const auth = c.get("authUser");

  if (!auth.token?.id) {
    return c.json({ data: null });
  }

  const [dbUser] = await db
    .select({
      id: users.id,
      brandId: users.brandId,
      role: users.role,
    })
    .from(users)
    .where(eq(users.id, auth.token.id as string))
    .limit(1);

  if (!dbUser) {
    return c.json({ data: null });
  }

  let effectiveBrandId = dbUser.brandId;
  if (dbUser.role === "super_admin") {
    effectiveBrandId = getCookie(c, "acting_brand_id") || null;
  }

  if (!effectiveBrandId) {
    return c.json({ data: null });
  }

  const [brand] = await db
    .select({
      name: brands.name,
      showTemplateControls: brands.showTemplateControls,
    })
    .from(brands)
    .where(eq(brands.id, effectiveBrandId))
    .limit(1);

  if (!brand) {
    return c.json({ data: null });
  }

  // super_admin atuando como marca age como brand_admin no editor.
  // Sem isso, controles que checam === "brand_admin" (ex: toolbar) somem.
  const isImpersonating =
    dbUser.role === "super_admin" && !!getCookie(c, "acting_brand_id");
  const effectiveUserRole = isImpersonating ? "brand_admin" : dbUser.role;

  return c.json({
    data: {
      showTemplateControls: brand.showTemplateControls,
      userRole: effectiveUserRole,
      userId: dbUser.id,
      brandName: brand.name,
      isImpersonating,
    },
  });
});

export default app;