import NextAuth from "next-auth";
import { eq } from "drizzle-orm";

import authConfig from "@/auth.config";
import { db } from "@/db/drizzle";
import { users, activityLog } from "@/db/schema";

export const { handlers, signIn, signOut, auth } = NextAuth({
  ...authConfig,
  events: {
    // Roda SO no login real (nao a cada request como os callbacks jwt/session).
    // Insere direto no banco: usar logActivity aqui criaria import circular
    // (activity-log.ts importa @/auth).
    async signIn({ user, account }) {
      try {
        if (!user?.id) return;

        const [dbUser] = await db
          .select({ brandId: users.brandId })
          .from(users)
          .where(eq(users.id, user.id))
          .limit(1);

        // Log e por marca: sem brandId (super_admin, usuario novo) nao registra
        if (!dbUser?.brandId) return;

        await db.insert(activityLog).values({
          brandId: dbUser.brandId,
          userId: user.id,
          action: "user.login",
          entityType: "user",
          entityId: user.id,
          metadata: JSON.stringify({ provider: account?.provider ?? null }),
        });
      } catch {
        // silencioso de proposito: o log nunca pode impedir o login
      }
    },
  },
});
