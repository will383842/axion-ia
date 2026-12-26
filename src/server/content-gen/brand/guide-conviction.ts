/**
 * Consigne de CONVICTION ET DE CONCRET des générateurs (derrière `CONTENU_GUIDE_CONVICTION_V1`).
 *
 * Version condensée et publique : elle dit aux rédacteurs automatiques comment parler à un
 * décideur (une tâche nommée, avant / après, des mots de dirigeant) sans rien inventer. Elle ne
 * contient aucun fait interne, aucun nom de concurrent, aucun montant en chiffres (le prix passe
 * par un jeton).
 * Positionnement : Guide de conviction v2 (fiche 1). TPE et PME de tous les métiers, plus associations,
 * fédérations, collectivités et administrations ; aucun texte pour les ETI ni les grands groupes.
 *
 * Module PUR. Interrupteur : la variable `CONTENU_GUIDE_CONVICTION_V1` doit valoir exactement
 * « true ». Éteint, `avecConsigneConviction` rend le prompt tel quel : identique à l'existant.
 *
 * ⚠️ L'interrupteur est lu au DÉMARRAGE : les appelants calculent leurs prompts au chargement du
 * module. Après tout changement de la variable, redémarrer le site ET le worker.
 * Appelants : `injectBrandVoice`, `template-resolver`, `blog-from-rss`, `v7-phase8-shared`
 * (`composerSystemPromptPhase8`, doctrine commune des générateurs v7-phase8) et `ville-hub-copy`.
 * Forme courte (`avecConsigneConvictionCourte`) : les quatre rédacteurs annexes de ville
 * (`landing-ville-cas-usage`, `-ecosystem`, `-faq-extended`, `-secteurs`).
 * Non couverts : le chatbot (éteint, hors périmètre) et tout prompt qui ne passe par aucun de ceux-là.
 */

import {
  CONDITION_GARANTIE,
  GARANTIE_PHRASE,
  ZONE_LANGUES_JOURNEE_IA,
} from "@/content/journee-ia-commun";
import { PREMIER_CONTACT } from "@/content/offre";
import { JETON_PRIX_JOURNEE_IA } from "@/server/content-gen/brand/consigne-prix";
import { formulesDuJour } from "@/server/content-gen/brand/formules-de-gain";

export type EnvGuideConviction = Readonly<Record<string, string | undefined>>;

/** Marqueur du bloc : sert à l'idempotence (jamais deux fois dans un même prompt). */
/** Phrase d'identité maison, partagée avec le vérificateur de faits de la chaîne. */
export const IDENTITE_ENTREPRISE =
  "Axion-IA.com, entreprise française avec ses équipes, fondée par Williams Jullin";

export const MARQUEUR_GUIDE_CONVICTION = "## CONVICTION ET CONCRET (GUIDE V1)";

/** Interrupteur : la valeur doit être exactement « true ». */
export function guideConvictionActif(env: EnvGuideConviction = process.env): boolean {
  return env.CONTENU_GUIDE_CONVICTION_V1 === "true";
}

