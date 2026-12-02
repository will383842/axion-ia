// Objet et variables des modèles d'e-mail du RÉSEAU D'APPORTEURS (chantier Kbis, PR 1).
//
// Module pur (aucune dépendance React/serveur) : partagé par les gabarits (rendu), les
// Server Actions (validation) et l'interface. Même esprit que `texte-libre-reseau.ts`.
//
// Variables admises : `{prenom}` et `{lien}`, rien d'autre.
//   · `{prenom}` est remplacé par `remplirModele`.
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

/**
 * Remplace `{prenom}`. Sans prénom, la variable disparaît avec l'espace qui la précède
 * (« Merci {prenom}, » → « Merci, »). Le prénom est inséré tel quel, en UNE passe : une
 * accolade qu'il contiendrait n'est jamais réinterprétée.
 */
export function remplirModele(texte: string, { prenom }: { prenom: string }): string {
  const p = prenom.trim();
  if (p !== "") return texte.replace(/\{prenom\}/g, () => p);
  return texte.replace(/[ \t]*\{prenom\}/g, "");
}

const VARIABLES_ADMISES: ReadonlySet<string> = new Set(["{prenom}", "{lien}"]);

/** Les accolades non admises (`{prénom}`, `{nom}`…), dans l'ordre, sans doublon. */
export function variablesInconnues(texte: string): string[] {
  const vues: string[] = [];
  for (const m of texte.match(/\{[^{}\n]*\}/g) ?? []) {
    if (!VARIABLES_ADMISES.has(m) && !vues.includes(m)) vues.push(m);
  }
  return vues;
}
