/**
 * Contenu ENRICHI d'un cas (spécification GEO) : ce que la page affiche en plus du catalogue. Module PUR.
 *
 * Source : `axion-plans-prive`, `geo/cas-concrets-geo/enrichis/<ID>.json`, copiés TELS QUELS dans
 * `src/content/cas-concrets/enrichis/`. Rien n'est réécrit ici.
 *
 * - `avecTextesReecrits` : la page, le hub et les cartes affichent le texte réécrit, jamais l'original ; les cinq
 *   questions longues remplacent les trois du catalogue (le `FAQPage` suit, puisqu'il lit `cas.questions`).
 * - `motifNonPubliable` : un cas ne se publie que si son contenu enrichi existe, sans tournure interdite ni point
 *   de droit ouvert. La règle est appliquée par `verifierVagues` (règle `pretsAPublier`).
 */
import { FOUNDER, FOUNDER_PERSON_ID, founderUrl } from "@/lib/brand";

import { tournuresInterdites } from "./mots-interdits";
import type { CasConcret, CasEnrichi } from "./types";

/** D'où viennent les fichiers copiés. */
export const SOURCE_ENRICHIS = {
  depot: "will383842/axion-plans-prive",
  branche: "main",
  commit: "220d92299",
  dossier: "geo/cas-concrets-geo/enrichis",
  copieLe: "2026-12-23",
} as const;

/** Signature des pages de cas (modèle § 6) : l'auteur, comme sur le blog. Jamais de ligne « Relu par ». */
export const AUTEUR_CAS = {
  nom: FOUNDER.fullName,
  ligne: "Par Williams Jullin, fondateur d'Axion-IA.com",
  href: "/fr/equipe/williams",
  url: founderUrl(),
  id: FOUNDER_PERSON_ID,
} as const;

/** Le cas tel qu'il s'affiche : textes réécrits à la place des originaux, questions longues à la place des courtes. */
export function avecTextesReecrits(cas: CasConcret, enrichi: CasEnrichi | null): CasConcret {
  if (!enrichi) return cas;
  const r = enrichi.textes_reecrits;
  return {
    ...cas,
    titre: r.titre ?? cas.titre,
    resume_court: r.resume_court ?? cas.resume_court,
    ce_que_ca_change: r.ce_que_ca_change ?? cas.ce_que_ca_change,
    situation_depart: r.situation_depart ?? cas.situation_depart,
    moyen: r.moyen ?? cas.moyen,
    etapes: r.etapes ?? cas.etapes,
    validation_humaine: r.validation_humaine ?? cas.validation_humaine,
    formation_associee: r.formation_associee ?? cas.formation_associee,
    ligne_des_comptes: r.ligne_des_comptes ?? cas.ligne_des_comptes,
    secteurs: r.secteurs ?? cas.secteurs,
    ...(r.secteurs ? { secteurs_catalogue: cas.secteurs } : {}),
    tache: r.tache ?? cas.tache,
    questions: enrichi.questions_longues,
  };
}

/** Image de l'exemple : fabriquée à partir des données fictives de la page (1 200 × 630). */
export const cheminImageExemple = (slug: string): string =>
  `/images/cas-concrets/exemples/${slug}-exemple.png`;

/** Tous les textes du contenu enrichi qui s'affichent (ou partent dans les balises) sur la page. */
export function textesPublicsEnrichi(e: CasEnrichi): string[] {
  const d = e.demonstration;
  const c = e.chiffre_public;
  return [
    e.titre_question,
    e.meta_description,
    e.reponse_directe,
    e.definition,
    ...Object.values(e.intertitres),
    e.role_ia,
    ...d.entree,
    ...d.traitement,
    d.sortie.titre,
    ...d.sortie.colonnes,
    ...d.sortie.lignes.flat(),
    d.lecture,
    ...e.prerequis,
    ...e.limites,
    ...e.questions_longues.flatMap((q) => [q.question, q.reponse]),
    ...(c ? [c.phrase, c.source, c.titre] : []),
    e.image.alt,
    e.image.legende,
    ...Object.values(e.textes_reecrits)
      .flat()
      .filter((t): t is string => typeof t === "string"),
  ];
}

/** Tournures interdites présentes dans le contenu enrichi (tableau vide = rien à signaler). */
export function tournuresInterditesEnrichi(e: CasEnrichi): string[] {
  return [...new Set(textesPublicsEnrichi(e).flatMap(tournuresInterdites))];
}

/** Raison pour laquelle ce contenu enrichi ne peut pas être publié, ou `null` s'il le peut. */
export function motifNonPubliable(e: CasEnrichi): string | null {
  if ((e.a_verifier_droit ?? "").trim().length > 0)
    return "point de droit ouvert dans le contenu enrichi";
  const mots = tournuresInterditesEnrichi(e);
  if (mots.length > 0) return `tournure interdite dans le contenu enrichi : ${mots.join(", ")}`;
  return null;
}
