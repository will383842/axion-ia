// Page « Backlinks » : la copie reçue de la console du PC 1, en lecture seule.
// Les modifications se font dans la console locale, pas ici.
// La peau du nouveau dessin est posée par `layout.tsx`, l'attente par `loading.tsx`.

import type { Metadata } from "next";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { gardePage } from "@/server/auth/garde-page";
import { lireVueBacklinks } from "@/server/backlinks/vue";
import { BacklinksV2 } from "./_v2/BacklinksV2";
import { lireParametres } from "./_v2/filtrer";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Backlinks — Axion-IA.com",
  robots: { index: false, follow: false },
};

interface PageProps {
  params: Promise<{ adminPrefix: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function BacklinksPage({ params, searchParams }: PageProps) {
  const { adminPrefix } = await params;
  const acces = await gardePage("consultation", `/fr/${adminPrefix}/login`);
  if (!acces.autorise) {
    return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;
  }

  const [vue, sp] = await Promise.all([lireVueBacklinks(), searchParams]);
  return (
    <BacklinksV2 vue={vue} base={`/fr/${adminPrefix}/backlinks`} parametres={lireParametres(sp)} />
  );
}
