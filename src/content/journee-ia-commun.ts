// Socle commun de La Journée IA : les textes et les calculs que partagent la
// landing `/fr/journee-ia`, l'accueil `/fr`, le nœud JSON-LD « Service » et les
// fichiers `llms*.txt`. Un seul endroit, donc une seule version de chaque phrase.
//
// 🔑 Aucun montant n'est écrit ici (ce fichier est balayé par
// `no-hardcoded-prices.spec.ts`). Le prix est un jeton, `JETON_PRIX`, que
// `remplacerJetons()` remplace par la valeur lue dans `pricing.ts`
// (`JOURNEE_IA_TIER`). Le gain de l'exemple est calculé, jamais recopié.
//
// Les apostrophes « ’ » et les espaces insécables (U+202F, U+00A0) sont ceux des
// maquettes validées : ne pas les « normaliser ».

import { JOURNEE_IA_TIER, formatAmount, formatTierPrice } from "@/content/pricing";

/** Zone d'intervention et langues, écrites partout de la même façon (décision du 13/12/2026). */
export const ZONE_LANGUES_JOURNEE_IA = "partout en France ; en français ou en anglais";

/** Le public visé, écrit partout de la même façon (décision du 13/12/2026). */
export const CIBLE_PUBLIQUE = "entreprises, associations et collectivités";

/** Pendant anglais de `CIBLE_PUBLIQUE` et de la zone (descriptions anglaises). */
const CIBLE_PUBLIC_EN = "businesses, non-profits and public bodies";
const ZONE_EN = "across France; in French or English";

/** Le jeton que les textes portent à la place du prix de la journée. */
export const JETON_PRIX = "{{PRIX}}";

/**
 * Délai de remise du rapport, valeur par défaut de l'art. 47.1 (c) des CGV, décision du 25/11/2026.
 * ⛔ Usage interne seulement (CGV, devis, console) : AUCUN texte public ne l'annonce (décision du
 * dirigeant du 20/12/2026, contre-vendeur). `tests/unit/seo/aucun-delai-rapport-public.spec.ts` le garde.
 */
export const DELAI_RAPPORT_JOURS_OUVRES = 10;

/** Délai, après la remise du rapport, pour demander le remboursement par écrit (CGV art. 47.10 f). */
export const DELAI_DEMANDE_REMBOURSEMENT_JOURS = 30;

/** Délai de réponse écrite d'Axion-IA.com à la demande (CGV art. 47.10 f). */
export const DELAI_REPONSE_REMBOURSEMENT_JOURS = 15;

/** Délai du virement, après l'acceptation de la demande (CGV art. 47.10 f). */
export const DELAI_VIREMENT_REMBOURSEMENT_JOURS = 30;

/**
 * Seuil de gains identifiés (par an, en euros HT) sous lequel la journée est remboursée intégralement.
 * Décision du dirigeant du 11/12/2026 : la règle de l'affiche Journée IA (10/12/2026) fait foi, partout.
 * Un montant FIXE, indépendant du prix de la journée (il ne se déduit plus d'un multiple).
 */
export const SEUIL_REMBOURSEMENT_EUR = 10000;

/** Le seuil écrit « 10 000 € » (mise en forme de `formatAmount`, sans « HT » : la phrase l'ajoute). Lu aussi par les pages publiques. */
export function seuilEcrit(): string {
  return formatAmount(SEUIL_REMBOURSEMENT_EUR, "fr", { compact: true });
}

/**
 * LA règle de remboursement de la Journée IA : une seule source, lue par la landing, l'accueil, les CGV,
 * les e-mails, les fiches et l'affiche des apporteurs. Un test échoue si un texte la contredit.
 * Le mot « garantie » n'y figure pas : on dit « remboursement ».
 */
export const REGLE_REMBOURSEMENT = {
  seuilGainsEur: SEUIL_REMBOURSEMENT_EUR,
  /** Ce qui est rendu : le prix de la journée, dans les limites de l’article 47.10 (f) des CGV (le détail TVA reste aux CGV, pas dans les textes publics). */
  montant:
    "intégralement (hors heures de dépassement et hors part payée par un financeur ; CGV art. 47.10 f)",
  delaiDemandeJours: DELAI_DEMANDE_REMBOURSEMENT_JOURS,
  delaiReponseJours: DELAI_REPONSE_REMBOURSEMENT_JOURS,
  delaiVirementJours: DELAI_VIREMENT_REMBOURSEMENT_JOURS,
  /** La phrase de remboursement, mot pour mot, telle qu'elle est écrite partout. */
  phrase: `Si les gains identifiés dans votre rapport n’atteignent pas ${seuilEcrit()} HT par an, la journée vous est remboursée intégralement (hors heures de dépassement ; conditions : CGV art. 47.10), sur demande écrite.`,
  /** La condition, mot pour mot. */
  condition: "Condition : le décideur et les personnes prévues sont présents pendant l’audit.",
} as const;

