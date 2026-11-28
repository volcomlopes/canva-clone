import { asc } from "drizzle-orm";

import { db } from "@/db/drizzle";
import { brands } from "@/db/schema";

import { ActivityClient } from "@/app/(admin)/_components/activity-client";

export default async function AdminActivityPage() {
  const allBrands = await db
    .select({ id: brands.id, name: brands.name })
    .from(brands)
    .orderBy(asc(brands.name));

  return <ActivityClient brands={allBrands} />;
}
