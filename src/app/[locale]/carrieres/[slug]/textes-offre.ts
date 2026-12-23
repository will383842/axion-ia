/**
 * Textes calculés d'une fiche d'offre et de sa page de candidature : titre et description pour Google, dates lisibles.
 * Module PUR. Le texte saisi en console n'est jamais réécrit en base : il est seulement borné à l'affichage.
 */
import { marqueComplete } from "../_v2027/cles";

export const TITRE_MAX = 60;
export const DESCRIPTION_MAX = 150;
/** Sous cette longueur, une phrase entière dit trop peu : on coupe plutôt au dernier mot. */
const DESCRIPTION_MIN = 70;
const MARQUE = "Axion-IA.com";
const SUFFIXE = ` · ${MARQUE}`;

const nettoyerFin = (s: string): string => s.replace(/[\s,;:·|&/–—-]+$/, "");

function couperAuMot(texte: string, max: number): string {
  if (texte.length <= max) return texte;
  const fenetre = texte.slice(0, max - 1);
  const espace = fenetre.lastIndexOf(" ");
  return `${nettoyerFin(espace > 0 ? fenetre.slice(0, espace) : fenetre)}…`;
}

/** Titre d'onglet : 60 signes au plus, la marque une seule fois, et retirée si elle ne tient pas. */
export function titreOngletOffre(brut: string): string {
  const texte = marqueComplete(brut).trim();
  const mentions = texte.split(MARQUE).length - 1;
  if (mentions === 1 && texte.length <= TITRE_MAX) return texte;
  const base = texte.endsWith(MARQUE) ? nettoyerFin(texte.slice(0, -MARQUE.length)) : texte;
  if (!base.includes(MARQUE) && base.length + SUFFIXE.length <= TITRE_MAX) return base + SUFFIXE;
  return couperAuMot(base, TITRE_MAX);
}

/** Description : 150 signes au plus, coupée à la dernière phrase entière, sinon au dernier mot. */
export function descriptionOffre(brut: string): string {
  const texte = marqueComplete(brut).trim();
  if (texte.length <= DESCRIPTION_MAX) return texte;
  const fenetre = texte.slice(0, DESCRIPTION_MAX);
  const fin = Math.max(...[". ", "! ", "? "].map((p) => fenetre.lastIndexOf(p)));
  return fin + 1 >= DESCRIPTION_MIN
    ? fenetre.slice(0, fin + 1)
    : couperAuMot(texte, DESCRIPTION_MAX);
}

/** Date lisible (« 13 août 2026 », « 1er août 2026 »), à l'heure de Paris. */
export function dateAnnonce(d: Date, isFr: boolean): string {
  const date = new Intl.DateTimeFormat(isFr ? "fr-FR" : "en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Paris",
  }).format(d);
  return isFr ? date.replace(/^1 /, "1er ") : date;
}

/** L'annonce montre-t-elle un vrai texte ? Sans lui, aucune donnée structurée d'offre d'emploi n'est émise. */
export function corpsAffiche(html: string): boolean {
  return html.replace(/<[^>]+>|&nbsp;/g, "").trim().length > 0;
}
