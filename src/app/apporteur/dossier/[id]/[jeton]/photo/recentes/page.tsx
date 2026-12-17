// « PHOTOS RÉCENTES » (DS-25) : `/apporteur/dossier/<id>/<jeton>/photo/recentes`. Même contrôle d'accès que « Ma photo » :
// lien faux, dossier non signé, mode restreint ou V10 éteint : 404 neutre. Lecture de SA fiche seulement.

import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { lireDossierOuAccueil } from "@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil";
import { espaceV10Pour } from "@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";

import { lirePhotosRecentes } from "../../_v10/photo/lecture";
import { VuePhotosRecentesV10 } from "../../_v10/photo/VuePhotosRecentesV10";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Photos récentes — Axion-IA.com",
  robots: { index: false, follow: false, nocache: true },
  referrer: "same-origin",
};

export default async function PhotosRecentesPage({
  params,
}: {
  params: Promise<{ id: string; jeton: string }>;
}) {
  const { id, jeton } = await params;
  if (id.toLowerCase() === ID_DOSSIER_EXEMPLE) notFound();
  const dossier = await lireDossierOuAccueil(id, jeton);
  if (!dossier || dossier.restreint || etatDeLaPage(dossier.statut) !== "signe") notFound();
  if (!espaceV10Pour(dossier.id)) notFound();
  const photos = await lirePhotosRecentes(dossier.id);
  return <VuePhotosRecentesV10 dossier={dossier} jeton={jeton} photos={photos} />;
}