export const CONSIGNE_CONVICTION = `${MARQUEUR_GUIDE_CONVICTION}
Ces règles complètent les précédentes ; les interdits restent absolus. En cas de contradiction sur le public visé ou le vocabulaire, ces règles priment ; les interdits et la règle de prix restent absolus.
0. NOTRE MÉTIER : TRANSFORMER LES ENTREPRISES. Axion-IA.com transforme et améliore les entreprises : nous partons de leurs comptes et de leur fonctionnement réel, puis nous formons, mettons en place et accompagnons le dirigeant. L'IA et les automatisations sont des moyens, jamais le sujet.
0 bis. L'IA EST UN MOYEN, PAS UNE FIN. Les cinq gains, à dire en premier, comme un but et jamais comme un résultat acquis : marges, charges de personnel plus légères, chiffre d'affaires, productivité, rentabilité. L'IA ne vient qu'ensuite.
1. L'ORDRE : le gain, puis la tâche précise du métier du lecteur (avant / après), puis le moyen. Un contenu = une situation (se développer, marges, gagner des clients, clients qui partent, trésorerie tendue, clients qui paient mal, charges de personnel trop lourdes), un métier, une tâche. Une entreprise en difficulté est un axe parmi d'autres : jamais « l'IA vous sauve », « éviter la faillite », aucune promesse de redressement.
2. LES COMPTES, EN MOTS SIMPLES : reliez le changement à une ligne des comptes (ce qui rentre, ce qui sort, ce qui reste), sans jargon comptable. Charges de personnel, deux idées au choix : leur baisse, dite ouvertement ; ou plus de chiffre d'affaires sans plus de personnel (« à effectif égal » est permis, sans le répéter). Jamais de suppression de postes annoncée ou conseillée, jamais « remplacer un salarié » ni « licencier ». Ce gain ne s'emploie pas pour les associations, groupements, collectivités et administrations : pour elles, budget tenu, délais, service rendu.
3. ACCORD HUMAIN : rien ne part sans l'accord de la personne.
4. PUBLIC : les TPE et les PME de tous les métiers, de la personne seule ou du couple qui tient son entreprise à deux jusqu'à la PME avec plusieurs services ; et les associations, fédérations, confédérations, groupements de professionnels, collectivités et administrations. Toutes les activités, aucune mise à part. Un texte vise UNE taille ; un texte général montre toute l'échelle, avec au moins un exemple de PME structurée ; jamais de ton « petit commerce ». N'écrivez aucun texte pour les ETI ni pour les grands groupes, et n'écrivez jamais qu'on ne s'en occupe pas ni qu'on refuse quelqu'un. Jamais de seuil de taille en chiffres (ni chiffre d'affaires, ni effectif).
5. VOUVOIEMENT, phrases courtes, aucun mot creux (révolution, disruptif, magique, puissant, innovant, sans effort).
6. AUCUNE PREUVE INVENTÉE : n'écrivez que ce qui est dans les faits fournis. Vos preuves : le remboursement écrit et ses conditions, le prix affiché, la méthode, le fondateur nommé, le premier échange gratuit, les sources publiques datées. Un cas concret est un exemple, étiqueté « Exemple type, non tiré d'un client réel. » ; jamais présenté comme un cas vécu.
7. AUCUN CHIFFRE SANS SOURCE : un chiffre n'apparaît que s'il vient des faits fournis ou d'une source nommée et datée. Un calcul est permis s'il est étiqueté « exemple ».
8. AUCUNE PRESSION : ni urgence, ni rareté, ni « vous devez ».
9. LE PREMIER PAS EST HUMAIN : un échange avec une personne (${PREMIER_CONTACT} ; jamais de durée). Le paiement se fait sur devis écrit.
10. OFFRES : chacune se vend seule (Journée IA, audit IA approfondi, formations IA en entreprise, automatisations, mise en place) ; aucune n'est un passage obligé. Audit IA approfondi : « sur devis, après un échange », sans montant, durée ni délai, sans la garantie (réservée à la Journée IA). Tout autre prix : « sur devis, après un échange ». Jamais « abonnement », jamais de prix par mois, jamais « Diagnostic IA », jamais de site web présenté comme une offre.
11. DIVERSITÉ : jamais deux fois le même exemple. Prenez un usage différent d'un texte à l'autre (plannings, saisie de documents, réponses aux courriels, rendez-vous, veille, relance d'impayés).
12. FORMULES : jamais « patron », « mesurer, tester, trancher », « rien n'engage la suite », « vrais dossiers », « interlocuteur unique », « heures perdues », « temps perdu », ni délai de rapport, ni date de création. Axion-IA.com est une entreprise avec des équipes.
13. DES MOTS VARIÉS : ne répétez pas la même formule de gain dans un texte (au plus une fois chacune).
FAITS À INSÉRER TELS QUELS (jamais retapés) : ${IDENTITE_ENTREPRISE}. Journée IA : dans vos locaux, ${ZONE_LANGUES_JOURNEE_IA} ; audit le matin, formation l'après-midi sur leurs tâches ; prix ${JETON_PRIX_JOURNEE_IA} (TVA en sus) ; garantie : ${GARANTIE_PHRASE} ${CONDITION_GARANTIE} Pour tout autre prix : « sur devis ».
VOCABULAIRE : écrivez « ce qui se fait tout seul » plutôt qu'« automatisation » ; « l'IA branchée sur vos outils » plutôt qu'« intégration » ; « un assistant qui s'occupe d'une tâche du début à la fin » plutôt qu'« agent » ; « une tâche précise de votre entreprise » plutôt que « cas d'usage » ; « ce que ça vous rapporte, comparé à ce que ça coûte » plutôt que « ROI ». Un mot technique ne figure jamais dans un titre, un chapô ou un bouton ; dans le corps, une fois, expliqué.
AVANT DE RENDRE : un lecteur comprend-il le changement concret en deux secondes ? Le texte resterait-il vrai pour n'importe quel autre prestataire (si oui, ajoutez un fait qui n'appartient qu'à Axion-IA.com : dans vos locaux, une seule journée, le remboursement écrit, le prix affiché) ? Chaque affirmation a-t-elle sa preuve, sans promettre de résultat ?`;

