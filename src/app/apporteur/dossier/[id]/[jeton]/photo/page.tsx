// « MA PHOTO » (E-20, lot DS-18) : `/apporteur/dossier/<id>/<jeton>/photo`. Écran neuf, V10 seulement (interrupteur
// éteint = retour à l'accueil du dossier). Lien faux, dossier non signé, mode restreint : 404 neutre. Le circuit (examen automatique,
// 3 changements par jour, photo précédente, historique) est celui de A0-01, appelé par les actions de `_v10/photo`.

import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { lireDossierOuAccueil } from "@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil";
import { espaceV10Pour } from "@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";

import { lireVuePhoto } from "../_v10/photo/lecture";
import { lireResultat } from "../_communs/resultat-photo";
import { VuePhotoV10 } from "../_v10/photo/VuePhotoV10";
import { reserveAvantSignature } from "../_v10/dernieres/reserve-avant-signature";
import { pageFermee } from "../_v10/dernieres/PageFermee";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Ma photo — Axion-IA.com",
  robots: { index: false, follow: false, nocache: true },
  referrer: "same-origin",
};

export default async function PhotoPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; jeton: string }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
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
  const resultat = lireResultat((await searchParams) ?? {});
  const vue = await lireVuePhoto(dossier.id, resultat.etat);
  return <VuePhotoV10 dossier={dossier} jeton={jeton} vue={vue} resultat={resultat} />;
}
