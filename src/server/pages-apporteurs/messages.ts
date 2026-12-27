/** Messages Telegram de l'ouverture automatique des pages d'apporteurs. Module PUR. Phrases courtes, sans jargon. */
import type { Defaut } from "@/server/cas-concrets/controle-en-ligne";

const exemples = (base: string, defauts: ReadonlyArray<Defaut>): string =>
  defauts
    .slice(0, 3)
    .map((d) => {
      const adresse = d.url.startsWith("/") ? `${base.replace(/\/$/, "")}${d.url}` : d.url;
      return `${adresse} : ${d.motif}`;
    })
    .join(" ; ");

export const messageOuvertes = (e: {
  vague: string;
  pages: number;
  enLigne: number;
  google: "mesure" | "date";
}): string =>
  `Pages apporteurs : ${e.pages} pages ouvertes (${e.vague.replace("-", " ")}), ${e.enLigne} en ligne. ` +
  (e.google === "date" ? "Google non mesuré, ouverture par la date. " : "") +
  "Elles seront contrôlées dans les minutes qui viennent.";

export const messageDefauts = (base: string, defauts: ReadonlyArray<Defaut>): string =>
  `Pages apporteurs : ${defauts.length} défaut(s). ${exemples(base, defauts)}. ` +
  "Les pages en ligne restent en ligne. Rien ne s'ouvre tant que cela dure.";

export const messagePageFermeeVisible = (base: string, defauts: ReadonlyArray<Defaut>): string =>
  `Pages apporteurs : une page qui doit rester fermée est visible. ${exemples(base, defauts)}. ` +
  "Les ouvertures automatiques sont ARRÊTÉES. Reprise à la main dans la console, après vérification.";

export const messageContrat = (motif: string): string =>
  `Pages apporteurs : ${motif}. Les pages en ligne restent en ligne, aucune autre ne s'ouvre.`;

export const messageGoogleAttend = (jours: number): string =>
  `Pages apporteurs : Google n'a pas encore assez pris en compte les pages ouvertes (${jours} jours). ` +
  "Le groupe suivant attend, rien n'est forcé.";

export const messageControlesAnnules = (): string =>
  "Pages apporteurs : le contrôle n'aboutit pas, deux versions du site répondent en même temps. " +
  "Rien ne s'ouvre tant que cela dure.";

export const messageRelectureRatee = (): string =>
  "Pages apporteurs : après une mise en ligne, le site n'a pas pu se remettre à jour. " +
  "Rien ne s'ouvre tant que cela dure. Nouvel essai au prochain passage.";

export const messageRougeInstable = (base: string, defauts: ReadonlyArray<Defaut>): string =>
  "Pages apporteurs : les contrôles échouent, sur des pages différentes à chaque fois. " +
  `Dernier exemple : ${exemples(base, defauts.slice(0, 1))}. Rien ne s'ouvre tant que cela dure.`;

export const messageEchecOuverture = (motif: string | null): string =>
  "Pages apporteurs : le groupe suivant n'a pas pu s'ouvrir. " +
  (motif ? `Raison : ${motif}. ` : "") +
  "Les pages en ligne restent en ligne. Nouvel essai au prochain passage.";

export const MESSAGE_CONTROLE_ARRETE =
  "Pages apporteurs : le contrôle des pages ne tourne plus depuis plus d'un jour. " +
  "Les pages en ligne restent en ligne. Aucune autre ne s'ouvrira tant qu'il ne tourne pas.";
