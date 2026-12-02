// Liste partagée des textes interdits (plan § 2.7, décision D13).
//
// Copiée À L'IDENTIQUE dans le Studio (`src/domaine/mots-interdits-envoi.ts`) ; les deux suites
// de tests lisent le même fichier d'exemples (`docs/epingles/contrat/textes-interdits.exemples.json`).
// Module PUR, sans dépendance : il doit pouvoir être recopié tel quel.
//
// S'applique à l'alt, la légende, le titre et le texte de l'infographie.

/** Seule page où le mot « Grenoble » est permis (page de l'implantation, D13). */
export const CHEMIN_PAGE_GRENOBLE = "/fr/implantations/auvergne-rhone-alpes/grenoble";

export type MotifInterdit =
  | "williams-seul"
  | "son-equipe"
  | "lui-meme"
  | "ou-estonie"
  | "generee-par-ia"
  | "gain-garanti"
  | "frais-de-deplacement"
  | "grenoble-hors-sa-page"
  | "prix";

export type TexteInterdit = { motif: MotifInterdit; message: string };

/** Normalise : minuscules, sans accents, apostrophes et traits d'union unifiés. */
export function normaliser(texte: string): string {
  return texte
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[’‘`´]/g, "'")
    .replace(/[‐‑‒–—-]/g, "-")
    .replace(/\s+/g, " ");
}

const RE_IA = "(?:ia|intelligence artificielle|ai)";
const REGLES: ReadonlyArray<{ motif: MotifInterdit; message: string; re: RegExp }> = [
  {
    motif: "williams-seul",
    message: "« Williams seul » : positionnement interdit",
    re: /\bwilliams?(?: jullin)? seul\b/,
  },
  {
    motif: "son-equipe",
    message: "« son équipe » : positionnement interdit",
    re: /\bson equipe\b/,
  },
  {
    motif: "lui-meme",
    message: "« lui-même » : positionnement interdit",
    re: /\blui[- ]meme\b/,
  },
  {
    motif: "gain-garanti",
    message: "« aucun gain garanti » : promesse de gain interdite",
    re: /\baucun gain garanti\b/,
  },
  {
    motif: "frais-de-deplacement",
    message: "frais de déplacement : tarifs interdits",
    re: /\bfrais de deplacements?\b/,
  },
  {
    motif: "generee-par-ia",
    message: "mention du procédé IA interdite sur le site",
    re: new RegExp(
      `\\b(?:genere|generee|generes|generees|cree|creee|crees|creees|produit|produite|produits|produites|realise|realisee|realises|realisees|fait|faite|faits|faites|dessine|dessinee|dessines|dessinees|redige|redigee|rediges|redigees|ecrit|ecrite|ecrits|ecrites)\\s+(?:automatiquement\\s+)?(?:par|avec|grace a|via)\\s+(?:l'|une? |la |de l')?\\s*${RE_IA}\\b|\\b(?:ai|ia)[- ](?:generated|genere|generee)\\b|\\bgenerated (?:by|with) ${RE_IA}\\b|\\bimages? (?:ia|ai)\\b`,
    ),
  },
];

// Un nombre suivi d'une unité monétaire, ou un mot de prix.
const RE_PRIX_MONTANT = /\d[\d\s.,]*\s*(?:€|eur\b|euros?\b|k€|k eur|\$|usd\b)/;
const RE_PRIX_MOT = /\b(?:prix|tarifs?|tarification|remises?|montants?|couts?|budgets?)\b/;

/** Vrai si le texte mentionne un prix (montant ou mot de prix). */
export function contientPrix(texte: string): boolean {
  const n = normaliser(texte);
  return RE_PRIX_MONTANT.test(n) || RE_PRIX_MOT.test(n);
}

/**
 * « OÜ » : forme sociale estonienne. Testé sur le texte NON normalisé, sinon « OÜ » deviendrait
 * le mot français « ou ». Seule la forme avec tréma est visée (« OÜ », « oü »).
 */
const RE_OU_TREMA = /(?<![\p{L}\p{N}])o[üÜ](?![\p{L}\p{N}])/iu;
const RE_ESTONIE = /\bestonie\b|\bestonien(?:ne)?s?\b/;
const RE_GRENOBLE = /\bgrenoble\b/;

/**
 * Premier texte interdit trouvé dans `texte`, ou `null`. `chemin` est la page où l'image
 * s'affiche : « Grenoble » n'est permis que sur `CHEMIN_PAGE_GRENOBLE`.
 */
export function premierTexteInterdit(texte: string, chemin: string): TexteInterdit | null {
  if (RE_OU_TREMA.test(texte.normalize("NFC"))) {
    return { motif: "ou-estonie", message: "« OÜ » : identité légale non citée" };
  }
  const n = normaliser(texte);
  if (RE_ESTONIE.test(n)) {
    return { motif: "ou-estonie", message: "« Estonie » : identité légale non citée" };
  }
  for (const r of REGLES) if (r.re.test(n)) return { motif: r.motif, message: r.message };
  if (RE_GRENOBLE.test(n) && chemin !== CHEMIN_PAGE_GRENOBLE) {
    return {
      motif: "grenoble-hors-sa-page",
      message: "« Grenoble » : permis seulement sur la page de son implantation",
    };
  }
  if (contientPrix(texte)) return { motif: "prix", message: "prix : aucun prix dans les images" };
  return null;
}