/** La phrase de remboursement (alias de `REGLE_REMBOURSEMENT.phrase`). */
export const GARANTIE_PHRASE = REGLE_REMBOURSEMENT.phrase;

/** La condition du remboursement (alias de `REGLE_REMBOURSEMENT.condition`). */
export const CONDITION_GARANTIE = REGLE_REMBOURSEMENT.condition;

/** Le rapport, sans délai annoncé (le délai reste aux CGV, art. 47.1 c ; décision du dirigeant du 20/12/2026). */
export const RAPPORT_COMPLET = `Vous recevez ensuite votre rapport complet : vos gains chiffrés en heures et en euros, ce qui peut vous rapporter plus, et votre plan d’action sur 90 jours.`;

/** Le rapport puis la règle de remboursement, mot pour mot. */
export const GARANTIE = `${RAPPORT_COMPLET} ${GARANTIE_PHRASE}`;

/** Seuil de gains sous lequel la journée est remboursée, en euros HT (alias de `SEUIL_REMBOURSEMENT_EUR`). */
export function seuilGarantieEur(): number {
  return SEUIL_REMBOURSEMENT_EUR;
}

/** Délai, après la journée, pour signer le devis de mise en place qui ouvre droit à la déduction (CGV art. 47.7). */
export const DELAI_DEDUCTION_JOURS = 60;

/** Taux de TVA appliqué au prix de la journée (TTC affiché sur l'affiche des apporteurs). */
export const TAUX_TVA_JOURNEE = 0.2;

/** Prix TTC de la journée, en euros, calculé depuis `pricing.ts` (jamais tapé). */
export function prixJourneeTtcEur(): number {
  if (JOURNEE_IA_TIER.priceFlat == null) {
    throw new Error("JOURNEE_IA_TIER.priceFlat est absent : le prix TTC est incalculable.");
  }
  return Math.round(JOURNEE_IA_TIER.priceFlat * (1 + TAUX_TVA_JOURNEE));
}

/** Montant minimum HT, avant déduction, du devis de projet qui ouvre droit à la déduction du prix de la Journée IA (CGV art. 47.7). */
export const SEUIL_DEVIS_DEDUCTION_EUR = 5000;

/** Plancher du coût horaire retenu pour le calcul des gains : salaire minimum horaire brut majoré de 40 % (CGV art. 47.10 b). */
export const MAJORATION_PLANCHER_COUT_HORAIRE_PCT = 40;

/** Numéro de déclaration d'activité de l'organisme de formation. */
// Même valeur que `NDA_NUMERO` (src/server/qualiopi/legal/legal-mentions.ts) : recopiée ici pour que
// `src/content` n’importe pas le domaine Qualiopi (garde `qualiopi:isolation-check`).
export const NUMERO_DECLARATION_ACTIVITE = "84381100438";

/** La mention d'enregistrement, qui ne parle jamais d'agrément. */
export const MENTION_DECLARATION_OF = `Enregistré sous le numéro ${NUMERO_DECLARATION_ACTIVITE}. Cet enregistrement ne vaut pas agrément de l’État.`;

/** Le bloc « En bref » de l'accueil (le prix est un jeton). */
export const EN_BREF_ACCUEIL = `Axion-IA.com, partenaire IA des ${CIBLE_PUBLIQUE} fondé par Williams Jullin, intervient ${ZONE_LANGUES_JOURNEE_IA}. Sa Journée IA se déroule dans les locaux de l’entreprise pour {{PRIX}}. Le matin, l’audit cartographie l’entreprise et repère ses plus gros gains, classés par priorité. L’après-midi, les équipes sont formées sur leurs propres tâches, avec une attestation par participant. Le rapport chiffre ces gains en heures et en euros. Premier pas possible : un échange gratuit et sans engagement, en visio ou par téléphone.`;

/**
 * La présentation officielle d'Axion-IA.com (décision du dirigeant, 20/11/2026, reformulée le 01/01/2027 d'après le Guide v2). SOURCE UNIQUE :
 * nœud JSON-LD `Organization`, graphe de la banque d'images, FAQ de la page À propos, citation
 * en tête de `llms.txt` et `llms-full.txt`. Ne jamais la recopier ailleurs : importer la
 * constante.
 *
 * Ce qu'elle dit, dans l'ordre : transformer les entreprises, l'IA étant le moyen (Guide v2) ; ce que
 * fait l'entreprise (audit, formation, solutions sur mesure) ; chaque prestation peut être
 * prise seule ou s'inscrire dans un plan d'ensemble ; le but, écrit comme un but et non comme
 * un résultat ; la Journée IA, offre phare. Aucun montant : le prix reste porté par le seul
 * nœud Service de la Journée IA (`JOURNEE_IA_TIER`).
 */
