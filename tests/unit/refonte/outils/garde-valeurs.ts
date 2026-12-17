/**
 * GARDE-VALEURS : liste COMMUNE des formes interdites dans le texte public des pages v2027.
 * Source : `REGISTRE-FAITS.md` (dépôt des plans), dont les sections du 16/12 (fin du trio, Bras droit IA sans
 * fonctions, Journée IA animée par l'équipe). Chaque test de page importe `trouverInterdits()`.
 * Le registre fait loi : toute nouvelle décision de Williams ajoute une ligne ICI, dans la même PR que la correction.
 */

export interface Interdit {
  nom: string;
  motif: RegExp;
}

const SP = "[\\s  ]";

/** Formes interdites, une ligne par décision du registre. */
export const INTERDITS: ReadonlyArray<Interdit> = [
  { nom: "Diagnostic IA", motif: /diagnostic\sia|ai\sdiagnosis/i },
  {
    nom: "durée du premier échange",
    motif: new RegExp(`\\b(?:30${SP}?[-–]${SP}?)?45${SP}?min`, "i"),
  },
  { nom: "4 470", motif: new RegExp(`4${SP}?470`) },
  {
    nom: "multiples (3/5/6/7 fois, ×7)",
    motif: /\b(?:[3567]|trois|cinq|six|sept)\sfois\b|[×x]\s?7\b/i,
  },
  { nom: "prix ferme", motif: /prix\sferme/i },
  { nom: "sans remise", motif: /sans remise/i },
  { nom: "tout compris", motif: /tout compris/i },
  { nom: "« à partir de » devant un prix", motif: /à partir de\s+\d/i },
  { nom: "garanti", motif: /garanti/i },
  { nom: "satisfait ou remboursé", motif: /satisfait ou rembours/i },
  { nom: "offert", motif: /\boffert/i },
  { nom: "cadeau", motif: /cadeau/i },
  {
    nom: "zone : outre-mer / étranger / métropolitaine",
    motif: /outre-mer|overseas|étranger|france métropolitaine/i,
  },
  { nom: "Grenoble", motif: /grenoble/i },
  {
    nom: "PME et TPE (ordre, formules)",
    motif: /PME\set\sTPE|TPE\set\sPME|TPE-PME|Partenaire\sIA\sdes\sPME/i,
  },
  { nom: "de 2 à 250 salariés", motif: /de 2 à 250 salariés/i },
  { nom: "heures perdues / temps perdu", motif: /heures perdues|temps perdu/i },
  { nom: "patron", motif: /\bpatrons?\b/i },
  { nom: "depuis 2023", motif: /depuis 2023/i },
  { nom: "certifié Qualiopi", motif: /certifi[ée]e?s?\squaliopi/i },
  {
    nom: "CPF / OPCO près de « Journée IA »",
    motif: /journée ia[^.]{0,120}\b(?:CPF|OPCO)\b|\b(?:CPF|OPCO)\b[^.]{0,120}journée ia/i,
  },
  {
    nom: "Williams anime / vient / dirige la journée",
    motif: /williams[^.]{0,40}(?:anime|vient|dirige la journée)/i,
  },
  { nom: "prix en chiffres écrit en dur (1 490)", motif: new RegExp(`1${SP}?490`) },
];

/** Mots du « trio » : deux ou plus dans la même phrase = interdit. */
const TRIO: ReadonlyArray<RegExp> = [/ressais/i, /devis/i, /relanc/i, /comptes? rendus?/i];

/** Fonctions qu'on ne prête jamais au Bras droit IA, à moins de 120 caractères de son nom. */
const FONCTIONS_BRAS_DROIT =
  /devis|relance|comptes? rendus?|courrier|synth[eè]se|poste par poste|gratuit|payant/i;

/** Retire les commentaires : les en-têtes documentent justement ce qu'ils interdisent. */
export function sansCommentaires(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\{\/\*[\s\S]*?\*\/\}/g, "")
    .replace(/^\s*\/\/.*$/gm, "");
}

/** Toutes les chaînes d'un objet (profondeur quelconque), pour tester `contenu-2027.ts`. */
export function textesDe(valeur: unknown): string[] {
  if (typeof valeur === "string") return [valeur];
  if (Array.isArray(valeur)) return valeur.flatMap(textesDe);
  if (valeur && typeof valeur === "object") return Object.values(valeur).flatMap(textesDe);
  return [];
}

/** Liste des violations trouvées dans `texte` (vide = conforme). */
export function trouverInterdits(texte: string): string[] {
  const trouves: string[] = [];
  for (const { nom, motif } of INTERDITS) if (motif.test(texte)) trouves.push(nom);

  for (const phrase of texte.split(/[.!?\n]+/)) {
    if (TRIO.filter((m) => m.test(phrase)).length >= 2) {
      trouves.push(`trio en série : « ${phrase.trim().slice(0, 80)} »`);
    }
  }

  for (const m of texte.matchAll(/bras droit/gi)) {
    const i = m.index ?? 0;
    const voisinage = texte.slice(Math.max(0, i - 120), i + m[0].length + 120);
    const f = voisinage.match(FONCTIONS_BRAS_DROIT);
    if (f) trouves.push(`Bras droit IA : « ${f[0]} » à moins de 120 caractères`);
  }
  return trouves;
}