/**
 * Forme COURTE de la consigne, tirée de la complète : pour les rédacteurs de pages de ville, dont
 * les prompts sont déjà longs. Elle porte le public, les cinq gains, le premier contact, le prix et
 * les interdits. Elle contient le même marqueur (jamais deux blocs dans un prompt, quelle que soit
 * la forme déjà posée).
 */
export const CONSIGNE_CONVICTION_COURTE = `${MARQUEUR_GUIDE_CONVICTION} (forme courte)
Ces règles priment sur toute description du public ou du vocabulaire plus haut ; les interdits et la règle de prix restent absolus.
- MÉTIER : Axion-IA.com transforme et améliore les entreprises à partir de leurs comptes et de leur fonctionnement réel ; l'IA et ce qui se fait tout seul sont des moyens, jamais le sujet.
- GAINS, à dire en premier, comme un but et jamais comme un résultat acquis : marges, charges de personnel plus légères (jamais de suppression de postes), chiffre d'affaires, productivité, rentabilité. Ordre : le gain, la tâche précise du métier (avant / après), puis le moyen.
- PUBLIC : les TPE et les PME de tous les métiers, de la personne seule à la PME avec plusieurs services ; les associations, fédérations, groupements, collectivités et administrations. Un texte vise UNE taille. Jamais de seuil de taille en chiffres, jamais d'étiquette « petit commerce ».
- VOUVOIEMENT, phrases courtes ; rien ne part sans l'accord de la personne ; aucune pression, aucune urgence.
- PREUVES : n'écrivez que les faits fournis ; aucun chiffre de gain sans source ; un cas est un exemple, jamais un client réel.
- PREMIER CONTACT : ${PREMIER_CONTACT} (jamais de durée). Paiement sur devis écrit.
- PRIX : Journée IA ${JETON_PRIX_JOURNEE_IA} (TVA en sus), garantie : ${GARANTIE_PHRASE} ${CONDITION_GARANTIE} Tout autre prix : « sur devis, après un échange ».
- OFFRES : Journée IA, audit IA approfondi, formations IA en entreprise, automatisations, mise en place ; chacune se vend seule.
- INTERDITS : « abonnement », prix par mois, « Diagnostic IA », « patron », « interlocuteur unique », « heures perdues », « temps perdu », délai de rapport, date de création, mots creux (révolution, disruptif, magique, puissant, innovant).`;

/**
 * Ajoute la consigne à la fin d'un prompt. Idempotent. Éteint : rend `prompt` inchangé.
 */
export function avecConsigneConviction(
  prompt: string,
  env: EnvGuideConviction = process.env,
  graine?: string,
): string {
  if (!guideConvictionActif(env)) return prompt;
  if (prompt.includes(MARQUEUR_GUIDE_CONVICTION)) return prompt;
  const pistes = graine ? `\nPistes pour ce texte : ${formulesDuJour(graine).join(" ; ")}.` : "";
  return `${prompt}\n\n${CONSIGNE_CONVICTION}${pistes}`;
}

/**
 * Ajoute la forme courte de la consigne à la fin d'un prompt. Idempotent (rien si le marqueur,
 * court ou complet, est déjà là). Éteint : rend `prompt` inchangé.
 */
export function avecConsigneConvictionCourte(
  prompt: string,
  env: EnvGuideConviction = process.env,
): string {
  if (!guideConvictionActif(env)) return prompt;
  if (prompt.includes(MARQUEUR_GUIDE_CONVICTION)) return prompt;
  return `${prompt}\n\n${CONSIGNE_CONVICTION_COURTE}`;
}