export const DESCRIPTION_ENTITE_FR = `Axion-IA.com est une entreprise française qui transforme les ${CIBLE_PUBLIQUE}. Elle part de leurs comptes et de leur fonctionnement réel, puis forme, met en place et accompagne le dirigeant ; l’IA est le moyen. Elle intervient ${ZONE_LANGUES_JOURNEE_IA}. Elle audite, forme selon l’entreprise et son secteur, et met en place des solutions sur mesure : implémentation, intégration, automatisation. Chaque prestation peut être prise seule ou s’inscrire dans un plan d’ensemble. Le but : plus de productivité et des coûts mieux maîtrisés ; pour les entreprises, de meilleures marges. Offre phare, pour savoir par où commencer : la Journée IA, avec un audit le matin et, l’après-midi, une formation des équipes qui s’inscrit dans l’article 4 du règlement européen sur l’IA, avec une attestation par participant.`;

/**
 * Pendant anglais de `DESCRIPTION_ENTITE_FR`, pour le même nœud `#organization`
 * (layout `seo.ts` et graphe de la banque d'images) : traduction fidèle, rien d'ajouté.
 */
export const DESCRIPTION_ENTITE_EN = `Axion-IA.com is a French company that transforms ${CIBLE_PUBLIC_EN}. It starts from their accounts and how they actually work, then trains, sets things up and supports the leader; AI is the means. ${ZONE_EN}, it audits, trains according to the company and its sector, and puts tailor-made solutions in place: implementation, integration, automation. Each service can be taken on its own or be part of an overall plan. The aim: more productivity and better-controlled costs; for companies, better margins. Flagship offer, to know where to start: La Journée IA, with an audit in the morning and, in the afternoon, team training that falls within Article 4 of the European AI regulation, with an attestation for each participant.`;

/** Version courte de la présentation, pour le nœud `WebSite` et les usages limités en longueur. */
export const DESCRIPTION_SITE_FR = `Axion-IA.com transforme les ${CIBLE_PUBLIQUE} : audit, formation, implémentation, intégration, automatisation, ${ZONE_LANGUES_JOURNEE_IA}. L’IA est le moyen. Offre phare : la Journée IA.`;

/** Pendant anglais de `DESCRIPTION_SITE_FR`, nœud `WebSite`. */
export const DESCRIPTION_SITE_EN = `Axion-IA.com transforms ${CIBLE_PUBLIC_EN}: audit, training, implementation, integration, automation, ${ZONE_EN}. AI is the means. Flagship offer: La Journée IA.`;

/** Les trois paragraphes du « En bref » de la landing (le prix est un jeton). */
export const EN_BREF_JOURNEE_IA_PARAGRAPHES = [
  `La Journée IA est une journée d’audit et de formation à l’IA, menée par Axion-IA.com dans les locaux d’une entreprise, d’une association ou d’une collectivité, ${ZONE_LANGUES_JOURNEE_IA}.`,
  "Le matin, c’est l’audit. Nous prenons la vue d’ensemble de votre entreprise, puis nous allons là où elle peut gagner le plus : ce qui la freine, ce qui lui coûte, ce qui peut lui rapporter plus. L’après-midi, les équipes sont formées sur leurs propres tâches, avec une attestation par participant.",
  `Gains chiffrés en heures et en euros dans le rapport. Prix\u202f: {{PRIX}}, remboursement écrit sous condition.`,
] as const;

/**
 * Déduction du prix de la Journée IA sur un devis d'automatisation ou d'intégration
 * (décision du dirigeant, 18/11/2026). Jamais applicable à une formation : ne l'écrire
 * sur aucune page formations. Le prix est le jeton, remplacé par `remplacerJetons()`.
 */
export const DEDUCTION_JOURNEE_IA = `Si, dans les ${DELAI_DEDUCTION_JOURS} jours après la journée, vous signez un devis de mise en place d'une automatisation ou d'une intégration recommandée dans votre rapport, et que son prix de mise en place atteint au moins ${formatAmount(SEUIL_DEVIS_DEDUCTION_EUR, "fr", { compact: true })} HT (hors abonnements, hébergement et maintenance), les {{PRIX}} de la journée sont déduits de ce devis. Une seule fois. Les formations et les audits ne sont pas concernés. Pas de déduction si la journée vous a été remboursée.`;

