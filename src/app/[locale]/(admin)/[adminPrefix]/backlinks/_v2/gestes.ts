// Ce qu'il reste à faire, les dates et le contrôle en ligne. Fonctions pures.

import type { PilotageBacklinks, SiteBacklinks } from "@/server/backlinks/schema";
import { aUneAlerteForte, caseDe, comparerNoms, simplifier } from "./filtrer";
import { accorder, accorderAlerte, phraseGeste } from "./mots";

type Qui = "williams" | "site" | "equipe";

export interface Geste {
  cle: string;
  nom: string;
  phrase: string;
  echeance: string | null;
  lien: string | null;
  /** Le lien mène au compte (sinon à l'accueil du site). */
  surCompte: boolean;
}

export const estAdresseWeb = (href: string | null): href is string =>
  href !== null && /^https?:\/\//i.test(href);

/** Le prochain geste d'un site et qui le fait, première règle vraie ; `null` : rien à faire. */
export function gesteDe(site: SiteBacklinks): (Geste & { qui: Qui }) | null {
  const c = caseDe(site);
  const suite = site.pilotage?.suite ?? null;
  if (site.suivi !== null || c === "mis-de-cote" || (c === "idee" && !suite)) return null;

  const surCompte = estAdresseWeb(site.compte);
  const commun = {
    cle: site.cle,
    nom: site.nom,
    lien: surCompte ? site.compte : estAdresseWeb(site.url) ? site.url : null,
    surCompte,
  };
  if (suite) {
    return {
      ...commun,
      qui: suite.qui,
      phrase: phraseGeste(suite.geste),
      echeance: suite.echeance,
    };
  }
  if (aUneAlerteForte(site)) {
    const alerte = site.alertes.find((a) => a.niveau === 1)!;
    return { ...commun, qui: "williams", phrase: accorderAlerte(alerte.texte), echeance: null };
  }
  if (site.nb.attente > 0) {
    return { ...commun, qui: "site", phrase: phraseGeste("attendre-publication"), echeance: null };
  }
  return null;
}

const parEcheance = (a: Geste, b: Geste): number => {
  if (a.echeance !== b.echeance) {
    if (a.echeance === null) return 1;
    if (b.echeance === null) return -1;
    return a.echeance < b.echeance ? -1 : 1;
  }
  return comparerNoms(a, b);
};

export function gestesAFaire(sites: readonly SiteBacklinks[]): {
  williams: Geste[];
  site: Geste[];
  equipe: number;
} {
  const tous = sites.map(gesteDe).filter((g) => g !== null);
  const de = (qui: Qui) => tous.filter((g) => g.qui === qui).sort(parEcheance);
  return { williams: de("williams"), site: de("site"), equipe: de("equipe").length };
}

// ─── Dates ───────────────────────────────────────────────────────────────

const JOUR_PARIS = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Paris" });

/** Le jour `AAAA-MM-JJ` à Paris. */
export const jourParis = (maintenant: Date): string => JOUR_PARIS.format(maintenant);

const enUtc = (jour: string): number => Date.parse(`${jour}T00:00:00Z`);

/** Nombre de jours de `de` à `a` (négatif si `a` est avant). */
export const ecartJours = (de: string, a: string): number =>
  Math.round((enUtc(a) - enUtc(de)) / 86_400_000);

const format = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("fr-FR", { ...options, timeZone: "UTC" });
const JOUR_COMPLET = format({ dateStyle: "long" });
const JOUR_MOIS = format({ day: "numeric", month: "long" });
const MOIS_COURT = format({ month: "short" });

/** « 30 décembre 2026 » ; un texte qui n'est pas une date est repris tel quel. */
export function ecrireDate(valeur: string): string {
  const date = /^\d{4}-\d{2}-\d{2}/.test(valeur) ? new Date(valeur) : null;
  return date && !Number.isNaN(date.getTime())
    ? new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "Europe/Paris" }).format(date)
    : valeur;
}

export const ecrireJour = (jour: string): string => JOUR_COMPLET.format(enUtc(jour));

/** Les deux cases d'une feuille de calendrier. */
export const feuille = (jour: string): { mois: string; jour: number } => ({
  mois: MOIS_COURT.format(enUtc(jour)),
  jour: Number(jour.slice(8, 10)),
});

export function motEcheance(echeance: string | null, aujourdHui: string): string {
  if (echeance === null) return "Pas de date limite";
  const reste = ecartJours(aujourdHui, echeance);
  if (reste < 0) return `En retard de ${-reste} ${accorder(-reste, "jour", "jours")}`;
  if (reste === 0) return "Aujourd'hui";
  if (reste === 1) return "Demain";
  return `Avant le ${JOUR_MOIS.format(enUtc(echeance))}`;
}

// ─── Contrôle en ligne ───────────────────────────────────────────────────

export interface EtatControle {
  mot: string;
  tone: "destructive" | "success" | "neutral" | "outline";
  forme: "triangle" | "rond" | "carre" | "cercle";
  /** Jour du contrôle, `null` si rien n'a été contrôlé. */
  le: string | null;
  aRevoir: boolean;
}

const JOURS_AVANT_REVUE = 30;

export function etatControle(
  controle: PilotageBacklinks["controle"],
  aujourdHui: string,
): EtatControle {
  const suivies = controle ? controle.enLigne + controle.absentes + controle.nonVerifiables : 0;
  if (!controle || suivies === 0) {
    return {
      mot: "Pas encore contrôlé",
      tone: "outline",
      forme: "cercle",
      le: null,
      aRevoir: false,
    };
  }
  const commun = {
    le: controle.le,
    aRevoir: ecartJours(controle.le, aujourdHui) > JOURS_AVANT_REVUE,
  };
  const n = controle.absentes;
  if (n > 0) {
    const mot = suivies === 1 ? "Absente" : `${n} ${accorder(n, "page absente", "pages absentes")}`;
    return { ...commun, mot, tone: "destructive", forme: "triangle" };
  }
  if (controle.enLigne > 0) return { ...commun, mot: "En ligne", tone: "success", forme: "rond" };
  return { ...commun, mot: "Non vérifiable", tone: "neutral", forme: "carre" };
}

/** La fiche publiée du site : une « fiche » ou un « profil » d'abord, sinon le dernier contenu. */
export function adresseFiche(site: SiteBacklinks): string | null {
  const publies = site.contenus.filter(
    (c) => simplifier(c.etat) === "publie" && estAdresseWeb(c.url),
  );
  const fiche = publies.find((c) => /fiche|profil/.test(simplifier(c.type ?? "")));
  return (fiche ?? publies[0])?.url ?? null;
}
