/** REFONTE-525 — les mots d'un guide, lus dans l'arbre React (sans pdftotext, absent de certaines machines). */
import React from "react";
import type { ContenuGuide } from "../fabrique-pdf";

export const GUIDE_525: ContenuGuide = {
  code: "gde-exemple-01",
  version: 1,
  titre: "Automatiser vos devis avec l'IA",
  sections: [
    "Voir où part le temps dans un devis",
    "Préparer vos informations",
    "Demander le brouillon à l'assistant",
    "Relire et envoyer",
  ].map((titre) => ({
    titre,
    paragraphes: [
      "Un devis semble simple vu de l'extérieur. Le client décrit son besoin, vous répondez avec un prix et un délai. En pratique, ce petit document traverse plusieurs mains et plusieurs outils : il y a le message d'origine, les questions que vous posez pour préciser, la recherche des tarifs, le calcul, la mise en page, la relecture et l'envoi.",
      "Pour savoir où agir, il faut d'abord observer vos trois derniers devis : qu'avez-vous refait à chaque fois ?",
    ],
    puces: [
      "Notez ce que vous faites, dans l'ordre.",
      "Gardez la main sur chaque prix.",
      "Vérifiez chaque total avant l'envoi.",
    ],
  })),
};

function textes(noeud: React.ReactNode, sortie: string[]): void {
  if (typeof noeud === "string" || typeof noeud === "number") sortie.push(String(noeud));
  else if (Array.isArray(noeud)) for (const n of noeud) textes(n, sortie);
  else if (React.isValidElement<{ children?: React.ReactNode }>(noeud)) {
    if (typeof noeud.type === "function") {
      textes((noeud.type as (p: unknown) => React.ReactNode)(noeud.props), sortie);
    } else textes(noeud.props.children, sortie);
  }
}

/** Sac de mots (nombre d'occurrences), sans ponctuation en bord ni casse. */
export function sacDeMots(element: React.ReactElement): Record<string, number> {
  const sortie: string[] = [];
  textes(element, sortie);
  const sac: Record<string, number> = {};
  for (const m of sortie
    .join(" ")
    .replace(/’/g, "'")
    .split(/\s+/)
    .map((x) => x.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}%€]+$/gu, "").toLowerCase())
    .filter(Boolean)) {
    sac[m] = (sac[m] ?? 0) + 1;
  }
  return sac;
}
