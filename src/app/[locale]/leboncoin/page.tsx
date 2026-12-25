// Landing de réception de l'annonce leboncoin — servie à la RACINE, de la même forme
// que `/memo-isere` (demande Will 2026-08-23 : toutes les landings d'annonce
// portent une URL de même nature).
//
// 🔴 Une route par canal, et pas un `[slug]` racine : un segment dynamique
// posé ici avalerait toutes les URL inconnues du site — une faute de frappe
// rendrait cette landing au lieu d'un 404.
//
// Tout le contenu vit dans le gabarit partagé. Ce fichier ne fait que nommer
// le canal.

import type { Metadata } from "next";
import {
  PartenaireLandingPage,
  buildPartenaireMetadata,
} from "@/components/recrutement/PartenaireLandingPage";
import { avecApercu, pageNouvelle } from "@/lib/refonte/choix";

export const revalidate = 3600;

interface Props {
  params: Promise<{ locale: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  // Refonte 2027 : métadonnées de la nouvelle landing si la clé vaut « nouvelle » ou en aperçu admin (noindex).
  if (await pageNouvelle("landing-annonce", locale)) {
    const { metaAnnonce2027 } = await import("../indeed/_v2027/meta-2027");
    return avecApercu("landing-annonce", metaAnnonce2027("leboncoin"));
  }
  return buildPartenaireMetadata(locale, "leboncoin");
}

export default async function Page({ params }: Props) {
  // Refonte 2027 : nouveau corps derrière la clé « landing-annonce » (éteinte = page actuelle, inchangée).
  const { locale } = await params;
  if (await pageNouvelle("landing-annonce", locale)) {
    const { PageAnnonce2027 } = await import("../indeed/_v2027/PageAnnonce");
    return PageAnnonce2027({ locale, source: "leboncoin" });
  }
  return PartenaireLandingPage({ params, source: "leboncoin" });
}
