// Mise en page des textes de l'image de partage (gabarit validé le 14/12/2026). Satori ne mesure pas
// le texte : on l'estime avec une largeur moyenne par lettre de Manrope 800 (majorée), donc prudente.

/** Largeur moyenne d'un caractère de Manrope 800, en fraction du corps (majorée). */
const LARGEUR_LETTRE = 0.62;
/** Largeur disponible pour le prénom + la virgule, à gauche du portrait (x 48 → 668). */
export const LARGEUR_PRENOM_MAX = 620;
export const CORPS_PRENOM_MAX = 128;
export const CORPS_PRENOM_MIN = 40;
/** Largeur utile d'une pastille (même zone que le prénom). */
export const LARGEUR_PASTILLE_MAX = 600;
export const CORPS_PASTILLE = 27;
export const CORPS_PASTILLE_MIN = 20;
const PADDING_PASTILLE = 2 * 24;

/** Largeur estimée d'un texte de `corps` px, en px. */
export const largeurEstimee = (texte: string, corps: number): number =>
  Math.ceil([...texte].length * LARGEUR_LETTRE * corps);

/**
 * Prénom : 128 px au plus gros, réduit pour tenir en 620 px (virgule comprise) ; au-delà de 11 lettres
 * et s'il porte un tiret, coupé au tiret. Jamais sous 40 px.
 */
export function miseEnPagePrenom(prenom: string): { lignes: string[]; corps: number } {
  const lignes = prenom.length > 11 && prenom.includes("-") ? decouperAuTiret(prenom) : [prenom];
  const derniere = lignes.length - 1;
  // La virgule s'ajoute à la dernière ligne : on la compte.
  const plusLarge = Math.max(...lignes.map((l, i) => [...l].length + (i === derniere ? 1 : 0)), 1);
  const corps = Math.max(
    CORPS_PRENOM_MIN,
    Math.min(CORPS_PRENOM_MAX, Math.floor(LARGEUR_PRENOM_MAX / (plusLarge * LARGEUR_LETTRE))),
  );
  return { lignes, corps };
}

function decouperAuTiret(prenom: string): string[] {
  const milieu = prenom.length / 2;
  let coupe = -1;
  prenom.split("").forEach((c, i) => {
    if (c === "-" && (coupe === -1 || Math.abs(i - milieu) < Math.abs(coupe - milieu))) coupe = i;
  });
  return coupe === -1 ? [prenom] : [prenom.slice(0, coupe + 1), prenom.slice(coupe + 1)];
}

/** Coupe un texte en lignes qui tiennent dans `largeur` (mots entiers ; un mot seul trop large reste seul). */
function enLignes(texte: string, corps: number, largeur: number): string[] {
  const lignes: string[] = [];
  for (const mot of texte.split(" ")) {
    const courante = lignes[lignes.length - 1];
    if (courante !== undefined && largeurEstimee(`${courante} ${mot}`, corps) <= largeur) {
      lignes[lignes.length - 1] = `${courante} ${mot}`;
    } else lignes.push(mot);
  }
  return lignes;
}

/**
 * Pastille « <rôle> à <Ville> » : une ligne à 27 px si elle tient ; sinon deux lignes (rôle / « à Ville »)
 * à 27 px si chacune tient ; sinon retour à la ligne par mots à 22 px. Le texte n'est jamais tronqué.
 */
export function miseEnPagePastille(
  role: string,
  lieu: string | null,
): { lignes: string[]; corps: number } {
  const complet = lieu ? `${role} ${lieu}` : role;
  const utile = LARGEUR_PASTILLE_MAX - PADDING_PASTILLE;
  if (largeurEstimee(complet, CORPS_PASTILLE) <= utile)
    return { lignes: [complet], corps: CORPS_PASTILLE };
  const deux = lieu ? [role, lieu] : [role];
  if (largeurMax(deux, CORPS_PASTILLE) <= utile) return { lignes: deux, corps: CORPS_PASTILLE };
  return {
    lignes: deux.flatMap((l) => enLignes(l, CORPS_PASTILLE_MIN + 2, utile)),
    corps: CORPS_PASTILLE_MIN + 2,
  };
}

/** Plus grande largeur estimée d'un bloc de lignes (pour les tests de débordement). */
export const largeurMax = (lignes: readonly string[], corps: number): number =>
  Math.max(...lignes.map((l) => largeurEstimee(l, corps)));

/** Libellé de la pastille, comme la plaquette : une ligne, sans répéter la marque posée à côté (logo). */
export const rolePastille = (accord: string): string =>
  accord === "f"
    ? "Collaboratrice IA"
    : accord === "m"
      ? "Collaborateur IA"
      : "Collaborateur·rice IA";
