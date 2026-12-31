/**
 * Noms de normes et d'articles : leur numéro fait partie du NOM, ce n'est pas un chiffre à sourcer.
 * Liste FERMÉE préfixe + numéro. Seuls le contrôle des chiffres (`redacteur.ts`) et `estVerifiable`
 * l'appliquent : ce qu'une phrase affirme SUR la norme reste soumis au vérificateur. Module PUR.
 */

/** Suivi d'une unité (ou d'un autre chiffre collé), le numéro redevient une quantité. */
export const PAS_UNE_QUANTITE =
  "(?![\\p{L}\\p{N}]|[.,]\\p{N}|\\s?\\p{N}{3}(?!\\p{N})|\\s*(?:[%€$]|(?:k€|m€|euros?|millions?|milliards?|pour cent|heures?|jours?|semaines?|mois|ans|minutes?|pi[èe]ces?)(?!\\p{L})))";

const NORMES = new RegExp(
  `(?<![\\p{L}\\p{N}])(?:ISO\\s(?:9001|14001|45001|27001|13485|22000|50001)|IATF\\s16949|EN\\s9100)(?::(?:19|20)\\d{2})?${PAS_UNE_QUANTITE}`,
  "gu",
);

const ARTICLES_RGPD: ReadonlyArray<RegExp> = [
  new RegExp(`(?<![\\p{L}])[Aa]rticle\\s\\d{1,2}\\sdu\\sRGPD(?![\\p{L}\\p{N}])`, "gu"),
  new RegExp(`(?<![\\p{L}])RGPD,\\sart(?:\\.|icle)\\s?\\d{1,2}${PAS_UNE_QUANTITE}`, "gu"),
];

/** Remplace les chiffres des noms reconnus par des « x » : le texte garde sa longueur. */
export function masquerNormes(texte: string): string {
  return [NORMES, ...ARTICLES_RGPD].reduce(
    (t, motif) => t.replace(motif, (nom) => nom.replace(/\d/g, "x")),
    texte,
  );
}
