import { asc } from "drizzle-orm";

import { db } from "@/db/drizzle";
import { brands } from "@/db/schema";

import { SupportClient } from "@/app/(admin)/_components/support-client";

export default async function AdminSupportPage() {
  const allBrands = await db
    .select({ id: brands.id, name: brands.name })
    .from(brands)
    .orderBy(asc(brands.name));

  return <SupportClient brands={allBrands} />;
}