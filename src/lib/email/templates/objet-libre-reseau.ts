// Objet et variables des modèles d'e-mail du RÉSEAU D'APPORTEURS (chantier Kbis, PR 1).
//
// Module pur (aucune dépendance React/serveur) : partagé par les gabarits (rendu), les
// Server Actions (validation) et l'interface. Même esprit que `texte-libre-reseau.ts`.
//
// Variables : `{prenom}`, `{entreprise}`, `{date}`, `{motif}`, `{personne}`, `{apporteur}` (selon le
// gabarit) et `{lien}`, rien d'autre.
//   · les six premières sont remplacées par `remplirModele`.
//   · `{lien}` n'est JAMAIS remplacé par une URL ici : l'adresse (avec son jeton) ne vit que
//     dans le `href` du bouton ; le gabarit place le bouton, ou dit « le bouton ci-dessous ».
//
// ⛔ Ce module n'écrit rien dans aucun journal.

/** Longueur maximale de l'objet réécrit (caractères). */
export const OBJET_LIBRE_MAX = 150;

export type ValidationObjetLibre =
  { ok: true; objet: string | undefined } | { ok: false; message: string };

/** Une ligne : retours à la ligne et espaces resserrés, caractères de contrôle retirés. */
function uneLigne(brut: string): string {
  return brut
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Valide l'objet réécrit reçu d'une Server Action.
 * - absent (undefined / null) : pas de réécriture, l'objet par défaut sera utilisé ;
 * - présent : sur une seule ligne, non vide, borné.
 */
export function validerObjetLibre(brut: unknown): ValidationObjetLibre {
  if (brut === undefined || brut === null) return { ok: true, objet: undefined };
  if (typeof brut !== "string") return { ok: false, message: "L'objet de l'e-mail est invalide." };
  const objet = uneLigne(brut);
  if (objet === "") return { ok: false, message: "L'objet de l'e-mail ne peut pas être vide." };
  if (objet.length > OBJET_LIBRE_MAX) {
    return {
      ok: false,
      message: `L'objet de l'e-mail est trop long (${OBJET_LIBRE_MAX} caractères au plus).`,
    };
  }
  return { ok: true, objet };
}

/** Lecture tolérante au rendu : l'objet nettoyé et borné, ou `null` (objet par défaut). */
export function objetLibreOuNull(brut: unknown): string | null {
  if (typeof brut !== "string") return null;
  const objet = uneLigne(brut).slice(0, OBJET_LIBRE_MAX).trim();
  return objet === "" ? null : objet;
}

/** Les variables d'un modèle. `{lien}` n'en est pas une : c'est le bouton, jamais une adresse. */
export const VARIABLES_MODELE = [
  "prenom",
  "entreprise",
  "date",
  "motif",
  "personne",
  "apporteur",
] as const;
export type VariableModele = (typeof VARIABLES_MODELE)[number];
export type ValeursModele = Partial<Record<VariableModele, string>>;

/** Ce que dit l'e-mail quand la valeur manque (les mêmes repli que les textes par défaut). */
const REPLI: Record<VariableModele, string> = {
  prenom: "",
  entreprise: "l'entreprise",
  date: "",
  motif: "",
  personne: "la personne que vous avez rencontrée",
  apporteur: "Une personne de notre réseau",
};

const RE_VARIABLE = new RegExp(
  `([ \\t]+(?:du|chez))?([ \\t]*)\\{(${VARIABLES_MODELE.join("|")})\\}`,
  "g",
);

/**
 * Remplace les variables, en UNE seule passe : une valeur n'est jamais réinterprétée (une accolade
 * qu'elle contiendrait est retirée, donc ni `{prenom}` ni `{lien}` ne peuvent être injectés par une
 * valeur saisie ailleurs). Une variable dont la valeur n'est pas fournie reste telle quelle.
 * Valeur vide : le repli du texte par défaut (« l'entreprise »…) ; `{prenom}`, `{date}` et `{motif}`
 * disparaissent avec l'espace qui les précède (« Merci {prenom}, » → « Merci, »), et « du {date} »
 * / « chez {entreprise} » disparaissent entiers.
 */
export function remplirModele(texte: string, valeurs: ValeursModele): string {
  return texte.replace(RE_VARIABLE, (tout, lien: string | undefined, esp: string, nom: string) => {
    const brut = valeurs[nom as VariableModele];
    if (brut === undefined) return tout;
    const v = brut.replace(/[{}]/g, "").trim();
    const repli = v === "" ? REPLI[nom as VariableModele] : v;
    if (v === "" && repli === "") return "";
    if (v === "" && nom === "entreprise" && lien && lien.trim() === "chez") return "";
    return `${lien ?? ""}${esp}${repli}`;
  });
}

const VARIABLES_PAR_DEFAUT: readonly string[] = ["{prenom}", "{lien}"];

/**
 * Les accolades non admises (`{prénom}`, `{nom}`…), dans l'ordre, sans doublon. `admises` : les
 * variables du gabarit (par défaut `{prenom}` et `{lien}`).
 */
export function variablesInconnues(
  texte: string,
  admises: readonly string[] = VARIABLES_PAR_DEFAUT,
): string[] {
  const vues: string[] = [];
  for (const m of texte.match(/\{[^{}\n]*\}/g) ?? []) {
    if (!admises.includes(m) && !vues.includes(m)) vues.push(m);
  }
  return vues;
}
