/**
 * Console V10, liste des apporteurs : les critères d'affichage (recherche, tri, filtres, colonnes).
 *
 * Tout vit dans l'adresse de la page, et le serveur fait le travail. Module pur : aucune lecture,
 * aucune donnée. Une valeur inconnue est ignorée, jamais devinée.
 */

export const TRIS = [
  { cle: "entree", libelle: "Date d'entrée", sens: "desc" },
  { cle: "nom", libelle: "Nom", sens: "asc" },
  { cle: "etat", libelle: "État", sens: "asc" },
  { cle: "pieces", libelle: "Pièces à juger", sens: "desc" },
  { cle: "entreprises", libelle: "Entreprises", sens: "desc" },
  { cle: "a_verser", libelle: "À verser", sens: "desc" },
  { cle: "verse", libelle: "Versé", sens: "desc" },
  { cle: "contrat", libelle: "Contrat depuis", sens: "desc" },
] as const;

export type CleTriListe = (typeof TRIS)[number]["cle"];
export type Sens = "asc" | "desc";

/** La colonne « Apporteur » est toujours affichée ; les autres se choisissent. */
export const COLONNES = [
  { cle: "etat", libelle: "État" },
  { cle: "pieces", libelle: "Pièces à juger" },
  { cle: "entreprises", libelle: "Entreprises" },
  { cle: "a_verser", libelle: "À verser" },
  { cle: "verse", libelle: "Versé" },
  { cle: "entree", libelle: "Entrée" },
  { cle: "contrat", libelle: "Contrat depuis" },
  { cle: "page", libelle: "Page (onglet Sous contrat)" },
  { cle: "avenant", libelle: "Avenant (onglet Sous contrat)" },
] as const;

export type CleColonne = (typeof COLONNES)[number]["cle"];

export interface CriteresListe {
  q: string;
  tri: CleTriListe;
  sens: Sens;
  /** Ville ou code postal, cherché dans l'adresse. */
  ville: string;
  tva: "" | "franchise_293b" | "assujetti";
  parrain: "" | "avec" | "sans";
  /** Bornes d'entrée, `AAAA-MM-JJ`, jours de Paris, incluses. */
  du: string;
  au: string;
  colonnes: readonly CleColonne[];
}

type Parametres = Record<string, unknown>;

const texte = (v: unknown, max: number): string =>
  typeof v === "string" ? v.trim().slice(0, max) : "";

const jour = (v: unknown): string => {
  const t = texte(v, 10);
  const ms = /^\d{4}-\d{2}-\d{2}$/.test(t) ? Date.parse(t) : Number.NaN;
  // `Date.parse` reporte le 31 février au mois suivant : la date doit se redire à l'identique.
  return !Number.isNaN(ms) && new Date(ms).toISOString().startsWith(t) ? t : "";
};

const parmi = <T extends string>(v: unknown, permis: readonly T[]): T | "" =>
  permis.includes(v as T) ? (v as T) : "";

/**
 * `identiteSeulement` (rôle qui n'ouvre pas le dossier) : les filtres qui portent sur le contenu du
 * dossier (ville, TVA, parrain) sont ignorés, pour qu'ils ne le laissent pas deviner.
 */
export function lireCriteres(
  sp: Parametres,
  o: { identiteSeulement?: boolean } = {},
): CriteresListe {
  const tri = TRIS.find((t) => t.cle === sp["tri"]) ?? TRIS[0];
  const restreint = o.identiteSeulement === true;
  const demandees = (Array.isArray(sp["col"]) ? sp["col"] : [sp["col"]]).flatMap((v) =>
    typeof v === "string" ? v.split(",") : [],
  );
  const colonnes = COLONNES.map((c) => c.cle).filter((c) => demandees.includes(c));
  return {
    q: texte(sp["q"], 100),
    tri: tri.cle,
    sens: parmi<Sens>(sp["sens"], ["asc", "desc"]) || tri.sens,
    ville: restreint ? "" : texte(sp["ville"], 60),
    tva: restreint ? "" : parmi(sp["tva"], ["franchise_293b", "assujetti"]),
    parrain: restreint ? "" : parmi(sp["parrain"], ["avec", "sans"]),
    du: jour(sp["du"]),
    au: jour(sp["au"]),
    colonnes: colonnes.length > 0 ? colonnes : COLONNES.map((c) => c.cle),
  };
}

/** Les paramètres d'adresse qui redisent ces critères (les valeurs par défaut sont omises). */
export function parametresDe(c: CriteresListe): Record<string, string> {
  const p: Record<string, string> = {};
  if (c.q) p["q"] = c.q;
  const defaut = TRIS.find((t) => t.cle === c.tri)!.sens;
  if (c.tri !== "entree" || c.sens !== defaut) p["tri"] = c.tri;
  if (c.sens !== defaut) p["sens"] = c.sens;
  for (const cle of ["ville", "tva", "parrain", "du", "au"] as const) if (c[cle]) p[cle] = c[cle];
  if (c.colonnes.length < COLONNES.length) p["col"] = c.colonnes.join(",");
  return p;
}

export const nombreDeFiltres = (c: CriteresListe): number =>
  [c.ville, c.tva, c.parrain, c.du, c.au].filter(Boolean).length;

export function adresseListe(base: string, onglet: string, c: CriteresListe): string {
  return `${base}?${new URLSearchParams({ onglet, ...parametresDe(c) }).toString()}`;
}

export interface VueEnregistree {
  nom: string;
  /** Paramètres d'adresse, sans recherche ni numéro de page. */
  requete: string;
}
