// Ancienne console éditoriale retirée (AX-2, 2026-12) : le calendrier éditorial
// vit dans le Studio. Les données `Ed*` et l'export restent en place.
import { permanentRedirect, redirect } from "next/navigation";
import { auth } from "@/auth";

export const dynamic = "force-dynamic";

export default async function Page({
  params,
}: {
  params: Promise<{ locale: string; adminPrefix: string }>;
}): Promise<never> {
  const { adminPrefix } = await params;
  const session = await auth();
  if (!session?.user) redirect(`/fr/${adminPrefix}/login`);
  permanentRedirect("https://studio.axion-ia.com/ecrire?onglet=idees");
}
