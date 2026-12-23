/**
 * Paragraphe « Journée IA » FIGÉ des conventions archivées.
 *
 * ⛔ NE JAMAIS MODIFIER CE FICHIER. Cette chaîne est celle que portaient, mot pour mot, les
 * conventions bipartites signées sous les versions 9, 10, 11 et 12 du gabarit `convention` quand la
 * case « Journée IA » était cochée (règle du multiple du prix de la journée). Elle n'a pas changé entre le
 * 25/11/2026 (#2320, v9) et le 11/12/2026 (vérifié dans l'historique de `textes-rubriques.ts` et de
 * `journee-ia-commun.ts`, et par le verrou de `convention-garantie-journee-ia.spec.tsx`).
 *
 * Les archives l'importent d'ici, et non de `textes-rubriques.ts`, parce que
 * `TEXTE_GARANTIE_JOURNEE_IA` est VIVANT : il a été réécrit le 11/12/2026 (seuil FIXE de gains
 * par an, `SEUIL_REMBOURSEMENT_EUR`). Un gabarit figé qui lirait une constante vivante ne serait figé qu'en apparence : il
 * réécrirait l'exemplaire signé et son empreinte scellée ne correspondrait plus.
 *
 * Écrite en toutes lettres (aucune interpolation) : aucun délai ni phrase du socle commun ne peut la
 * faire bouger.
 */
export const TEXTE_GARANTIE_JOURNEE_IA_CONVENTION_V9_A_V12 =
  "Garantie de remboursement de la Journée IA (article 47.10 des conditions générales). Le rapport vous est remis sous 10 jours ouvrés après la journée. Si les gains identifiés dans votre rapport n’atteignent pas 3 fois le prix HT de la journée, vous êtes remboursé sur demande écrite. Condition : le décideur et les personnes prévues sont présents pendant l’audit. La demande se fait par écrit dans les 30 jours suivant la remise du rapport. La garantie s’applique une seule fois par entreprise et ne se cumule pas avec la déduction du prix de la journée prévue à l’article 47.7. Elle s’applique dans les conditions et limites de l’article 47.10 des conditions générales de vente.";
