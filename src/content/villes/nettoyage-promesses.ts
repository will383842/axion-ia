/**
 * Retire des textes FRANÇAIS de ville les promesses non prouvées (audit GEO V2, lots L11, L38, L43) :
 * ancienne description « architectes seniors », tarifs « publics » d'offres sur devis, horizons de retour
 * sur investissement, garanties, anciens délais, « interlocuteur unique », présence ou activité passée,
 * comptes d'entreprises sans source.
 *
 * Pourquoi à la LECTURE et pas dans les ~2 160 fichiers `copy/*.ts` : la réécriture des sources toucherait
 * près de 2 000 fichiers (diff impossible à relire) et l'export depuis la base
 * (`scripts/export-villecopy-db-to-ts.ts`) réintroduirait les phrases. Appliqué dans `index.ts` (fichiers)
 * et `resolve-with-copy.ts` (base), à l'endroit où les jetons de prix sont déjà résolus.
 *
 * Champs anglais (`en`, `…En`) : un texte resté en français reçoit le nettoyage français ; un texte
 * anglais ne perd que ses DÉLAIS de devis, de réponse ou d'intervention (REFONTE-508).
 *
 * Fonction PURE et stable (la repasser ne change rien).
 * Verrouillé par `__tests__/villes-sans-promesses-non-prouvees.spec.ts`.
 */

import { accentuer } from "./accents-villes";

type Regle = readonly [RegExp, string | ((...args: string[]) => string)];

/** Aucun client n'est publié : réponse déjà en service sur les grandes villes. */
const PAS_DE_CAS_CLIENT =
  "Nous ne publions pas encore de cas client. La Journée IA part de vos tâches réelles, dans vos locaux, et son rapport chiffre les gains en heures et en euros.";
/** Question qui demande des références : toute réponse « Oui, nous… » inventerait un passé. */
const DEMANDE_DE_REFERENCES =
  /cas clients|(?<![\p{L}])références(?![\p{L}])|Avez-vous (?:l['’]|une |de l['’])expérience/iu;
const DEVIS = "Prestation sur devis écrit, après un premier échange gratuit.";
const DELAI = "Le délai est précisé au devis, selon la complexité du projet.";
const DATE = "La date d'intervention est fixée ensemble, au devis.";
const ECHANGE = "Nous pouvons en parler lors d'un premier échange.";

const majuscule = (s: string): string => s.replace(/^\p{Ll}/u, (c) => c.toUpperCase());

const appliquer = (texte: string, regles: ReadonlyArray<Regle>): string =>
  regles.reduce(
    (t, [motif, par]) => (typeof par === "string" ? t.replace(motif, par) : t.replace(motif, par)),
    texte,
  );

/** Variantes de la phrase qui remplace « un seul interlocuteur » (évite les doublons entre villes). */
const SUIVI = [
  "L'équipe d'Axion-IA.com suit votre dossier, du premier échange à la mise en place.",
  "Du premier échange à la mise en place, l'équipe d'Axion-IA.com suit votre dossier.",
  "Votre dossier est suivi par l'équipe d'Axion-IA.com, du premier échange à la mise en place.",
  "Du premier échange à la mise en place, votre dossier reste suivi par l'équipe d'Axion-IA.com.",
] as const;

/** Variante choisie d'après le texte entier (dernier argument d'un remplacement) : stable. */
function suivi(args: ReadonlyArray<string>): string {
  const texte = String(args[args.length - 1]);
  let h = 0;
  for (let i = 0; i < texte.length; i += 1) h = (h * 31 + texte.charCodeAt(i)) >>> 0;
  return SUIVI[h % SUIVI.length]!;
}

/** Fin de la phrase en cours ; un point collé à la suite (« Axion-IA.com ») ne la coupe pas. */
const RESTE_DE_PHRASE = String.raw`(?:[^.!?]|[.!?](?!\s|$))*[.!?]`;

// ─── Reformulations sûres (la phrase garde son sens) ─────────────────────────

