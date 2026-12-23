/**
 * `/fr/appel/<type>` — l'adresse PROPRE de chacun des cinq rendez-vous.
 *
 *   /fr/appel/diagnostic      Diagnostic IA
 *   /fr/appel/echange-projet  Échange projet
 *   /fr/appel/apporteur       Échange apporteur d'affaires   (lien privé)
 *   /fr/appel/salon-gofab     Rencontre au salon GOFAB       (lien privé)
 *   /fr/appel/formateur-independant
 *                             Échange formateur indépendant  (lien privé, 2026-10-09)
 *
 * ## Pourquoi cette page ne contient (presque) rien
 *
 * Le calendrier, les créneaux, le formulaire, la confirmation, le report et
 * l'annulation sont UN SEUL parcours, déjà écrit pour `/appel?rdv=…`. Cette
 * route n'en est que la porte : elle traduit le segment d'URL en choix et rend la
 * page d'`/appel` avec ce choix. Recopier la page quatre fois aurait fait quatre
 * pages qui divergent ; la table `types-reservables.ts` porte tout ce qui change
 * d'un type à l'autre.
 *
 * ## 🔴 Ces adresses ne s'indexent pas
 *
 * Deux types sont « En privé » chez Calendly (liens secrets), et les deux autres
 * ont déjà leur adresse publique (`/appel?rdv=…`) : une seconde adresse
 * indexable ferait deux pages pour un même rendez-vous.
 *
 * Les routes statiques voisines (`reserver`, `reporter`, `confirme`, `annuler`)
 * l'emportent sur ce segment dynamique : aucun conflit.
 */

import type { Metadata } from "next";
import { notFound } from "next/navigation";

import AppelPage from "../page";
import { avecApercu, pageNouvelle } from "@/lib/refonte/choix";
import { PARAM_RDV } from "@/server/calendly/choix-rendez-vous";
import {
  choixDeLaRoute,
  configDuChoix,
  estUnChoixPublic,
} from "@/server/calendly/types-reservables";

/**
 * Même fraîcheur que `/appel` (`SLOTS_REVALIDATE_SECONDS`) — littéral, Next exige
 * une valeur analysable statiquement. Inerte tant que la page lit `searchParams`.
 */
export const revalidate = 900;

interface Props {
  params: Promise<{ locale: string; type: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}

/** Porte 2 du parcours v2027 : n'existe (404) que si la nouvelle version est rendue (aperçu admin ou bascule). */
const SEGMENT_PORTE_DIAGNOSTIC = "demande-diagnostic";

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { type, locale } = await params;
  if (type === SEGMENT_PORTE_DIAGNOSTIC && (await pageNouvelle("appel", locale))) {
    const { metaAppel2027 } = await import("../_v2027/meta-2027");
    return avecApercu("appel", await metaAppel2027("demande-diagnostic"));
  }
  const brut = choixDeLaRoute(type);
  if (!brut) return { robots: { index: false, follow: false } };
  // Un seul rendez-vous public (r10) : l'ancien « échange projet » montre le corps du
  // Diagnostic IA (cf. /appel), son titre doit dire la même chose.
  const choix = brut === "projet" ? "diagnostic" : brut;
  // Refonte 2027 : un rendez-vous public rend le corps de `/fr/appel` (« Réserver un appel ») ; l'onglet porte ce
  // titre-là, plus le nom interne du type. Toujours `noindex` : l'adresse indexable reste `/fr/appel`.
  if (locale === "fr" && estUnChoixPublic(choix) && (await pageNouvelle("appel", locale))) {
    const { TITRE_META } = await import("../_v2027/contenu-2027");
    return {
      title: { absolute: `${TITRE_META} · Axion-IA.com` },
      robots: { index: false, follow: false },
    };
  }
  return {
    title: { absolute: `${configDuChoix(choix).nom} · réservation · Axion-IA.com` },
    robots: { index: false, follow: false },
  };
}

export default async function RendezVousPage({ params, searchParams }: Props) {
  const { locale, type } = await params;
  const sp = await searchParams;
  if (type === SEGMENT_PORTE_DIAGNOSTIC && (await pageNouvelle("appel", locale))) {
    // Le segment l'emporte sur tout `?rdv=` : la porte 2 reste la porte 2.
    return (
      <AppelPage
        params={Promise.resolve({ locale })}
        searchParams={Promise.resolve({ ...sp, [PARAM_RDV]: SEGMENT_PORTE_DIAGNOSTIC })}
      />
    );
  }
  const choix = choixDeLaRoute(type);
  if (!choix) notFound();
  // Le choix vient du SEGMENT, jamais d'un `?rdv=` : s'il y en a un dans l'URL, le
  // segment l'emporte (`/appel/apporteur?rdv=diagnostic` reste l'apporteur).
  return (
    <AppelPage
      params={Promise.resolve({ locale })}
      searchParams={Promise.resolve({ ...sp, [PARAM_RDV]: choix })}
    />
  );
}
