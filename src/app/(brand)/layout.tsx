import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";

import { auth } from "@/auth";
import { db } from "@/db/drizzle";
import { brands } from "@/db/schema";
import { getEffectiveBrand } from "@/lib/effective-brand";
import { BrandSidebar } from "./_components/brand-sidebar";
import { BrandNavbar } from "./_components/brand-navbar";
import { ImpersonationBanner } from "./_components/impersonation-banner";

interface BrandLayoutProps {
  children: React.ReactNode;
}

export default async function BrandLayout({ children }: BrandLayoutProps) {
  const session = await auth();

  if (!session?.user) {
    redirect("/sign-in");
  }

  const role = session.user.role;
  const { brandId, isImpersonating } = await getEffectiveBrand();

  if (role === "super_admin") {
    if (!isImpersonating || !brandId) {
      redirect("/admin");
    }
  } else if (role === "brand_admin") {
    if (!brandId) {
      redirect("/");
    }
  } else {
    redirect("/");
  }

  // Se super_admin atuando, busca o nome da marca pro banner
  let actingBrandName: string | null = null;
  if (isImpersonating && brandId) {
    const [brand] = await db
      .select({ name: brands.name })
      .from(brands)
      .where(eq(brands.id, brandId))
      .limit(1);
    actingBrandName = brand?.name ?? "marca desconhecida";
  }

  return (
    <div className="bg-muted h-full flex">
      <BrandSidebar />
      <div className="lg:pl-[200px] w-full flex flex-col h-full">
        {actingBrandName && (
          <ImpersonationBanner brandName={actingBrandName} />
        )}
        <BrandNavbar />
        <main className="flex-1 px-4 lg:px-8 pb-8 bg-white">
          {children}
        </main>
      </div>
    </div>
  );
}