const REFORMULATIONS: ReadonlyArray<Regle> = [
  // Marque et domaine.
  [/(?<![\p{L}])Axion IA(?![\p{L}])/gu, "Axion-IA.com"],
  [/\baxion-ia\.fr\b/gu, "axion-ia.com"],
  // Parcours des consultants non prouvé.
  [
    /\b[Nn]os consultants sont d['’]anciens praticiens IA[^.!?]*/gu,
    "Nous partons de vos outils et de vos tâches réelles",
  ],
  // Horizon chiffré de retour sur investissement.
  [/(\bROI(?: (?:identifié|chiffré|quantifié|estimé))?) (?:à|sur|en) \d+ (?:mois|jours)/gu, "$1"],
  // La phrase garde la liste des lieux.
  [
    /\best notre (?:zone|terrain) d['’]intervention(?: complet)?(?=\s*[:—])/gu,
    "entre dans notre champ d'intervention",
  ],
  [/\bNos tarifs sont publics et calibrés\b/gu, "Le devis est calibré"],
  // Description de l'entreprise.
  [
    /\best (?:un )?cabinet d['’]architectes seniors en (?:intelligence artificielle|IA)\b/giu,
    "est une entreprise d'intelligence artificielle",
  ],
  [
    /(?:\bun )cabinet d['’]architectes seniors en (?:intelligence artificielle|IA)\b/giu,
    "une entreprise d'intelligence artificielle",
  ],
  [
    /\bcabinet d['’]architectes seniors en (?:intelligence artificielle|IA)\b/giu,
    "entreprise d'intelligence artificielle",
  ],
  // Retour sur investissement : ni horizon ni engagement contractuel.
  [/\s+(?:à|sur) 12\s?(?:-|à)\s?24 mois/gu, ""],
  [/\bchiffré contractuel(?:lement)?/gu, "estimé"],
  // Garanties.
  [
    /\bProtection des donn[ée]es ([^.!?]*?) garantie contractuellement\b/gu,
    (_m, de: string) =>
      `La protection des données ${de.replace("beneficiaires", "bénéficiaires")} est précisée au contrat`,
  ],
  [/, avec compensation contractuelle en cas de retard de notre fait/gu, ", fixés par écrit"],
  [/\bCréneau garanti dès\b/gu, "Créneau réservé dès"],
  [/\b([Ll]e créneau est) garanti\b/gu, "$1 réservé"],
  [/\bgarantie dès la réservation\b/gu, "fixée dès la réservation"],
  [/\bConfidentialité (?:totale )?garantie par (?=Confidentialité)/gu, ""],
  [/\bConfidentialité garantie \((Confidentialité stricte)\)/gu, "$1"],
  [/\best-elle garantie\b/gu, "est-elle assurée"],
  // Activité passée ou présence non prouvée.
  [/\b(accompagnons) régulièrement\b/gu, "pouvons accompagner"],
  [/\b(intervenons) régulièrement\b/gu, "pouvons intervenir"],
  [/\b(travaillons) régulièrement\b/gu, "pouvons travailler"],
  [/\b(animons) régulièrement\b/gu, "pouvons animer"],
  [/\b(déployons) régulièrement\b/gu, "pouvons déployer"],
  [/\b(interfaçons) régulièrement\b/gu, "pouvons interfacer"],
  [/\bque nous accompagnons(?: le plus souvent)?(?![\p{L}])/gu, "que nous pouvons accompagner"],
  [/\bun cas que nous traitons souvent\b/gu, "un cas que nous pouvons traiter"],
  [/\bun cas que nous connaissons bien\b/gu, "un cas que nous pouvons traiter"],
  [/\b(le type de projet|des cas) que nous traitons\b/gu, "$1 que nous pouvons traiter"],
  [/\s*[,—]\s*que nous connaissons en profondeur/gu, ""],
  [/\bNous connaissons les (contraintes|spécificités)\b/gu, "Nous tenons compte des $1"],
  [
    /\btous secteurs pour lesquels nous avons des cas d'usage déployés\b/gu,
    "tous secteurs où l'IA peut servir",
  ],
  [/\bsolutions IA déployées chez nos clients \p{L}+/gu, "solutions IA proposées"],
  [/ de nos clients meudonnais\b/gu, " des entreprises meudonnaises"],
  [/\bNos clients prioritaires à (\p{Lu}[\p{L}-]*) sont\b/gu, "À $1, nous visons d'abord"],
  [/\bNos déploiements \p{L}+ couvrent en priorité(?![\p{L}])/gu, "Nous visons en priorité"],
  [/\bNos déploiements \p{L}+ intègrent régulièrement\b/gu, "Nous pouvons intégrer"],
  [
    /\bNos clients (à [^.!?]{0,60}?) sont majoritairement(?![\p{L}])/gu,
    (_m, lieu: string) => `${majuscule(lieu)}, nous visons d'abord`,
  ],
  [/\bnos clients sont majoritairement(?![\p{L}])/gu, "nous visons d'abord"],
  [/\bnos missions concernent surtout(?![\p{L}])/gu, "nous visons surtout"],
  [/\bDevis public et\b/gu, "Devis écrit et"],
  [/(?<![\p{L}])Engagement ROI chiffré(?![\p{L}])/gu, "ROI estimé"],
  // Aucun retour sur investissement n'est promis « dès » la première étape.
  [
    /\bROI chiffré dès (?:le diagnostic(?: initial)?|la première restitution)(?![\p{L}])/gu,
    "ROI estimé avec vous",
  ],
  [/(?<![\p{L}])avec ROI estimé avec vous/gu, "avec un ROI estimé ensemble"],
  [/\bROI chiffré dès l['’]audit sur place sur devis/gu, "ROI estimé, audit sur place sur devis"],
  [/\ble ROI est chiffré dès la restitution(?![\p{L}])/gu, "le ROI attendu est estimé avec vous"],
  [
    /\bROI mesurable dès les premières semaines d['’]implémentation/gu,
    "ROI à mesurer après l'implémentation",
  ],
  [/\bROI mesurable dès les premières semaines(?![\p{L}])/gu, "ROI à mesurer avec vous"],
  // « ROI chiffré » se lit comme un résultat promis : le retour est une estimation.
  [/(?<![\p{L}])(ROI (?:\p{L}+ (?:et )?)?)chiffré(s?)(?![\p{L}])/gu, "$1estimé$2"],
  [
    /\bsont notre terrain(?: B2B)?(?![\p{L}])/gu,
    "accueillent des entreprises que nous pouvons accompagner",
  ],
  [/\s*—\s*notre terrain de jeu prioritaire(?![\p{L}])/gu, ""],
  [/\bNotre terrain ?: /gu, "Nous visons : "],
  [
    /\best (?:exactement )?notre terrain le plus spécifique(?![\p{L}])/gu,
    "est un terrain très spécifique",
  ],
  [/\best exactement notre terrain(?![\p{L}])/gu, "est un terrain que nous pouvons couvrir"],
  [/\best notre terrain( courant| naturel)?(?![\p{L}])/gu, "est un terrain$1"],
  [
    /\bc['’]est notre terrain principal ici(?![\p{L}])/gu,
    "c'est un terrain que nous pouvons couvrir",
  ],
  // Mention de tarifs « publics » collée à une information à garder.
  [/ (?:et tarifs publics|et de tarifs publics)(?=[.;])/gu, ""],
  [/\btarifs publics et (?=(?:un )?(?:périmètre|scope))/gu, ""],
  [/(?:avec )?grille tarifaire claire et (?=scope|périmètre)/gu, ""],
  // Phrase déjà tronquée par le retrait des montants (« … implémentation.com. »).
  [/\bLes tarifs détaillés \([^()]*\.com\./gu, "Le détail est précisé au devis."],
  [/\best une étape stratégique de nos déploiements régionaux ?: métropole/gu, "est une métropole"],
  [/\bbénéficient de nos missions\b/gu, "peuvent bénéficier de nos missions"],
  [/\bC['’]est un point central de nos missions auprès des\b/gu, "C'est un point central pour les"],
  [/\bnos audits y adressent\b/gu, "nos audits peuvent y traiter"],
  [/,? bien représentée?s? dans nos audits régionaux(?![\p{L}])/gu, ""],
  [/\bNos cas d['’]usage les plus fréquents(?![\p{L}])/gu, "Les cas d'usage à regarder"],
  [
    /\b([Cc])['’]est l['’]un de(?: nos|s) (?:cas|profils) (?:typiques|les plus fréquents)(?: (?:à|au|sur la|sur le|dans le|dans la|chez) [^:,.]+?)?(?=[:,.])/gu,
    "$1'est un besoin que nous pouvons traiter",
  ],
  [/\b([Nn]ous) travaillons avec(?![\p{L}])/gu, "$1 pouvons travailler avec"],
  [
    /\bfigurent parmi nos profils d['’]intervention récurrents(?![\p{L}])/gu,
    "sont des profils que nous pouvons accompagner",
  ],
  [/\bc['’]est notre spécialité[^.!?]*/gu, "c'est un besoin que nous pouvons traiter"],
  [/(besoin que nous pouvons traiter), où [^.!?]*/gu, "$1"],
  // Interlocuteur unique (idée retirée) : l'équipe suit le dossier.
  // Accroches : la mention tombe, la phrase sur l'équipe suit.
  [
    / : un dirigeant, un interlocuteur(?: senior)?, des décisions tenables\./gu,
    (...a) => `. ${suivi(a)}`,
  ],
  [
    /\b[Uu]n dirigeant, un interlocuteur(?: senior)?, des décisions tenables\./gu,
    (...a) => suivi(a),
  ],
  [
    /\bUn (?:seul )?interlocuteur senior(?: unique)?, des livrables sobres([^.!?]*\.)/gu,
    (...a) => `Des livrables sobres${a[1]} ${suivi(a)}`,
  ],
  [
    /À (\p{Lu}[\p{L}-]*) comme ailleurs, un même interlocuteur pilote l['’]ensemble du projet\./gu,
    "À $1 comme ailleurs, l'équipe d'Axion-IA.com suit votre dossier, du premier échange à la mise en place.",
  ],
  [
    /,? (?:— même prestataire, un seul interlocuteur|: un seul interlocuteur du design au déploiement)\./gu,
    (...a) => `. ${suivi(a)}`,
  ],
  [
    /, en français et avec un seul interlocuteur référent\./gu,
    (...a) => `, en français. ${suivi(a)}`,
  ],
  [
    /,? avec un (?:seul )?interlocuteur(?: unique| référent)* pour la mission\./gu,
    (...a) => `. ${suivi(a)}`,
  ],
  [
    new RegExp(String.raw`,? avec un interlocuteur unique et (${RESTE_DE_PHRASE})`, "gu"),
    (...a) => `, avec ${a[1]} ${suivi(a)}`,
  ],
  [
    new RegExp(
      String.raw`,? sous un seul interlocuteur(?: senior)?(?![\p{L}])(${RESTE_DE_PHRASE})`,
      "gu",
    ),
    (...a) => `${a[1]} ${suivi(a)}`,
  ],
  [/\bassurés par un seul interlocuteur\b/gu, "assurés par l'équipe d'Axion-IA.com"],
  [
    /, un seul interlocuteur du design à la mise en production\./gu,
    ", l'équipe d'Axion-IA.com suit votre dossier du design à la mise en production.",
  ],
  [
    /\bUn (?:seul|même) interlocuteur,? (du design|de la maquette)\b/gu,
    "L'équipe d'Axion-IA.com suit votre dossier $1",
  ],
  [/, pas de couture entre une agence design/gu, ", sans couture entre une agence design"],
  [
    /\bUn seul interlocuteur pour le site et l['’]IA\b/gu,
    "L'équipe d'Axion-IA.com suit ensemble le site et l'IA",
  ],
  [/\bVous avez un seul interlocuteur pour\b/gu, "L'équipe d'Axion-IA.com suit votre dossier pour"],
  [
    /, avec un référent unique sur 3 à 6 mois\./gu,
    ", avec le suivi de l'équipe d'Axion-IA.com sur 3 à 6 mois.",
  ],
  // Ce que l'entreprise « maîtrise » ou « connaît » : on dit ce qu'elle fait.
  [/\b([Nn])ous maîtrisons les (contraintes)\b/gu, "$1ous tenons compte des $2"],
  [/\b([Nn])ous maîtrisons l['’]UX\/UI\b/gu, "$1ous couvrons l'UX/UI"],
  [/\bsecteurs que nous maîtrisons\b/gu, "secteurs que nous pouvons accompagner"],
  [/\b(spécifiques) que nous maîtrisons\b/gu, "$1 que nous prenons en compte"],
  [/\bque nous maîtrisons\b/gu, "que nous pouvons traiter"],
  [/\b([Nn])os consultants connaissent les processus\b/gu, "$1ous partons des processus"],
  [/\b([Nn])os consultants connaissent les deux\b/gu, "$1ous tenons compte des deux"],
  [
    /\b([Nn])os consultants connaissent le vocabulaire et les contraintes\b/gu,
    "$1ous tenons compte du vocabulaire et des contraintes",
  ],
  [/(les contraintes d['’]accès et) les environnements\b/gu, "$1 des environnements"],
  [
    /\b([Nn])os consultants connaissent les (contraintes|spécificités)\b/gu,
    "$1ous tenons compte des $2",
  ],
  // Niveau d'expérience non prouvé.
  [/: un expert senior se déplace\b/gu, ": notre équipe se déplace"],
  [/\b[Uu]n expert senior (se déplace|intervient)\b/gu, "Notre équipe $1"],
  [/\bNos experts seniors se déplacent\b/gu, "Notre équipe se déplace"],
  [/\bNos experts seniors démarrent\b/gu, "Notre équipe démarre"],
  [/\bde nos experts seniors\b/gu, "de notre équipe"],
  // Comptes d'entreprises sans source.
  [
    / — \d[\d \u00a0\u202f]* créations d['’]EI sur les \d[\d \u00a0\u202f]* établissements ouverts en \d{4}/gu,
    "",
  ],
];

/** « N établissements » : le nombre tombe (≥ 1 000, ou compte d'« actifs » quelle que soit sa taille). */
const AMORCE = String.raw`(?:(?<det>[Ll]es|[Dd]es|[Ss]es|[Aa]ux)\s+)?(?:(?:[Qq]uelque|plus de|près de|environ|soit|[Ee]nviron)\s+)?(?:[~≈]\s?)?`;
const NOMBRE_GRAND = String.raw`\d{1,3}(?:[ \u00a0\u202f]\d{3})+\+?\s+`;
const NOMBRE_ACTIF = String.raw`\d+\+?\s+(?=(?:établissements|entreprises) acti(?:fs|ves))`;
const COMPTE = new RegExp(
  String.raw`(?<![\p{L}\p{N},])(?<!\d (?:des|sur les) )${AMORCE}(?:${NOMBRE_GRAND}|${NOMBRE_ACTIF})(?<nom>établissements|entreprises)`,
  "gu",
);

function sansComptes(texte: string): string {
  return texte
    .replace(COMPTE, (...args) => {
      const { det, nom } = args[args.length - 1] as { det?: string; nom: string };
      if (det) return `${det} ${nom}`;
      return `de nombreu${nom === "entreprises" ? "ses" : "x"} ${nom}`;
    })
    .replace(/\bde de (nombreu)/gu, "de $1")
    .replace(/(?<![\p{L}])d['’]de (nombreu)/gu, "de $1")
    .replace(/(^|[.!?]\s+)de (nombreu)/gu, "$1De $2");
}

// ─── Délais : le morceau qui porte le délai tombe ────────────────────────────

const H2448 = String.raw`24\s?(?:-|–|à)\s?48\s?(?:h(?![\p{L}])|heures)(?: ouvrées)?`;
const SOUS_N = String.raw`sous \d+(?:\s?(?:à|-|–)\s?\d+)?\s?(?:jours?|semaines?|heures?|h)(?![\p{L}])(?:\s+(?:ouvrés?|ouvrées?|ouvres?))?(?:\s+en moyenne)?`;
const SELON = String.raw`(?:\s+selon la complexité(?: de votre projet| du projet| du périmètre)?)?(?:\s+pour un projet simple(?:\s+comme [^.;,—)]+)?)?`;
const A_UN_DELAI = new RegExp(`${H2448}|${SOUS_N}`, "iu");

const DELAIS: ReadonlyArray<Regle> = [
  // Devis : « à partir de 24-48 h » disparaît, le devis reste écrit.
  [
    new RegExp(
      String.raw`\s*\((?:(?:transmis|remis|établi|fourni) )?(?:à partir de\s+)?${H2448}${SELON}\)`,
      "giu",
    ),
    "",
  ],
  [
    new RegExp(
      String.raw`\b(est (?:remis|établi|fourni|transmis|envoyé|émis))\s+(?:à partir de|sous|en)\s+${H2448}${SELON}`,
      "gu",
    ),
    "$1 par écrit",
  ],
  [
    new RegExp(
      String.raw`\b([Dd]evis(?: ferme| chiffré| détaillé| clair| transparent| personnalisé)?)(?: (?:est )?(?:remis|établi|fourni|transmis|envoyé|émis))?\s+(?:à partir de|sous|en)\s+${H2448}${SELON}`,
      "gu",
    ),
    "$1 écrit",
  ],
  [
    new RegExp(
      String.raw`\b([Dd]evis(?: ferme| personnalisé)?)(?: (?:remis|établi|fourni|transmis|envoyé))?\s+(?:${SOUS_N})`,
      "gu",
    ),
    "$1 écrit",
  ],
  // « …, à partir de 24-48 h » en incise : seule l'incise tombe.
  [
    new RegExp(
      String.raw`,\s*(?:(?:fourni|remis|établi) )?(?:à partir de|sous)\s+${H2448}${SELON}`,
      "gu",
    ),
    "",
  ],
];

/** Morceaux devenus vides de sens une fois le délai retiré. */
const MORCEAU_ORPHELIN =
  /^(?:démarrage|engagement|intervention(?: possible| terrain)?|créneau|livré|planification|disponibilité|premier rendez-vous)$/iu;

function retirerSousN(phrase: string): string {
  if (!new RegExp(SOUS_N, "iu").test(phrase)) return phrase;
  const sans = phrase.replace(
    new RegExp(
      String.raw`(?:,?\s*(?:généralement|habituellement))?\s*(?<![\p{L}])${SOUS_N}`,
      "giu",
    ),
    (m: string) =>
      /^,?\s*(?:généralement|habituellement)/iu.test(m) && /intervenons|intervient/iu.test(phrase)
        ? ""
        : m.replace(
            new RegExp(String.raw`(?:,?\s*(?:généralement|habituellement))?\s*${SOUS_N}`, "iu"),
            "",
          ),
  );
  const morceaux = sans.split(/([,;(—]|\s—\s)/u);
  let sortie = "";
  for (let i = 0; i < morceaux.length; i += 2) {
    const m = morceaux[i] ?? "";
    if (MORCEAU_ORPHELIN.test(m.replace(/[.!?)]+$/u, "").trim())) {
      if (m.includes(")")) sortie += ")";
      if (/[.!?]$/u.test(m)) sortie = `${sortie.replace(/\s*[,;(—]\s*$/u, "")}.`;
      continue;
    }
    sortie += (i > 0 ? (morceaux[i - 1] ?? "") : "") + m;
  }
  sortie = sortie.replace(/^\s*[,;—]\s*/u, "").trim();
  const mots = sortie
    .replace(/[.!?]$/u, "")
    .split(/\s+/u)
    .filter(Boolean);
  if (
    mots.length < 3 ||
    /:\s*[.!?]?$/u.test(sortie) ||
    /(?:planifiée?s?|cadrée?s?|généralement)\.$/u.test(sortie) ||
    /créneau prioritaire est (?:possible|disponible)/u.test(sortie) ||
    /^(?:après|puis|et)\b/iu.test(sortie) ||
    /\b(?:est|sont|en)\.?$/u.test(sortie)
  )
    return DATE;
  return majuscule(sortie);
}

/** Traite une phrase qui portait encore un délai après les reformulations. */
function sansDelai(phrase: string): string {
  if (!A_UN_DELAI.test(phrase)) return phrase;
  // Une phrase qui PARLE du délai est remplacée en entier.
  if (/(?<![\p{L}])délai(?![\p{L}])/iu.test(phrase) && new RegExp(H2448, "iu").test(phrase))
    return DELAI;
  const p = appliquer(phrase, DELAIS);
  if (!A_UN_DELAI.test(p)) return p;
  if (new RegExp(H2448, "iu").test(p)) return DELAI;
  return retirerSousN(p);
}

// ─── Délais chiffrés restants ────────────────────────────────────────────────

const N_A_N = String.raw`\d+(?:\s?(?:à|-|–)\s?\d+)?`;
/** « sous deux semaines », « sous quelques jours » : seul le complément tombe. */
const VAGUE =
  /\s+sous (?:deux|quelques) (?:semaines|jours)(?: ouvrés)?(?: en général| généralement)?/gu;
const DANS_N_JOURS = new RegExp(
  String.raw`,?\s+dans (?:un délai de|les) ${N_A_N} jours ouvr(?:és|ables)`,
  "gu",
);
const EN_48_H = /\b(?:en|dans les) (?:24|48|72) ?h(?![\p{L}])/gu;
/** La phrase annonce elle-même un délai d'intervention : remplacée en entier. */
const DELAI_ANNONCE = new RegExp(
  String.raw`[Dd]élai(?: standard| indicatif| d['’]accès)?[^.!?]{0,60}?${N_A_N} (?:jours|semaines)|: ${N_A_N} jours ouvrés|moins d['’]une semaine`,
  "u",
);
/** Durée de réalisation annoncée en semaines (les « sprints de 2 semaines » restent). */
const DUREE_EN_SEMAINES = new RegExp(
  String.raw`(?:${N_A_N}|deux|trois) semaines (?:après|selon|entre)|(?:sur|prend généralement|comptez) \d+\s?(?:à|-|–)\s?\d+ semaines|: \d+\s?(?:à|-|–)\s?\d+ semaines|planification à ${N_A_N} semaines`,
  "u",
);
const PLANIFICATION = /audit|session|intervention|planifi|kick-off/iu;

function sansDelaiChiffre(phrase: string): string {
  if (/\?\s*$/u.test(phrase)) return phrase;
  if (DELAI_ANNONCE.test(phrase)) return DATE;
  if (DUREE_EN_SEMAINES.test(phrase)) return PLANIFICATION.test(phrase) ? DATE : DELAI;
  const sans = phrase
    .replace(VAGUE, "")
    .replace(DANS_N_JOURS, "")
    .replace(/\bsuivant (?=la |le |l['’])/gu, "après ")
    .replace(EN_48_H, "par écrit");
  // Il ne reste qu'un début de phrase.
  return sans !== phrase && /généralement\.$|^Premier rendez-vous\.$/u.test(sans) ? DATE : sans;
}

/** « en quelques semaines » : délai non prouvé. Comparé à « des mois », la phrase entière change. */
function sansQuelquesSemaines(phrase: string): string {
  if (!/en quelques semaines/iu.test(phrase) || /\?\s*$/u.test(phrase)) return phrase;
  if (/en quelques semaines[^.!?]*(?<![\p{L}])(?:mois|année)(?![\p{L}])/iu.test(phrase))
    return DELAI;
  return phrase
    .replace(/,? en quelques semaines,?(?: et)? (?=sans )/giu, ", ")
    .replace(/— en quelques semaines,/giu, "—")
    .replace(/,? en quelques semaines(?![\p{L}])/giu, "")
    .replace(/ —, /gu, " — ");
}

// ─── Tarifs « publics » d'offres sur devis ───────────────────────────────────

const PROMESSE_TARIF = new RegExp(
  String.raw`(?:tarifs?|prix)\s+(?:sont\s+)?(?:publics?|affichés|transparents)|transparence tarifaire|grille tarifaire|publie une grille|devis (?:opaque|caché|à six chiffres|à négocier)|jeu de devis`,
  "iu",
);
const SUITE_TARIF =
  /^\s*(?:et )?(?:transparents?|affichés|sans (?:frais|devis|jargon|ambiguïté|engagement)|pas de (?:devis|frais)|aucun devis|choix|calibrés?|consultables?)/iu;

const TARIFS: ReadonlyArray<Regle> = [
  [
    /^.*?\bvous savez(?: exactement)? ce que vous (?:payez|engagez) avant de signer/iu,
    "Vous recevez un devis écrit avant de signer",
  ],
  [/(?<![\p{L}])à un tarif public consultable sur notre site(?![\p{L}])/giu, "sur devis écrit"],
  [/(?<![\p{L}])à (?:un )?tarifs? publics?\b/giu, "sur devis écrit"],
  [/\b(avec|et) des tarifs publics\b/gu, "$1 un devis écrit"],
];

function sansTarifsPublics(phrase: string): string {
  let p = appliquer(phrase, TARIFS);
  if (!PROMESSE_TARIF.test(p)) return p;
  if (/\?\s*$/u.test(p)) return p.replace(/\b(tarifs?) publics\b/giu, "$1");
  const fin = /[.!?]$/u.exec(p)?.[0] ?? ".";
  // Découpe en morceaux ; celui qui promet tombe, ainsi que ses compléments immédiats.
  // Jamais de coupe à l'intérieur d'une parenthèse.
  const morceaux = p.replace(/[.!?]$/u, "").split(/((?:\s*[,;:—–]\s+|\s+[:—–]\s*)(?![^()]*\)))/u);
  let sortie = "";
  let tombe = false;
  for (let i = 0; i < morceaux.length; i += 2) {
    const m = morceaux[i] ?? "";
    if (PROMESSE_TARIF.test(m) || (tombe && SUITE_TARIF.test(m))) {
      tombe = true;
      continue;
    }
    tombe = false;
    sortie += (sortie ? (morceaux[i - 1] ?? ", ") : "") + m;
  }
  p = sortie.trim();
  return p.split(/\s+/u).length < 3 ? "" : `${majuscule(p)}${fin}`;
}

// ─── Phrases retirées en entier ──────────────────────────────────────────────

const PHRASES_RETIREES: ReadonlyArray<RegExp> = [
  /(?:représente(?:nt)?|c['’]est) une grande part de (?:nos|notre)(?![\p{L}])/u,
  /\bnos profils [^.!?]*surreprésentés/u,
  /\bnotre zone d['’]intervention\b/u,
  /(?:[Uu]ne grande (?:part|partie)|[Bb]eaucoup) de nos (?:audits|missions|interventions|sessions)/u,
  /\b[Nn]ous avons (?:mené|réalisé)(?![\p{L}])/u,
  /\bavec (?:lesquels|lesquelles) nous travaillons\b/u,
  /(?:cas|missions|profils clients) récent(?:s|es)(?![\p{L}])/u,
  /\brodée?s? sur\b|particulièrement rodée?s?(?![\p{L}])/u,
  /\b(?:profil|cas d['’]usage) (?:est )?(?:le|les) plus fréquents?(?![\p{L}])/u,
  /\ble profil le plus fréquent(?![\p{L}])/u,
  /\b(?:notre|nos|Axion)\b[^.!?]*(?:terrain|pôle)s? d(?:e |['’])(?:intervention|audit|formation|accompagnement|prédilection)/u,
  /(?:terrain|pôle)s? d(?:e |['’])(?:intervention|audit|formation|accompagnement|prédilection)[^.!?]*\b(?:pour Axion|Axion-IA)/u,
  /\best (?:un|l'un de nos)[^.!?]{0,40}(?:terrain|pôle) d['’](?:intervention|audit|formation)/u,
  /\bnotre (?:premier|deuxième) (?:terrain|pôle)\b/u,
  /(?:majorité|part (?:importante|significative)|[Uu]n grand nombre)[^.!?]{0,25}(?:de nos|des missions|de notre)/u,
  /\bune part (?:importante|significative) (?:des? )?(?:de nos|nos)\b/u,
  /(?:[Nn]os clients)(?: à [\p{L}' -]+?)?(?: et [^.!?]{0,40}?)? (?:sont|servent)\b/u,
  /\b[Nn]ous y déroulons\b/u,
  /\b[Nn]ous avons (?:déjà )?(?:accompagné|animé)(?![\p{L}])/u,
  /\b[Pp]arce que nous connaissons\b/u,
  /\b\d[\d \u00a0\u202f]* des \d[\d \u00a0\u202f]* établissements\b/u,
  /\bGains typiques\b/u,
];

/** « Telle agglomération est notre terrain d'intervention… » : la phrase entière est remplacée. */
const TERRAIN_COMPLET = /\best notre terrain d['’]intervention/u;

// ─── Garanties restantes (participe) ─────────────────────────────────────────

const GARANTI =
  /(?<!(?:[Dd]es|[Ll]es|[Qq]uelles|[Nn]os|[Dd]e|[Nn]otre|[Uu]ne|[Ll]a) )\bgaranti(e|s|es)?(?![\p{L}])/gu;
const SUJET_PROTEGE =
  /conformité|RGPD|AI Act|confidentialité|protection|hébergement|créneau|souverain/iu;

function sansGarantie(phrase: string): string {
  if (!SUJET_PROTEGE.test(phrase) || /\?\s*$/u.test(phrase)) return phrase;
  return phrase.replace(GARANTI, (_m, accord: string | undefined, position: number) => {
    const avant = phrase.slice(0, position);
    const s = accord ?? "";
    return /hébergement(?: (?:UE|EU|européen))?\s*$/iu.test(avant) ||
      /hébergement[^,.]*$/iu.test(avant)
      ? `prévu${s}`
      : `pris${s === "s" ? "" : s === "es" ? "es" : s} en compte`;
  });
}

// ─── Assemblage ──────────────────────────────────────────────────────────────

/** Pré-filtre : la quasi-totalité des chaînes n'a rien à nettoyer. */
const A_EXAMINER =
  /architectes|tarif|prix publics|grille|devis opaque|jeu de devis|12\s?(?:-|à)\s?24|contractuel|garanti|24\s?(?:-|–|à)\s?48|sous \d|interlocuteur|référent unique|maîtrisons|consultants connaissent|experts? seniors?|quelques semaines|régulièrement|terrain|pôle|majorité|part (?:importante|significative)|grand nombre|nos clients|nous (?:y|avons|connaissons|accompagnons)|que nous|déploiements|cas que|établissements|entreprises|(?<![\p{L}])(?:nos|notre)(?![\p{L}])|récent|rodé|fréquent|lesquel|travaillons avec|jours ouvr|semaine|sous (?:deux|quelques)|(?:24|48|72) ?h|délai|praticiens|gains typiques|\bROI\b|Axion IA|axion-ia\.fr/iu;

const DECOUPE_PHRASES = /(?<=[.!?])(?<!\b\p{Lu}\.)\s+(?=[\p{Lu}\p{N}«"(])/u;

export function nettoyerTexteVille(brut: string): string {
  const texte = accentuer(brut);
  if (!A_EXAMINER.test(texte)) return texte;
  const reformule = sansComptes(appliquer(texte, REFORMULATIONS));
  const phrases: string[] = [];
  let retirees = 0;
  for (const phrase of reformule.split(DECOUPE_PHRASES)) {
    if (PHRASES_RETIREES.some((m) => m.test(phrase))) {
      retirees += 1;
      continue;
    }
    const p = TERRAIN_COMPLET.test(phrase)
      ? "Nous intervenons partout en France, dans vos locaux."
      : sansGarantie(sansQuelquesSemaines(sansDelaiChiffre(sansDelai(sansTarifsPublics(phrase)))));
    if (p && !phrases.includes(p)) phrases.push(p);
    else retirees += 1;
  }
  let sortie = phrases.join(" ").replace(/\b([Dd]evis écrit), sur devis écrit(?![\p{L}])/gu, "$1");
  // « Oui. » seul, ou champ vidé : une réponse honnête prend la place.
  const tarifs = PROMESSE_TARIF.test(texte);
  if (!sortie) sortie = tarifs ? DEVIS : ECHANGE;
  else if (retirees > 0 && /^(?:Oui|Absolument|Tout à fait)[.!]$/u.test(sortie))
    sortie = `${sortie} ${ECHANGE}`;
  return sortie === texte ? texte : majuscule(sortie);
}

// ─── Champs anglais (REFONTE-508) ────────────────────────────────────────────

const MOTS_FRANCAIS =
  /(?<![\p{L}'’-])(?:de|des|les|pour|avec|sur|et|à|le|la|une|un|vos|aux|du|dans|nous|est|sont|en)(?![\p{L}'’-])/giu;
const MOTS_ANGLAIS = /\b(?:the|and|with|for|your|we|our|of|to|on|is|are|an|or|in)\b/giu;

/** Champ « anglais » resté en français (copie du français, ou jamais traduit). */
export function estResteEnFrancais(texte: string): boolean {
  const t = texte.replace(/logiciels? en ligne/giu, "");
  return (t.match(MOTS_FRANCAIS)?.length ?? 0) > (t.match(MOTS_ANGLAIS)?.length ?? 0);
}

const TIMELINE_EN =
  "The timeline is stated in the quote and depends on the complexity of the project.";
const H2448_EN = String.raw`(?:starting )?(?:from|within) 24(?:\s?[-–]\s?| to )48\s?(?:h\b|hours)`;
const A_24_48_EN = new RegExp(H2448_EN, "iu");

/** Retire d'une phrase anglaise le délai de devis, de réponse ou d'intervention. */
function sansDelaiAnglais(phrase: string): string {
  if (/\?\s*$/u.test(phrase)) return phrase;
  if (/\bfew weeks\b/iu.test(phrase) && /\b(?:months?|years?)\b/iu.test(phrase)) return TIMELINE_EN;
  let p = phrase
    .replace(/,?\s*\b(?:in|within) a few weeks\b/giu, "")
    .replace(/(\bsimple use case) over a few weeks\b/giu, "$1")
    .replace(/\bwithin a few working days\b/giu, "on a date agreed together");
  if (A_24_48_EN.test(p)) {
    if (/\b(?:turnaround|lead time|allow)\b|for a simple project/iu.test(p)) return TIMELINE_EN;
    p = p
      .replace(/\barrives(?= (?:from|within) 24)/giu, "is issued")
      .replace(new RegExp(String.raw`,?\s*(?<![\p{L}])${H2448_EN}`, "giu"), "")
      .trim();
    // Il ne reste qu'un début ou une fin de phrase.
    if (/^depending\b/iu.test(p) || p.split(/\s+/u).length < 4) return TIMELINE_EN;
  }
  return p;
}

function nettoyerTexteAnglais(texte: string): string {
  if (estResteEnFrancais(texte)) return nettoyerTexteVille(texte);
  const phrases = texte.split(/(?<=[.!?])\s+/u);
  const sorties = phrases.map(sansDelaiAnglais);
  if (sorties.every((p, i) => p === phrases[i])) return texte;
  return sorties.filter((p, i) => p !== TIMELINE_EN || sorties.indexOf(p) === i).join(" ");
}

function nettoyerAnglais(valeur: unknown): unknown {
  if (typeof valeur === "string") return nettoyerTexteAnglais(valeur);
  if (Array.isArray(valeur)) return valeur.map(nettoyerAnglais);
  if (valeur === null || typeof valeur !== "object") return valeur;
  const sortie: Record<string, unknown> = {};
  for (const [cle, v] of Object.entries(valeur)) sortie[cle] = nettoyerAnglais(v);
  return sortie;
}

/**
 * Applique le nettoyage à toutes les chaînes d'une copie de ville. Les champs anglais
 * (`en`, `…En`) passent par `nettoyerAnglais` ; une « raison » vidée disparaît de `whyHere`.
 */
export function nettoyerCopieVille<T>(valeur: T): T {
  if (typeof valeur === "string") return nettoyerTexteVille(valeur) as unknown as T;
  if (Array.isArray(valeur)) return valeur.map((v) => nettoyerCopieVille(v)) as unknown as T;
  if (valeur === null || typeof valeur !== "object") return valeur;
  const { q, a } = valeur as { q?: unknown; a?: unknown };
  if (
    typeof q === "string" &&
    typeof a === "string" &&
    DEMANDE_DE_REFERENCES.test(q) &&
    !/ne revendique pas/iu.test(q)
  )
    return { ...(valeur as object), q: nettoyerTexteVille(q), a: PAS_DE_CAS_CLIENT } as T;
  const sortie: Record<string, unknown> = {};
  for (const [cle, v] of Object.entries(valeur as Record<string, unknown>)) {
    if (cle === "en" || /En$/u.test(cle)) sortie[cle] = nettoyerAnglais(v);
    // Réponse de FAQ laissée vide par le retrait d'un montant (« tarifs publics » seul).
    else if (cle === "a" && typeof v === "string" && !v.trim()) sortie[cle] = DEVIS;
    else if (cle === "whyHere" && Array.isArray(v))
      sortie[cle] = (v as string[]).map((r) => nettoyerTexteVille(r)).filter((r) => r !== ECHANGE);
    else sortie[cle] = nettoyerCopieVille(v);
  }
  return sortie as T;
}
