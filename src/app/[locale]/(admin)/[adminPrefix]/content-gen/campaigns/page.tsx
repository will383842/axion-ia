/**
 * /content-gen/campaigns n'a jamais eu de page (404). La liste des campagnes est
 * /content-gen/coverage ; la création est /content-gen/campaigns/new. On renvoie
 * donc vers la liste (2026-12-16).
 */

import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ locale: string; adminPrefix: string }>;
}

export default async function CampaignsIndexRedirect({ params }: PageProps) {
  const { locale, adminPrefix } = await params;
  redirect(`/${locale}/${adminPrefix}/content-gen/coverage`);
}
