/**
 * Métadonnées v2027. Écran 1 : `/fr/appel` canonique, indexable ; la porte 2 (`/fr/appel/demande-diagnostic`) reste en
 * `noindex,follow` et canonise vers `/fr/appel` ; écrans 2 et 3 : `noindex,follow`, leur propre titre.
 */
import type { Metadata } from "next";

import { buildProductMetadata } from "@/lib/seo";

import { CHEMIN_APPEL, DESCRIPTION_META, TITRE_META, type Porte } from "./contenu-2027";

export async function metaAppel2027(porte: Porte): Promise<Metadata> {
  const base = await buildProductMetadata({
    locale: "fr",
    path: CHEMIN_APPEL,
    title: TITRE_META,
    description: DESCRIPTION_META,
    alternates: { fr: CHEMIN_APPEL, en: "/book-a-call" },
  });
  return porte === "demande-diagnostic"
    ? { ...base, robots: { index: false, follow: true } }
    : base;
}

export const metaReserver2027: Metadata = {
  title: { absolute: "Vos coordonnées | Axion-IA.com" },
  robots: { index: false, follow: true },
};

export const metaConfirme2027: Metadata = {
  title: { absolute: "Votre échange est réservé | Axion-IA.com" },
  robots: { index: false, follow: true },
};
