/**
 * Consigne « contenu utile » des articles de blog (plan ET corps).
 *
 * But : l'article répond aux vraies questions des dirigeants et apporte trois choses
 * concrètes : un tableau (ou un modèle à copier), un calcul exprimé en HEURES, et le prix
 * de la Journée IA par son jeton. Une seule source pour les trois générateurs de blog.
 *
 * Le plan et le corps sont deux appels distincts : le bloc est ajouté au prompt système ET
 * au message utilisateur de chacun (un modèle de prompt en base peut remplacer le système).
 *
 * Prix : uniquement le jeton résolu au rendu ; `quality/price-gate.ts` bloque tout autre
 * montant en euros, même dans un exemple. Module PUR.
 */
import { JETON_PRIX_JOURNEE_IA } from "./consigne-prix";

/** Marqueur du bloc (idempotence : jamais deux fois dans un même prompt). */
export const MARQUEUR_CONTENU_UTILE = "## CONTENU UTILE POUR LE DIRIGEANT";

/**
 * Exception unique aux interdits de chiffre non sourcé des prompts de blog (identique partout).
 * Volontairement hors de `REGLE_CHIFFRES_SOURCES`, partagée avec d'autres types de contenu.
 */
export const EXCEPTION_EXEMPLE_HEURES =
  "Exception : sauf l'Exemple illustratif en heures, présenté comme une hypothèse que le lecteur remplace par ses propres chiffres, jamais comme un résultat client.";

export const CONSIGNE_CONTENU_UTILE_PLAN = `${MARQUEUR_CONTENU_UTILE} (plan)
- Au moins 3 intertitres <h2> reprennent de vraies questions de dirigeant liées au sujet : combien cela coûte, quel temps cela fait gagner, par où commencer.
- Le mot-clé principal figure naturellement dans le titre, dans le H1 et dans UN seul H2 : jamais dans les autres H2.
- Prévoyez une section qui portera un tableau HTML (<table> avec <thead> et au moins 3 lignes, OBLIGATOIRE), et une section qui portera un calcul « Exemple » exprimé en heures. Un modèle à copier (liste de contrôle, trame de message) s'y ajoute, il ne remplace pas le tableau.
- ${EXCEPTION_EXEMPLE_HEURES}`;

export const CONSIGNE_CONTENU_UTILE_CORPS = `${MARQUEUR_CONTENU_UTILE} (corps)
- TABLEAU OBLIGATOIRE : l'article contient un tableau HTML : <table> avec <thead> et au moins 3 lignes dans <tbody>, directement utilisable par le dirigeant. Pas de <caption> (il est retiré au nettoyage) : le titre du tableau va dans un <h3> ou un <p> placé juste avant. Un modèle à copier (liste de contrôle, trame de message) vient EN COMPLÉMENT, jamais à la place.
- CALCUL : un calcul étiqueté « Exemple », exprimé en HEURES (heures par semaine ou par mois, avant et après), avec les hypothèses écrites en toutes lettres. Aucun montant en euros, aucun pourcentage ni formule « X sur Y » dans ce calcul : seulement des heures. ${EXCEPTION_EXEMPLE_HEURES}
- PRIX : pour parler du prix de la Journée IA, écrivez uniquement le jeton ${JETON_PRIX_JOURNEE_IA}, jamais un montant en chiffres, même dans un exemple.
- MOT-CLÉ : le mot-clé principal apparaît naturellement, sans répétition forcée ; il figure dans UN seul H2.
- Au moins 3 intertitres <h2> répondent à de vraies questions de dirigeant (combien cela coûte, quel temps cela fait gagner, par où commencer).`;

/** Bloc complet à glisser dans un prompt : plan ou corps. */
export function consigneContenuUtile(portee: "plan" | "corps"): string {
  return portee === "plan" ? CONSIGNE_CONTENU_UTILE_PLAN : CONSIGNE_CONTENU_UTILE_CORPS;
}

/** Ajoute le bloc à un prompt, une seule fois. */
export function avecConsigneContenuUtile(prompt: string, portee: "plan" | "corps"): string {
  if (prompt.includes(MARQUEUR_CONTENU_UTILE)) return prompt;
  return `${prompt}\n\n${consigneContenuUtile(portee)}`;
}
