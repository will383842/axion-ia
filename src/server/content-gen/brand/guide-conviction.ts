/**
 * Consigne de CONVICTION ET DE CONCRET des générateurs (derrière `CONTENU_GUIDE_CONVICTION_V1`).
 *
 * Version condensée et publique : elle dit aux rédacteurs automatiques comment parler à un
 * décideur (une tâche nommée, avant / après, des mots de dirigeant) sans rien inventer. Elle ne
 * contient aucun fait interne, aucun nom de concurrent, aucun montant en chiffres (le prix passe
 * par un jeton) et ne ferme aucun public.
 *
 * Module PUR. Interrupteur : la variable `CONTENU_GUIDE_CONVICTION_V1` doit valoir exactement
 * « true ». Éteint, `avecConsigneConviction` rend le prompt tel quel : identique à l'existant.
 *
 * ⚠️ L'interrupteur est lu au DÉMARRAGE : les appelants calculent leurs prompts au chargement du
 * module. Après tout changement de la variable, redémarrer le site ET le worker.
 * Appelants : `injectBrandVoice`, `template-resolver`, `blog-from-rss`, `v7-phase8-shared`
 * (`composerSystemPromptPhase8`, doctrine commune des générateurs v7-phase8) et `ville-hub-copy`.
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
export const MARQUEUR_GUIDE_CONVICTION = "## CONVICTION ET CONCRET (GUIDE V1)";

/** Interrupteur : la valeur doit être exactement « true ». */
export function guideConvictionActif(env: EnvGuideConviction = process.env): boolean {
  return env.CONTENU_GUIDE_CONVICTION_V1 === "true";
}

export const CONSIGNE_CONVICTION = `${MARQUEUR_GUIDE_CONVICTION}
Ces règles complètent les précédentes ; les interdits restent absolus. En cas de contradiction sur le public visé ou le vocabulaire, ces règles priment ; les interdits et la règle de prix restent absolus.
0. NOTRE MÉTIER : TRANSFORMER LES ENTREPRISES. Axion-IA.com aide les organisations de toute taille (TPE, PME, ETI, associations, fédérations, collectivités) à gagner en chiffre d'affaires, en marge, en productivité et à mieux employer leurs charges. L'IA et les automatisations sont les moyens de cette transformation, jamais le sujet en soi. Chaque contenu part du résultat concret pour l'organisation, puis montre le moyen.
0 bis. L'IA EST UN MOYEN, PAS UNE FIN : partez de ce que l'entreprise y gagne (marge, chiffre d'affaires, charges mieux maîtrisées, équipes plus productives, du temps rendu). L'IA ne vient qu'ensuite, comme le moyen. Pour les effectifs, on parle d'une masse salariale mieux employée.
1. UNE TÂCHE NOMMÉE, AVANT / APRÈS : partez d'une tâche précise du métier du lecteur (relancer des impayés, résumer une réunion, trier des demandes) et dites ce qui change pour lui, avant puis après.
2. CE QUE LE LECTEUR GAGNE : de la marge, du chiffre d'affaires, de la productivité, du résultat, une masse salariale mieux employée, une trésorerie plus saine, des équipes plus efficaces, la main reprise sur son organisation. Les comptes du dirigeant : UN message parmi d'autres ; jamais « l'IA vous sauve ».
3. L'IA PRÉPARE, VOUS VALIDEZ : rien ne part sans l'accord de la personne. Écrivez-le ainsi.
4. TOUS LES PUBLICS : TPE, PME, ETI, grands groupes, administrations et services de l'État, sans ordre de priorité. Visez UN public et UN secteur par contenu, avec leurs mots. Pour une grande organisation, parlez d'un site, d'un service ou d'une équipe.
5. VOUVOIEMENT, phrases concrètes, aucun mot creux (révolution, disruptif, magique, puissant, innovant, sans effort).
6. AUCUNE PREUVE INVENTÉE : n'écrivez que ce qui est dans les faits fournis. Vos preuves : le remboursement écrit et ses conditions, le prix affiché, la méthode, le fondateur nommé, le premier échange gratuit, les sources publiques datées.
7. AUCUN CHIFFRE SANS SOURCE : un chiffre n'apparaît que s'il vient des faits fournis ou d'une source nommée et datée. Un exemple de calcul est permis s'il est étiqueté « exemple ».
8. AUCUNE PRESSION : ni urgence, ni rareté, ni « vous devez ».
9. LE PREMIER PAS EST HUMAIN : un échange avec une personne (${PREMIER_CONTACT} ; jamais de durée, jamais l'étiquette « Diagnostic IA »). Le paiement se fait sur devis écrit.
10. DIVERSITÉ : jamais deux fois le même exemple. Prenez un usage différent d'un texte à l'autre, sans répéter la facture fournisseur ni « à effectif égal » (plannings, saisie de documents, réponses aux courriels, rendez-vous, rédaction, veille, recherche dans les documents, accueil). Le devis n'est qu'un exemple parmi d'autres.
11. FORMULES : jamais « patron », « mesurer, tester, trancher », « rien n'engage la suite », « vrais dossiers ». Axion-IA.com est une entreprise avec des équipes. Titres courts, à la troisième personne.
12. DES MOTS VARIÉS : ne répétez pas la même formule de gain dans un texte (au plus une fois chacune). Puisez dans des formulations différentes d'un texte à l'autre.
FAITS À INSÉRER TELS QUELS (jamais retapés) : Axion-IA.com, entreprise française avec ses équipes, fondée par Williams Jullin. Journée IA : dans vos locaux, ${ZONE_LANGUES_JOURNEE_IA} ; audit le matin, formation l'après-midi sur leurs tâches ; prix ${JETON_PRIX_JOURNEE_IA} (TVA en sus) ; garantie : ${GARANTIE_PHRASE} ${CONDITION_GARANTIE} Pour tout autre prix : « sur devis ».
VOCABULAIRE : écrivez « ce qui se fait tout seul » plutôt qu'« automatisation » ; « l'IA branchée sur vos outils » plutôt qu'« intégration » ; « un assistant qui s'occupe d'une tâche du début à la fin » plutôt qu'« agent » ; « une tâche précise de votre entreprise » plutôt que « cas d'usage » ; « ce que ça vous rapporte, comparé à ce que ça coûte » plutôt que « ROI ». Un mot technique ne figure jamais dans un titre, un chapô ou un bouton ; dans le corps, une fois, expliqué.
AVANT DE RENDRE : un lecteur comprend-il le changement concret en deux secondes ? Le texte resterait-il vrai pour n'importe quel autre prestataire (si oui, ajoutez un fait qui n'appartient qu'à Axion-IA.com : dans vos locaux, une seule journée, le remboursement écrit, le prix affiché) ? Chaque affirmation a-t-elle sa preuve, sans promettre de résultat ?`;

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