/**
 * Les conditions de la déduction (CGV art. 47.7), en une phrase courte pour les supports imprimés (affiche) :
 * mêmes conditions que `DEDUCTION_JOURNEE_IA`, sans le prix (qui varie : France métropolitaine, outre-mer).
 * Le non-cumul avec le remboursement y figure. Un test compare les deux phrases.
 */
export const CONDITIONS_DEDUCTION_COURT = `Déduction (CGV art. 47.7)\u202f: devis de mise en place d'une automatisation ou d'une intégration recommandée dans le rapport, signé sous ${DELAI_DEDUCTION_JOURS} jours, d'au moins ${formatAmount(SEUIL_DEVIS_DEDUCTION_EUR, "fr", { compact: true })} HT (hors abonnements, hébergement, maintenance) ; prix de la journée déduit une seule fois, jamais si la journée est remboursée.`;

/** Le chemin de la landing (préfixé par la locale au rendu : `/fr/journee-ia`). */
export const CHEMIN_JOURNEE_IA = "/journee-ia";

/** Le déroulé de la journée : le deuxième paragraphe du « En bref » de la landing. */
export const DEROULE_JOURNEE_IA = EN_BREF_JOURNEE_IA_PARAGRAPHES[1];

/**
 * Le lien vers le diagnostic, avec l'emplacement cliqué (`depuis`), recopié par
 * `/appel` dans `utm_content`.
 */
export function lienDiagnostic(depuis: string): string {
  return `/appel?rdv=diagnostic&depuis=${encodeURIComponent(depuis)}`;
}

/** Le « En bref » de la landing, d'un seul tenant (pour `llms*.txt`). */
export const EN_BREF_JOURNEE_IA = EN_BREF_JOURNEE_IA_PARAGRAPHES.join(" ");

/** La description du nœud JSON-LD « Service » de la Journée IA (le prix est un jeton). */
export const DESCRIPTION_SERVICE_JOURNEE_IA = `Audit IA et formation des équipes en une seule journée, dans une entreprise, une association ou une collectivité, ${ZONE_LANGUES_JOURNEE_IA}\u202f: le matin, l’audit. Nous prenons la vue d’ensemble de votre entreprise, puis nous allons là où elle peut gagner le plus : ce qui la freine, ce qui lui coûte, ce qui peut lui rapporter plus. L’après-midi, la formation des équipes sur leurs propres tâches, qui s’inscrit dans l’article 4 du règlement européen sur l’IA, avec une attestation de formation par participant\u202f; rapport détaillé, gains chiffrés en heures et en euros et plan d’action sur 90 jours remis ensuite. {{PRIX}}.`;

/**
 * L'exemple chiffré montré sur la landing et l'accueil. Le gain est calculé :
 * 6 heures par semaine × 45 semaines × 35 euros de l'heure.
 */
export const EXEMPLE_TYPE = {
  heuresParSemaine: 6,
  semainesTravaillees: 45,
  tauxHoraireEur: 35,
} as const;

/** Le temps payé que représente l'exemple, sur une année. */
export function gainExempleEur(): number {
  return (
    EXEMPLE_TYPE.heuresParSemaine * EXEMPLE_TYPE.semainesTravaillees * EXEMPLE_TYPE.tauxHoraireEur
  );
}

/**
 * Date de dernière mise à jour éditoriale des pages La Journée IA et accueil :
 * date visible, `WebPage.dateModified` et `FAQPage.dateModified`. Réglée le jour
 * de la fusion ; elle ne bouge que quand le contenu change.
 */
export const DATE_MISE_A_JOUR_JOURNEE_IA = "2026-12-13";

/**
 * Remplace les jetons d'un texte par leur valeur, lue dans `pricing.ts` ou
 * calculée. Lève une erreur si un jeton inconnu subsiste : un `{{…}}` ne doit
 * jamais atteindre une page, un JSON-LD ou un fichier `llms*.txt`.
 */
export function remplacerJetons(texte: string): string {
  const resolu = texte
    .replaceAll(JETON_PRIX, formatTierPrice(JOURNEE_IA_TIER, "fr"))
    .replaceAll("{{GAIN_EXEMPLE}}", formatAmount(gainExempleEur(), "fr", { compact: true }))
    .replaceAll(
      "{{TAUX_HORAIRE}}",
      formatAmount(EXEMPLE_TYPE.tauxHoraireEur, "fr", { compact: true }),
    )
    .replaceAll("{{HEURES_EXEMPLE}}", `${EXEMPLE_TYPE.heuresParSemaine} h`);
  const inconnu = resolu.match(/\{\{[^}]*\}\}/);
  if (inconnu) {
    throw new Error(`Jeton inconnu dans le texte : ${inconnu[0]}`);
  }
  return resolu;
}
