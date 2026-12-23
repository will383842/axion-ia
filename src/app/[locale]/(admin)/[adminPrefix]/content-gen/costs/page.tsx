/**
 * Content Generator — Costs dashboard (§ 12.1).
 */

import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { CostsV2 } from "./_v2/CostsV2";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ locale: string; adminPrefix: string }>;
}

export default async function CostsPage({ params }: PageProps) {
  const { adminPrefix } = await params;
  const session = await auth();
  if (!session?.user) redirect(`/fr/${adminPrefix}/login`);

  // Argent : super_admin et admin seulement (un éditeur ne voit pas les dépenses).
  const role = (session.user as { role?: string }).role;
  if (role !== "super_admin" && role !== "admin") {
    return (
      <AccesRefuse
        motif="Les dépenses sont réservées aux administrateurs."
        retourHref={`/fr/${adminPrefix}/content-gen`}
      />
    );
  }

  return <CostsV2 />;
}
