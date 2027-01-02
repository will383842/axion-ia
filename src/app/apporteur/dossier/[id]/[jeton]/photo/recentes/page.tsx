// « PHOTOS RÉCENTES » (DS-25) : `/apporteur/dossier/<id>/<jeton>/photo/recentes`. Même contrôle d'accès que « Ma photo » :
// lien faux, dossier non signé, mode restreint : 404 neutre ; V10 éteint : retour à l'accueil. Lecture de SA fiche seulement.

import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { lireDossierOuAccueil } from "@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil";
import { espaceV10Pour } from "@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";

import { lirePhotosRecentes } from "../../_v10/photo/lecture";
import { VuePhotosRecentesV10 } from "../../_v10/photo/VuePhotosRecentesV10";
import { reserveAvantSignature } from "../../_v10/dernieres/reserve-avant-signature";
import { pageFermee } from "../../_v10/dernieres/PageFermee";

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
  const reserve = reserveAvantSignature(id, jeton, dossier);
  if (reserve) return reserve;
  if (!dossier || dossier.restreint || etatDeLaPage(dossier.statut) !== "signe")
    return pageFermee(jeton, dossier, "documents");
  // Réglage éteint (page restée ouverte) : retour à l'accueil, le lien est bon.
  if (!espaceV10Pour(dossier.id))
    redirect(`/apporteur/dossier/${dossier.id}/${encodeURIComponent(jeton)}`);
  const photos = await lirePhotosRecentes(dossier.id);
  return <VuePhotosRecentesV10 dossier={dossier} jeton={jeton} photos={photos} />;
}
