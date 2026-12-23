/**
 * Messages Telegram de l'ouverture automatique (plan, § 4). Module PUR.
 * Français, phrases courtes : ni nom de fichier, ni jargon.
 */
import { CHEMIN_PLAN, type Defaut } from "./controle-en-ligne";

/** « vague-3 » → « vague 3 ». */
export const nomLisible = (nom: string): string => nom.replace(/^vague-(\d+)$/, "vague $1");

/** « 2026-12-24 » → « 24 décembre ». */
export function jourLisible(jour: string): string {
  return new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(new Date(`${jour}T12:00:00Z`));
}

/** Un motif technique (règle d'ouverture ou contrôle) rendu lisible. */
export const motifLisible = (motif: string): string =>
  motif
    .replace(/ \((?:h1|noindex|JSON-LD)\)/g, "")
    .replace(/adresse canonique/g, "adresse de référence")
    .replace(/vague-(\d+)/g, "vague $1")
    .replace(/\d{4}-\d{2}-\d{2}/g, (j) => jourLisible(j));

const adresse = (base: string, url: string): string => {
  if (url === CHEMIN_PLAN) return "le plan du site";
  if (url === base) return "le site";
  return url.startsWith("/") ? `${base.replace(/\/$/, "")}${url}` : url;
};

export interface Prochaine {
  nom: string;
  /** Jour prévu (AAAA-MM-JJ). */
  jour: string;
}

export function messageOuverte(e: {
  vague: string;
  pagesVague: number;
  pagesEnLigne: number;
  prochaine: Prochaine | null;
  demain: string;
}): string {
  const suite = e.prochaine
    ? `Prochaine : ${nomLisible(e.prochaine.nom)}, ${
        e.prochaine.jour === e.demain ? "demain" : `le ${jourLisible(e.prochaine.jour)}`
      } à 08:00.`
    : "C'était la dernière vague.";
  return (
    `Cas concrets : ${nomLisible(e.vague)} ouverte, ${e.pagesVague} pages contrôlées, tout est bon. ` +
    `${e.pagesEnLigne} pages en ligne. ${suite}`
  );
}

export function messageDefauts(e: {
  base: string;
  defauts: ReadonlyArray<Defaut>;
  /** Vague de la première page en défaut, si connue. */
  vague: string | null;
  /** Vague que les défauts retiennent (mode marche seulement). */
  enAttente: string | null;
}): string {
  const n = e.defauts.length;
  const exemples = e.defauts
    .slice(0, 3)
    .map((d) => `${adresse(e.base, d.url)} : ${motifLisible(d.motif)}`)
    .join(" ; ");
  return (
    `Cas concrets : ${e.enAttente ? "ouverture bloquée. " : ""}` +
    `${n} défaut${n > 1 ? "s" : ""}${e.vague ? ` sur la ${nomLisible(e.vague)}` : ""} : ${exemples}. ` +
    "Les pages en ligne restent en ligne. " +
    (e.enAttente ? `La ${nomLisible(e.enAttente)} attend. ` : "") +
    "Rien à faire de votre côté sauf si ce message revient demain."
  );
}

export const messageEssaiOuvrirait = (vague: string): string =>
  `Cas concrets, essai : aujourd'hui j'aurais ouvert la ${nomLisible(vague)}. Rien n'a été ouvert.`;

export const messageEssaiAttendrait = (vague: string | null, motif: string): string =>
  `Cas concrets, essai : ${vague ? `la ${nomLisible(vague)} attendrait` : "rien ne s'ouvrirait"}. ` +
  `Raison : ${motifLisible(motif)}. Rien n'a été ouvert.`;

export const messageControlesAnnules = (): string =>
  "Cas concrets : le contrôle n'aboutit pas, deux versions du site répondent en même temps. " +
  "Les pages en ligne restent en ligne. Rien ne s'ouvre tant que cela dure.";

export function messageRougeInstable(e: {
  base: string;
  exemple: Defaut | null;
  enAttente: string | null;
}): string {
  return (
    "Cas concrets : ouverture bloquée. Les contrôles échouent, sur des pages différentes à chaque fois. " +
    (e.exemple
      ? `Dernier exemple : ${adresse(e.base, e.exemple.url)} : ${motifLisible(e.exemple.motif)}. `
      : "") +
    "Les pages en ligne restent en ligne." +
    (e.enAttente ? ` La ${nomLisible(e.enAttente)} attend.` : "")
  );
}

export const messageEchecOuverture = (vague: string, motif: string | null = null): string =>
  `Cas concrets : la ${nomLisible(vague)} n'a pas pu s'ouvrir. ` +
  (motif ? `Raison : ${motifLisible(motif)}. ` : "") +
  "Les pages en ligne restent en ligne. Nouvel essai dans 10 minutes.";

export const MESSAGE_CONTROLE_ARRETE =
  "Cas concrets : le contrôle des pages ne tourne plus depuis plus d'un jour. " +
  "Les pages en ligne restent en ligne. Aucune nouvelle vague ne s'ouvrira tant qu'il ne tourne pas.";
