/**
 * Résumé BORNÉ d'une collecte de faits : pourquoi un dossier est insuffisant (ou de quoi il est fait).
 * Module pur. Il n'explique que ce que le code a constaté : aucun motif n'est déduit.
 */

import { couperTexte, extraitBorne, type ReponseModele } from "./commun";

export interface EcartFait<R extends string = string> {
  readonly enonce: string;
  readonly raison: R;
  readonly url?: string;
  /** Date de publication annoncée par le modèle. */
  readonly date?: string;
}

export type EtatRelance =
  | "sans_objet"
  | "deja_corrigee"
  | "lue"
  | "illisible"
  | "plafond_avant_appel"
  | "payee_puis_plafond"
  | "panne";

const LIBELLES_RELANCE: Readonly<Record<EtatRelance, string>> = {
  sans_objet: "aucune",
  deja_corrigee: "non faite (l'unique relance a servi à corriger le JSON)",
  lue: "faite et lue",
  illisible: "faite mais illisible",
  plafond_avant_appel: "stoppée par le plafond avant l'appel",
  payee_puis_plafond: "payée puis perdue (plafond du rôle ou du contenu dépassé)",
  panne: "interrompue par une panne de l'API",
};

const EXEMPLES_MAX = 6;
const ENONCE_MAX = 120;
const ADRESSE_MAX = 120;
/** Borne du résumé détaillé : il tient dans la colonne `preuve`, avec l'extrait brut éventuel. */
export const RESUME_COLLECTE_MAX = 2200;

export const couper = (t: string, max: number): string => {
  const net = t.replace(/\s+/g, " ").trim();
  return net.length <= max ? couperTexte(net, max) : `${couperTexte(net, max - 1)}…`;
};

/** Adresse lisible : sans protocole ni paramètres (un paramètre peut porter un jeton). */
const adresse = (url: string): string =>
  couper(url.replace(/^https?:\/\//i, "").replace(/[?#].*$/, ""), ADRESSE_MAX);

function compter(valeurs: ReadonlyArray<string>): string {
  const n = new Map<string, number>();
  for (const v of valeurs) n.set(v, (n.get(v) ?? 0) + 1);
  return [...n]
    .sort((a, b) => b[1] - a[1])
    .map(([v, c]) => `${v} ${c}`)
    .join(", ");
}

/** Un exemple par motif d'abord, puis les suivants : tous les motifs sont montrés avant une répétition. */
export function choisirExemples(ecartes: ReadonlyArray<EcartFait>): EcartFait[] {
  const vus = new Set<string>();
  const premiers = ecartes.filter((e) => !vus.has(e.raison) && vus.add(e.raison));
  return [...premiers, ...ecartes.filter((e) => !premiers.includes(e))].slice(0, EXEMPLES_MAX);
}

/** TOUS les faits écartés, une ligne chacun (énoncé court, raison, adresse) : pour la trace de l'essai. */
export function listerEcarts(ecartes: ReadonlyArray<EcartFait>): string {
  if (ecartes.length === 0) return "";
  const lignes = ecartes.map(
    (e) =>
      `- ${e.raison} : « ${couper(e.enonce, ENONCE_MAX)} »${e.url ? ` [${adresse(e.url)}]` : ""}`,
  );
  return ["faits écartés :", ...lignes].join("\n");
}

export function resumerCollecte(c: {
  readonly retenus: number;
  readonly ecartes: ReadonlyArray<EcartFait>;
  readonly reponses: ReadonlyArray<ReponseModele>;
  readonly relance: EtatRelance;
}): { readonly bilan: string; readonly detail: string } {
  // Une page vue deux fois (recherche puis lecture, 1re passe puis relance) compte une fois, au mieux.
  const pages = new Map<string, "avec" | "sans" | "non_lue">();
  for (const s of c.reponses.flatMap((r) => r.sources ?? [])) {
    const etat = s.texte === undefined ? "non_lue" : s.texte.trim() === "" ? "sans" : "avec";
    const deja = pages.get(s.url);
    if (deja === undefined || etat === "avec" || deja === "non_lue") pages.set(s.url, etat);
  }
  const nombre = (e: string) => [...pages.values()].filter((x) => x === e).length;
  const erreurs = c.reponses.flatMap((r) => r.erreursLecture ?? []);
  // Un arrêt autre que la fin normale explique une réponse vide ; le nom de l'outil vient du modèle : borné.
  const arrets = c.reponses
    .filter((r) => r.arret && r.arret !== "end_turn")
    .map((r) => {
      const outils = (r.outilsSansSuite ?? []).slice(0, 3).map((o) => couper(o, 40));
      return `${r.arret}${outils.length > 0 ? ` (outil non déclaré : ${outils.join(", ")})` : ""}`;
    });
  const motifs = compter(c.ecartes.map((e) => e.raison));
  const bilan = [
    `collecte : ${c.retenus + c.ecartes.length} fait(s) proposé(s), ${c.retenus} retenu(s), ${c.ecartes.length} écarté(s)${motifs ? ` (${motifs})` : ""}`,
    `pages lues avec texte ${nombre("avec")}, sans texte ${nombre("sans")}, trouvées mais non lues ${nombre("non_lue")}`,
    `erreurs web_fetch ${erreurs.length}${erreurs.length > 0 ? ` (${compter(erreurs)})` : ""}`,
    ...(arrets.length > 0 ? [`arrêt ${arrets.join(", ")}`] : []),
    `relance : ${LIBELLES_RELANCE[c.relance]}`,
  ].join(" ; ");
  const exemples = choisirExemples(c.ecartes).map(
    (e) =>
      `- ${e.raison} : « ${couper(e.enonce, ENONCE_MAX)} »${e.url ? ` [${adresse(e.url)}]` : ""}${e.date ? ` (date annoncée ${couper(e.date, 20)})` : ""}`,
  );
  const detail = [bilan, ...(exemples.length > 0 ? ["exemples écartés :", ...exemples] : [])];
  return {
    bilan: extraitBorne(bilan, 900),
    detail: extraitBorne(detail.join("\n"), RESUME_COLLECTE_MAX),
  };
}
