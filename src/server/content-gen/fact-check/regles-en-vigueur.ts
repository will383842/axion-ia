/**
 * Règles de droit, fiscales, sociales et tarifs réglementés : les reconnaître, savoir si une source
 * peut les prouver, si elles valent encore à une date, et quelles conditions elles portent.
 * Module PUR, sans import de la chaîne. Une règle ne s'écrit que confirmée par une source OFFICIELLE.
 */

const D = String.raw`(?<![\p{L}\p{N}])`;
const F = String.raw`(?![\p{L}\p{N}])`;
const mot = (source: string) => new RegExp(`${D}(?:${source})${F}`, "iu");

// ── Sources officielles ────────────────────────────────────────────────────────────────────────

/** En plus de tout `*.gouv.fr` (nom réservé à l'État, sauf data.gouv.fr) et des sites de l'Union européenne. */
const DOMAINES_OFFICIELS = [
  "service-public.fr",
  "urssaf.fr",
  "cnil.fr",
  "cre.fr",
  "energie-mediateur.fr",
  "ameli.fr",
  "net-entreprises.fr",
  "defenseurdesdroits.fr",
  "autoritedelaconcurrence.fr",
  "conseil-etat.fr",
  "courdecassation.fr",
  "conseil-constitutionnel.fr",
  "banque-france.fr",
  "insee.fr",
  "senat.fr",
  "assemblee-nationale.fr",
  "msa.fr",
  "francetravail.fr",
  "inpi.fr",
  "europa.eu",
];

export function estSourceOfficielle(url: string | null | undefined): boolean {
  let hote: string;
  try {
    hote = new URL(url ?? "").hostname.toLowerCase();
  } catch {
    return false;
  }
  // Des tiers y déposent leurs propres jeux de données : l'adresse ne dit pas qui parle.
  if (hote === "data.gouv.fr" || hote.endsWith(".data.gouv.fr")) return false;
  return (
    hote.endsWith(".gouv.fr") ||
    DOMAINES_OFFICIELS.some((d) => hote === d || hote.endsWith(`.${d}`))
  );
}

// ── Reconnaître une règle ──────────────────────────────────────────────────────────────────────

export type DomaineRegle = "fiscal" | "social" | "energie" | "donnees" | "recours" | "droit";

const DOMAINES: ReadonlyArray<readonly [DomaineRegle, RegExp]> = [
  [
    "energie",
    mot(
      "accises?|CSPE|TICFE|TICGN|TURPE|ATRD|contribution tarifaire d['’]acheminement|ARENH|tarifs? réglementés?|TRVE?|bouclier tarifaire|médiateur (?:national )?de l['’]énergie",
    ),
  ],
  [
    "fiscal",
    mot(
      "TVA|impôts?|impositions?|imposables?|taxes?|CFE|CVAE|CFC|fisc|fiscal(?:e|es|ité)?|fiscaux|franchise en base|régime (?:réel|simplifié)|facturation électronique|factures? électroniques?|amortissements? fisc\\p{L}*",
    ),
  ],
  [
    "social",
    mot(
      "URSSAF|cotisations? (?:sociales?|patronales?|salariales?)|charges sociales|SMIC|code du travail|durée légale du travail|congés payés|heures supplémentaires|CSE|DUERP|document unique|licenciements?|ruptures? conventionnelles?|arrêts? (?:maladie|de travail)|conventions? collectives?",
    ),
  ],
  ["donnees", mot("RGPD|CNIL|données (?:personnelles|à caractère personnel)")],
  [
    "recours",
    mot("médiateurs?(?! culturels?)|conciliateurs? de justice|tribuna(?:l|ux)|prud['’]hommes"),
  ],
  [
    "droit",
    mot(
      "lois? (?!des? (?:Pareto|Murphy|Moore|\\d))\\p{L}+|décrets?|arrêtés? (?:du|ministériels?|préfectora(?:l|ux))|ordonnances? du|directives? (?:européennes?|\\(UE\\))|règlements? (?:européens?|\\(UE\\))|(?:AI|IA) Act|code (?:du travail|de commerce|de la consommation|civil|pénal|de la route|de l['’](?:énergie|environnement|urbanisme)|de la (?:sécurité sociale|commande publique|santé publique)|général des impôts)|articles? [LRD]\\.? ?\\d[\\d-]*|obligations? légales?|légalement|délais? (?:léga(?:l|ux)|maxima(?:l|ux)|maximum) de paiement|indemnité forfaitaire|pénalités de retard",
    ),
  ],
];

/** Ce qui fait d'une phrase sur le droit une RÈGLE : un droit, une obligation, un seuil, une échéance. */
const NORME = mot(
  [
    "doi(?:t|vent|s)|devez|devons|devr(?:a|ont|ez)|tenue?s? de",
    "oblig\\p{L}*|impose(?:nt|ra|ront)?|exige(?:nt|ra|ront)?|interdi\\p{L}*|requ(?:is|iert|ièrent)\\p{L}*",
    "(?:peu(?:t|vent)|pouvez|pourr(?:a|ont|ez)) (?:\\p{L}+ )?(?:être |vous )?(?:saisi\\p{L}*|demander|opter|déduire|récupérer|bénéficier|contester|refuser)",
    "(?:saisir|saisissez|saisine) (?:du |de la |le |la |l['’]|un )(?:médiateur|conciliateur|tribunal|juge|CNIL)|durée légale|droit (?:à|de|au)|exonér\\p{L}*|dispens\\p{L}*|éligib\\p{L}*|déductibles?|remboursables?",
    "seuils?|plafonds?|sanction\\p{L}*|amendes?|passibles?|pénalités?",
    "trimestriel\\p{L}*|mensuel\\p{L}*|annuel\\p{L}*|chaque (?:mois|trimestre|année)|échéances?",
    "par trimestre|tous les trois mois|(?:fois|déclarations?|paiements?|versements?|acomptes?) (?:de TVA )?par (?:mois|an)",
    "(?:est|sont|sera|seront) (?:due?s?|payées?|payés?|fixée?s?|perçue?s?|applicables?|ouverte?s?|gratuite?s?)",
    "se (?:paie|paye|calcule|déclare)(?:nt)?|s['’]appliqu\\p{L}*|s['’]élèv\\p{L}*|concerne(?:nt)?",
    "taux (?:de|du|réduit|normal|plein)|prévoi(?:t|ent)|en vigueur|à compter du|à partir du|dans un délai",
  ].join("|"),
);
const NOMBRE =
  /\p{Nd}[\p{Nd}\s.,]*(?:%|€|k€|M€|euros?|ans?|mois|jours?|semaines?|salariés?|kWh|MWh|kVA)(?![\p{L}])|(?<!\p{Nd})(?:19|20)\p{Nd}{2}(?!\p{Nd})/iu;
/** « Conservez les factures dix ans » : sans mot du droit, mais une durée imposée. */
const CONSERVATION = new RegExp(
  `${D}conserv\\p{L}*${F}[^.!?]{0,60}${D}(?:factures?|pièces?|bulletins?|documents?|livres?)${F}[^.!?]{0,40}${D}ans${F}`,
  "iu",
);

/** Conseil au lecteur : il ne pose aucune règle, sauf s'il en donne le chiffre ou l'obligation. */
const CONSEIL =
  /^[«"“(\s]*(?:(?:puis|ensuite|enfin|avant tout),?\s+)?(?:ne\s+|n['’])?(?!(?:assez|chez|vous)(?!\p{L}))(?:\p{L}+ez|faites|dites)(?!\p{L})/iu;
const STATISTIQUE = mot(
  "sondages?|enquêtes?|baromètres?|\\d+(?:,\\d+)? ?% des (?:\\p{L}+ )?(?:entreprises|dirigeants|TPE|PME|salariés|Français|ménages|répondants)",
);
const OBLIGE = mot("doi(?:t|vent)|oblig\\p{L}*|interdi\\p{L}*|seuils?|exonér\\p{L}*|passibles?");
/** « 1 200 € hors taxes », « TTC » : une façon d'écrire un prix, pas une règle. */
const HORS_TAXES =
  /(?<!\p{L})(?:hors|toutes)\s+(?:taxes?|TVA)(?:\s+comprises?)?(?!\p{L})|(?<!\p{L})(?:TVA|taxes?)\s+(?:en\s+sus|comprises?|incluses?|non\s+comprises?)(?!\p{L})/giu;

/** Un texte ou une notion de droit dans la phrase : rien n'est mis sur le compte de l'organisation interne. */
const MOT_DE_LOI = mot(
  "lois?|légal\\p{L}*|décrets?|articles?|ordonnances?|directives?|règlements?|RGPD|CNIL|CSE|URSSAF|(?:AI|IA) Act|code d\\p{L}+|droits?|oblig\\p{L}*|interdi\\p{L}*|impose\\p{L}*|exig\\p{L}*|sanction\\p{L}*|amendes?|pénalités?|seuils?|plafonds?|taux|exonér\\p{L}*|dispens\\p{L}*|délais?|en vigueur|trimestriel\\p{L}*|mensuel\\p{L}*|annuel\\p{L}*|(?:chaque|par) (?:trimestre|an|année)",
);
/** Une personne de l'équipe, son comptable, ou l'outil : jamais « l'employeur » ni « l'entreprise ». */
const SUJET_INTERNE =
  "(?:personnes?|quelqu['’]un|humain|(?:expert-)?comptables?|responsables?|collègues?|équipes?|relecteurs?|relectrices?|gestionnaires?|secrétaires?|salariée?s?|dirigeante?s?|assistante?s?|outils?|logiciels?|IA|agents?|automatisations?|systèmes?|applications?|robots?)";
/** Ce que fait un contrôle ou un outil ; « déclarer », « payer », « conserver », « informer » n'y sont pas. */
const GESTE =
  "(?:valid|rel(?:ire|it|isent|ue?s?)|vérifi|contrôl|retir|masqu|anonymis|calcul|rappel|prépar|propos|class|extrai|signal|alert|rempli|pré-?rempli|corrig|approuv|confirm|compar|rapproch|repèr|repér|regard|résum|détect|affich|report|décid|tranch)\\p{L}*";
const DOIT_CONTROLER = new RegExp(
  `${D}${SUJET_INTERNE}(?:\\s+[\\p{L}'’-]+){0,3}?\\s+(?:doi(?:t|vent)|devr(?:a|ont))\\s+(?:(?:la|le|les|l['’]|toujours|aussi|d['’]abord|ensuite)\\s*)?${GESTE}`,
  "giu",
);
const DOIT_ETRE_CONTROLE = new RegExp(
  `${D}(?:doi(?:t|vent)|devr(?:a|ont))\\s+(?:toujours\\s+)?être\\s+${GESTE}(?=[^.;:]{0,60}?${D}par\\s+(?:\\p{L}+['’\\s]\\s*)?${SUJET_INTERNE}${F})`,
  "giu",
);
const VOUS_CONTROLEZ = new RegExp(`${D}(?:devez|devons)\\s+(?:toujours\\s+)?${GESTE}`, "giu");
const PARLE_DE_L_OUTIL = mot(
  "outils?|logiciels?|IA|assistante?s?|agents?|brouillons?|automatisations?",
);
const GESTE_INTERNE = new RegExp(
  `${D}${SUJET_INTERNE}(?:\\s+[\\p{L}'’-]+){0,3}?\\s+(?:(?:vous|la|le|les|l['’])\\s*)?${GESTE}${F}`,
  "iu",
);
/**
 * La phrase sans ce qui décrit le contrôle humain ou le travail de l'outil : « Le comptable doit
 * valider la TVA proposée par l'outil », « Le logiciel calcule la TVA chaque mois ». Ce qui reste est
 * jugé comme avant ; avec un mot de loi, rien n'est retiré.
 */
function sansGesteInterne(t: string): string {
  if (MOT_DE_LOI.test(t)) return t;
  let reste = t.replace(DOIT_CONTROLER, " ").replace(DOIT_ETRE_CONTROLE, " ");
  if (PARLE_DE_L_OUTIL.test(t)) reste = reste.replace(VOUS_CONTROLEZ, " ");
  return GESTE_INTERNE.test(t)
    ? reste.replace(/(?<!\p{L})(?:chaque (?:jour|semaine|mois)|échéances?)(?!\p{L})/giu, " ")
    : reste;
}

/** Le domaine de droit dont parle le texte, sans dire s'il pose une règle. */
export function domaineDeRegle(texte: string): DomaineRegle | null {
  const t = texte.replace(HORS_TAXES, " ");
  return DOMAINES.find(([, re]) => re.test(t))?.[0] ?? (CONSERVATION.test(t) ? "droit" : null);
}

/**
 * La phrase affirme-t-elle une règle ? Une question, un conseil sans chiffre et une statistique n'en
 * sont pas. « La facture porte la TVA » non plus : il faut un droit, une obligation, un seuil, un taux.
 * Le contrôle humain et le travail de l'outil n'en sont pas davantage (`sansGesteInterne`).
 */
export function estRegle(phrase: string): boolean {
  const t = phrase.replace(/\s+/g, " ").replace(HORS_TAXES, " ").trim();
  if (/\?[\s»"”)]*$/u.test(t) || domaineDeRegle(t) === null) return false;
  const chiffree = NOMBRE.test(t);
  if (CONSEIL.test(t) && !chiffree && !OBLIGE.test(t) && !CONSERVATION.test(t)) return false;
  if (STATISTIQUE.test(t) && !OBLIGE.test(t)) return false;
  return chiffree || CONSERVATION.test(t) || NORME.test(sansGesteInterne(t));
}

const COMPARE =
  "moins de|plus de|jusqu['’]à|au plus|au moins|inférieure?s?|supérieure?s?|n['’]exc[éè]d\\p{L}*|ne dépass\\p{L}*|dépass\\p{L}*|maximum|minimum|à partir de|sous";

/**
 * Une ligne de tableau, lue avec ses en-têtes (« TVA due : Moins de 4 000 € ; Paiement : Trimestriel »).
 * Un simple prix à côté d'une taxe n'est pas une règle : il faut une norme ou un seuil.
 */
export const ligneEstRegle = (ligne: string): boolean =>
  estRegle(ligne) && (NORME.test(sansGesteInterne(ligne)) || mot(COMPARE).test(ligne));

// ── Valable à cette date ? ─────────────────────────────────────────────────────────────────────

const MOIS =
  "janvier février mars avril mai juin juillet août septembre octobre novembre décembre".split(" ");
const DATE = String.raw`(?:(\d{1,2})(?:er)?\s+(${MOIS.join("|")})\s+(\d{4})|(\d{1,2})\/(\d{1,2})\/(\d{4}))`;

function dateDe(m: RegExpExecArray | RegExpMatchArray, rang: number): Date | null {
  const [jour, nom, an, j2, m2, a2] = m.slice(rang, rang + 6);
  const mois = nom ? MOIS.indexOf(nom.toLowerCase()) : Number(m2) - 1;
  const date = new Date(Date.UTC(Number(an ?? a2), mois, Number(jour ?? j2)));
  return Number.isNaN(date.getTime()) ? null : date;
}

const JUSQU_AU = new RegExp(`${D}(jusqu['’]au|avant le)\\s+${DATE}`, "giu");
const POUR_L_ANNEE = new RegExp(
  `${D}(?:en|pour|pour l['’]année|année|exercice|barème|tarifs?|taux|plafonds?|seuils?)\\s+(20\\d{2})${F}`,
  "giu",
);

/** Le texte dit lui-même qu'il ne vaut plus à cette date (« jusqu'au 31 décembre 2026 »). */
export function estPerimee(texte: string, le: Date): boolean {
  for (const m of texte.matchAll(JUSQU_AU)) {
    const fin = dateDe(m, 2);
    if (fin === null) continue;
    const dernier = fin.getTime() + (/^jusqu/i.test(m[1]!) ? 86_400_000 : 0);
    if (dernier <= le.getTime()) return true;
  }
  const annees = [...texte.matchAll(POUR_L_ANNEE)].map((m) => Number(m[1]));
  return (
    annees.length > 0 &&
    annees.every((a) => a < le.getUTCFullYear()) &&
    !/(?<!\p{L})(?:depuis|à compter|à partir|dès)(?!\p{L})/iu.test(texte)
  );
}

/** Mots porteurs (quatre lettres au moins) et sigles (TVA, CFE), réduits à leurs cinq premières lettres. */
const racines = (t: string): Set<string> => {
  const nu = t.normalize("NFD").replace(/\p{M}/gu, "");
  const mots = (nu.toLowerCase().match(/[a-z]{4,}/g) ?? []).filter(
    (m) => !/^(?:dans|pour|avec|sans|sont|vous|votre|cette|leur|elle|plus|moins|janvier)$/.test(m),
  );
  const sigles = (nu.match(/(?<![A-Za-z])[A-Z]{3}(?![A-Za-z])/g) ?? []).map((m) => m.toLowerCase());
  return new Set([...mots, ...sigles].map((m) => m.slice(0, 5)));
};
const communes = (a: Set<string>, b: Set<string>) => [...a].filter((m) => b.has(m)).length;

// ── Changement annoncé, preuve que la règle vaut aujourd'hui ──────────────────────────────────

/** « Vérifié le 1er janvier 2027 », « Dernière mise à jour : 02/01/2027 » : la page, pas la règle. */
const MISE_A_JOUR = new RegExp(
  `${D}(?:publiée?s?|mise?s? à jour|à jour|vérifiée?s?|modifiée? le|actualisée?s?|consultée?s?|datée?s?)${F}[^.!?;]{0,30}?${DATE}`,
  "giu",
);
/** Date à laquelle quelque chose commence. Les formes « franches » suffisent ; les autres veulent un verbe. */
const FRANCHE = "à compter du|à partir du|depuis le|dès le";
const JOUR_D_EFFET = new RegExp(
  String.raw`(?<!(?:avant|tard|jusqu['’]?|antérieure?s? au|d['’]ici)\s*)${D}(${FRANCHE}|au|le)\s+(?:(\d{1,2})(?:er)?\s+(${MOIS.join("|")})(?:\s+(\d{4}))?|(\d{1,2})\/(\d{1,2})\/(\d{4}))`,
  "giu",
);
const MOIS_D_EFFET = new RegExp(
  String.raw`${D}(dès|depuis|à partir de|à compter de|en|début)\s+(?:l['’](?:année|exercice)\s+|le mois de\s+)?(?:(${MOIS.join("|")})\s+)?(20\d{2})${F}`,
  "giu",
);
/** La règle prend fin, ou reçoit une autre valeur. */
const PREND_FIN = mot(
  "supprim\\p{L}*|suppression (?:du|de la|des) (?:régime|dispositif|taux|seuil|dépôt|paiement|déclaration|taxe|tarif)\\p{L}*|dispar\\p{L}*|abrog\\p{L}*|abandonn\\p{L}*|(?:prend|prendra|prennent|prendront|met|mettra|mettant) fin|fin (?:du|de la|des)(?! (?:mois|trimestre|année|exercice|semaine|contrat|période|journée))|cess(?:e|ent|era|eront|é)|(?:n['’]|ne )(?:\\p{L}+['’ ])?\\p{L}+ plus",
);
const REMPLACE = mot("remplac\\p{L}*|fixée?s? (?:à|par)");
const CHANGE = mot(
  "devien\\p{L}*|deviend\\p{L}*|pass(?:e|ent|era|eront)|chang\\p{L}*|modifi\\p{L}*|entr(?:e|ent|era|eront|ée) en vigueur|nouve(?:au|aux|l|lle|lles)|relevée?s?|abaissée?s?|s['’]appliqu\\p{L}*|désormais",
);

interface Effet {
  readonly t: number;
  readonly franc: boolean;
}
function datesDEffet(phrase: string, le: Date): Effet[] {
  const nue = phrase.replace(MISE_A_JOUR, " ");
  const franche = new RegExp(`^(?:${FRANCHE})$`, "iu");
  const jours = [...nue.matchAll(JOUR_D_EFFET)].flatMap((m): Effet[] => {
    const [, mot1 = "", jour, nom, an, j2, m2, a2] = m;
    const mois = nom ? MOIS.indexOf(nom.toLowerCase()) : Number(m2) - 1;
    const du = (a: number) => Date.UTC(a, mois, Number(jour ?? j2));
    if (an ?? a2) return [{ t: du(Number(an ?? a2)), franc: franche.test(mot1) }];
    // « au 1er janvier », sans année : le dernier passé. Ne compte que si la règle prend fin.
    const passe = du(le.getUTCFullYear());
    return PREND_FIN.test(nue) || REMPLACE.test(nue)
      ? [{ t: passe <= le.getTime() ? passe : du(le.getUTCFullYear() - 1), franc: false }]
      : [];
  });
  const mois = [...nue.matchAll(MOIS_D_EFFET)].map((m) => ({
    t: Date.UTC(Number(m[3]), m[2] ? MOIS.indexOf(m[2].toLowerCase()) : 0, 1),
    franc: !/^(?:en|début)$/i.test(m[1]!),
  }));
  return [...jours, ...mois].filter((d) => !Number.isNaN(d.t));
}
const sansDates = (t: string) =>
  t.replace(MISE_A_JOUR, " ").replace(JOUR_D_EFFET, " ").replace(MOIS_D_EFFET, " ");

const UN_AN = 366 * 86_400_000;

/**
 * La page lue annonce, sur le même sujet, un changement déjà entré en vigueur que l'extrait ne porte
 * pas : l'extrait décrit peut-être l'ancienne règle. Une fin (« est supprimé ») suffit sur le même
 * domaine de droit, même quand la page est plus récente que le changement.
 */
export function changementAnnonce(
  extrait: string,
  page: string,
  datePublication: Date,
  le: Date,
): boolean {
  const sujet = racines(sansDates(extrait));
  const domaine = domaineDeRegle(extrait);
  const valeurs = datesDEffet(extrait, le).filter((d) => d.t <= le.getTime());
  return page.split(/(?<=[.!?])\s+|\n+/).some((phrase) => {
    if (phrase.trim() === "" || extrait.includes(phrase.trim()) || phrase.length > 600)
      return false;
    const finit = PREND_FIN.test(phrase) || REMPLACE.test(phrase);
    const n = communes(sujet, racines(sansDates(phrase)));
    if (n === 0 && !(finit && domaine !== null && domaineDeRegle(phrase) === domaine)) return false;
    return datesDEffet(phrase, le).some(({ t, franc }) => {
      if (t > le.getTime() || valeurs.some((v) => v.t >= t)) return false;
      const depuis = t > datePublication.getTime();
      if (finit) return depuis || t > le.getTime() - UN_AN;
      return depuis && n >= 2 && (franc || CHANGE.test(phrase));
    });
  });
}

/** L'extrait dit la fin d'une règle, et l'énoncé qu'on en tire ne la dit pas. */
export function taitLaFin(enonce: string, extrait: string, le: Date): boolean {
  if (!PREND_FIN.test(extrait) || PREND_FIN.test(enonce)) return false;
  const dates = datesDEffet(extrait, le);
  return dates.length === 0 || dates.some((d) => d.t <= le.getTime());
}

/**
 * La page prouve d'elle-même que la règle vaut aujourd'hui : relue cette année, ou règle datée de
 * cette année dans l'extrait. Une année ailleurs dans la page (« © 2027 ») ne prouve rien.
 */
export function prouveeCetteAnnee(extrait: string, page: string, le: Date): boolean {
  const annee = le.getUTCFullYear();
  const deCetteAnnee = (t: number | undefined) =>
    t !== undefined && t <= le.getTime() && new Date(t).getUTCFullYear() === annee;
  return (
    [...page.matchAll(MISE_A_JOUR)].some((m) => deCetteAnnee(dateDe(m, 1)?.getTime())) ||
    datesDEffet(extrait, le).some((d) => d.franc && deCetteAnnee(d.t)) ||
    [...extrait.matchAll(POUR_L_ANNEE)].some((m) => Number(m[1]) === annee)
  );
}

const PUBLIEE_EN = new RegExp(
  `${D}(?:publiée?s?|parue?s?|mise?s? à jour|à jour|vérifiée?s?|actualisée?s?)(?:\\s*(?:en|:|le))*\\s+(?:\\d{1,2}(?:er)?\\s+)?(?:(?:${MOIS.join("|")})\\s+)?(20\\d{2})${F}`,
  "giu",
);
/** La page se dit elle-même publiée ou mise à jour cette année (« Publié en mars 2027 »). */
export const seDitPublieeEn = (page: string, annee: number): boolean =>
  [...page.matchAll(PUBLIEE_EN)].some((m) => Number(m[1]) === annee);

/** La page sans ses dates d'effet : ce qui reste peut dater la page elle-même. */
export const sansDatesDEffet = (page: string): string => page.replace(JOUR_D_EFFET, " ");

// ── Pour qui, à quelles conditions ─────────────────────────────────────────────────────────────

export type FamilleCondition = "taille" | "chiffre_d_affaires" | "option" | "public";

const CONDITIONS: ReadonlyArray<readonly [FamilleCondition, RegExp]> = [
  [
    "taille",
    new RegExp(
      `${D}(?:${COMPARE})${F}[^.;!?]{0,25}?(?:\\p{Nd}+|dix|onze|vingt|cinquante)\\s+(?:salariés?|personnes|employés?|agents)`,
      "iu",
    ),
  ],
  [
    "chiffre_d_affaires",
    new RegExp(
      `chiffre d['’]affaires[^.;!?]{0,80}?${D}(?:${COMPARE})${F}|${D}(?:${COMPARE})${F}[^.;!?]{0,40}?(?:€|euros?)[^.;!?]{0,30}?chiffre d['’]affaires`,
      "iu",
    ),
  ],
  [
    "option",
    mot(
      "sur option|sur demande|à condition d['’]opter|si vous optez|(?:doit|faut) (?:en faire la demande|la demander|le demander|opter)",
    ),
  ],
  [
    "public",
    mot(
      "(?:réservée?s?|ouverte?s?|limitée?s?) (?:aux|à la|au|à l['’])|uniquement (?:les|aux|pour)|seule?s? les",
    ),
  ],
];
/** La phrase dit la condition autrement : « microentreprise » vaut moins de 10 salariés et 2 M€. */
const MICRO = mot("micro-?entreprises?|très petites? entreprises?|TPE");
/** « Toutes les entreprises, même une microentreprise » : le mot est là, la condition non. */
const MICRO_EN_PLUS = mot(
  "(?:toutes les|toute) entreprises?(?! de (?:moins|plus))|(?:même|y compris|aussi bien|comme) (?:\\p{L}+['’\\s]\\s*){0,2}(?:micro-?entreprises?|très petites?|TPE)",
);
const CA = String.raw`(?:chiffre d['’]affaires|CA)`;
const AVEC_SEUIL: Readonly<Record<"taille" | "chiffre_d_affaires", RegExp>> = {
  taille: new RegExp(
    `${CONDITIONS[0]![1].source}|(?:\\p{Nd}+|dix|onze|vingt|cinquante)\\s+(?:salariés?|personnes|employés?|agents)\\s+(?:au (?:plus|maximum)|maximum|ou moins|au moins|ou plus)`,
    "iu",
  ),
  chiffre_d_affaires: new RegExp(
    `${D}${CA}${F}(?=[^.;!?]{0,80}?${D}(?:${COMPARE})${F})[^.;!?]{0,60}?\\p{Nd}|${D}(?:${COMPARE})${F}[^.;!?]{0,40}?\\p{Nd}[^.;!?]{0,30}?${D}${CA}${F}`,
    "iu",
  ),
};
const DITE: Readonly<Record<"option" | "public", RegExp>> = {
  option: mot("option\\p{L}*|optez|opter|demand\\p{L}*"),
  public: mot("réservée?s?|ouverte?s?|limitée?s?|uniquement|seulement|seule?s?"),
};
/** Formules qui écartent la condition au lieu de la poser. */
const SANS_CONDITION = mot("sans (?:aucune? )?(?:condition|critère|distinction|restriction)s?");
const NIE_LA_TAILLE = new RegExp(
  `${D}(?:quel(?:le)?s? que soi(?:t|ent)|peu importe|n['’]importe quel(?:le)?s?|sans (?:aucune? )?(?:limite|seuil|plafond)s?|indépendamment)${F}[^.;!?]{0,60}?${D}(?:tailles?|effectifs?|salariés?|${CA})${F}`,
  "iu",
);
const NIEE: Readonly<Record<FamilleCondition, RegExp>> = {
  taille: NIE_LA_TAILLE,
  chiffre_d_affaires: NIE_LA_TAILLE,
  option: mot(
    "(?:sans|aucune?) (?:\\p{L}+ )?(?:demande|option|démarche)s?|sans (?:avoir à )?(?:(?:le|la) )?(?:demander|opter)|automatiquement|d['’]office",
  ),
  public: mot("à tous|(?:toutes les|toute) entreprises?|tous les professionnels"),
};

export const conditionsDe = (source: string): FamilleCondition[] =>
  CONDITIONS.filter(([, re]) => re.test(source)).map(([f]) => f);

/**
 * Conditions que porte la source et que la phrase ne dit pas. Un seuil se dit avec son chiffre ; le mot
 * seul (« selon vos salariés ») ou sa négation (« quel que soit votre effectif ») ne dit rien.
 */
export function conditionsAbsentes(phrase: string, source: string): FamilleCondition[] {
  const micro =
    MICRO.test(phrase) &&
    !MICRO_EN_PLUS.test(phrase) &&
    /(?<!\p{Nd})10\s+(?:salariés|personnes)|(?<!\p{L})dix salariés/iu.test(source);
  return conditionsDe(source).filter((f) => {
    if (SANS_CONDITION.test(phrase) || NIEE[f].test(phrase)) return true;
    if (f === "option" || f === "public") return !DITE[f].test(phrase);
    return !micro && !AVEC_SEUIL[f].test(phrase);
  });
}

export const LIBELLE_CONDITION: Readonly<Record<FamilleCondition, string>> = {
  taille: "la taille de l'entreprise",
  chiffre_d_affaires: "le chiffre d'affaires",
  option: "l'option ou la demande à faire",
  public: "le public concerné",
};

/** Un fait de ce préfixe porte les conditions de la règle prouvée par la même page. */
export const PREFIXE_CONDITIONS = "Conditions de la règle : ";

/**
 * La phrase de la page qui porte vraiment ce que le modèle dit de la portée (mêmes nombres, moitié des
 * mots au moins) ; `null` : la page ne le dit pas, on ne l'écrit pas.
 */
export function phraseDePortee(portee: string, page: string): string | null {
  const nombres = portee.match(/\p{Nd}+/gu) ?? [];
  const mots = racines(portee);
  let meilleure: { phrase: string; n: number } | null = null;
  for (const brute of page.split(/(?<=[.!?])\s+|\n+/)) {
    const phrase = brute.trim();
    if (phrase === "" || phrase.length > 600) continue;
    const presents = new Set(phrase.match(/\p{Nd}+/gu) ?? []);
    const n = communes(mots, racines(phrase));
    if (nombres.some((x) => !presents.has(x)) || n === 0 || n < mots.size / 2) continue;
    if (meilleure === null || n > meilleure.n) meilleure = { phrase, n };
  }
  return meilleure?.phrase ?? null;
}

// ── Contraire à la source ? ────────────────────────────────────────────────────────────────────

const PERIODES: ReadonlyArray<readonly [string, RegExp]> = [
  ["semaine", mot("hebdomadaires?|(?:chaque|par) semaine|toutes les semaines")],
  ["mois", mot("mensuel\\p{L}*|(?:chaque|par) mois|tous les mois")],
  [
    "trimestre",
    mot("trimestriel\\p{L}*|(?:chaque|par) trimestre|tous les (?:trimestres|trois mois)"),
  ],
  ["semestre", mot("semestriel\\p{L}*|(?:chaque|par) semestre|tous les (?:semestres|six mois)")],
  ["an", mot("annuel\\p{L}*|(?:chaque|par) (?:an|année)|tous les ans")],
];
/** « 4 000 € par an » : l'unité d'un montant, pas un rythme. */
const MONTANT_PAR =
  /(?<=(?:€|euros?|%|[kM]Wh|heures?|jours?)\s*)(?:par|\/)\s*(?:an|année|mois|trimestre|semestre|semaine)(?!\p{L})/giu;
const sansPeriodes = (t: string) =>
  PERIODES.reduce((x, [, re]) => x.replace(new RegExp(re.source, "giu"), " "), t);
const rythmes = (t: string): string[] => {
  const nu = t.replace(MONTANT_PAR, " ");
  return PERIODES.filter(([, re]) => re.test(nu)).map(([p]) => p);
};

/** « n'excède pas 2 M€ », « n'est pas interdit » : la forme nie, le sens affirme. */
const FAUSSE_NEGATION = new RegExp(
  `${D}(?:n['’]|ne )(?:(?:\\p{L}+ )?(?:pas )?(?:excèd|excéd|dépass)\\p{L}*(?: pas)?|\\p{L}+ pas (?:seulement|interdi\\p{L}*|dispens\\p{L}*|exonér\\p{L}*|facultati\\p{L}*))`,
  "giu",
);
const NIE = mot(
  "(?:n['’]|ne )\\p{L}+(?:['’ -]\\p{L}+){0,3} (?:pas|jamais|aucune?|nullement)|ne (?:pas|jamais)|aucune?|nul(?:le)? ne|sans obligation|et non (?:des?|du|aux?|les?|la|l['’])|facultati\\p{L}*|dispens\\p{L}*|exonér\\p{L}*|exempt\\p{L}*|échapp\\p{L}*|interdi\\p{L}*|non (?:obligatoires?|applicables?|concernée?s?|soumis\\p{L}*)|pas (?:besoin|obligé|obligatoire)",
);
/** « Aucune collecte sans information préalable » vaut « informez avant » : sens non comparable. */
const SOUS_RESERVE = mot("sans|sauf|préalable\\p{L}*|n['’]a(?:it)? pas été|à défaut|à moins");
type Sens = "affirme" | "nie" | "indecis";
function sensDe(t: string): Sens {
  const nu = t.replace(FAUSSE_NEGATION, " ");
  if (!NIE.test(nu) && !PREND_FIN.test(nu)) return "affirme";
  return SOUS_RESERVE.test(nu.replace(/sans obligation/giu, " ")) ? "indecis" : "nie";
}

const EN_LETTRES = new Map([
  ["dix", "10"],
  ["onze", "11"],
  ["vingt", "20"],
  ["cinquante", "50"],
]);
const SEUIL = new RegExp(
  String.raw`(?:${D}(moins de|inférieure?s?(?: ou égale?s?)? à|jusqu['’]à|(?:n['’]|ne )(?:\p{L}+ )?(?:pas )?(?:excèd|excéd|dépass)\p{L}*(?: pas)?|au plus|maximum|sous|(?:en|au-)\s?dessous de)|${D}(plus de|supérieure?s?(?: ou égale?s?)? à|au-delà de|au-dessus de|excèd\p{L}*|dépass\p{L}*|à partir de|au moins|minimum))${F}[^.;!?\d]{0,20}?(\d[\d\s.,]*|${[...EN_LETTRES.keys()].join("|")})(?!\p{L})(?:[^.;,!?\d]{0,12}?${D}(?:(au plus|au maximum|ou moins)|(au moins|au minimum|ou plus))${F})?`,
  "giu",
);
/** Chaque nombre comparé, et le côté du seuil où se tient la règle. */
function seuilsDe(t: string): Map<string, Set<"sous" | "sur">> {
  const sortie = new Map<string, Set<"sous" | "sur">>();
  for (const m of t.matchAll(SEUIL)) {
    const brut = m[3]!.toLowerCase();
    const nombre = EN_LETTRES.get(brut) ?? brut.replace(/\D/g, "");
    const cote = (m[1] ?? m[4]) ? "sous" : "sur";
    sortie.set(nombre, (sortie.get(nombre) ?? new Set()).add(cote));
  }
  return sortie;
}

/**
 * La phrase dit le contraire de la source : autre rythme (mensuel, trimestriel, annuel), sens opposé
 * (obligatoire, jamais obligatoire), autre côté du seuil, ou règle que la source dit supprimée.
 */
export function contredit(phrase: string, source: string, le?: Date): boolean {
  const mots = racines(sansPeriodes(phrase));
  const voisines = source
    .split(/(?<=[.!?;])\s+/)
    .map((texte) => ({ texte, n: communes(mots, racines(texte)) }))
    .filter((v) => v.n > 0)
    .sort((a, b) => b.n - a.n);
  const jour = le ?? new Date(8.64e15);
  const [ici, la] = [rythmes(phrase), rythmes(source)];
  // « La déclaration trimestrielle est supprimée » ne contredit pas « la déclaration est mensuelle ».
  const autreRythme = (texte: string) => {
    const r = rythmes(texte);
    return r.length > 0 && ici.length > 0 && !ici.some((x) => r.includes(x));
  };
  if (voisines.some((v) => !autreRythme(v.texte) && taitLaFin(phrase, v.texte, jour))) return true;
  if (ici.length > 0 && la.length > 0 && !ici.some((r) => la.includes(r))) return true;
  const seuils = seuilsDe(source);
  const inverse = [...seuilsDe(phrase)].some(([nombre, cotes]) => {
    const dits = seuils.get(nombre);
    return dits !== undefined && ![...cotes].some((c) => dits.has(c));
  });
  const proche = voisines.find((v) => !autreRythme(v.texte));
  const a = sensDe(phrase);
  const b = proche ? sensDe(proche.texte) : "indecis";
  const oppose = a !== "indecis" && b !== "indecis" && a !== b;
  // « Au-delà de 10 salariés, il ne peut pas être saisi » redit « sous 10 salariés, il peut l'être ».
  return inverse !== oppose;
}

// ── Confirmée par un fait officiel ? ───────────────────────────────────────────────────────────

export interface SourceDeRegle {
  readonly enonce: string;
  readonly extrait: string;
  readonly url: string;
  /** Jour de la lecture, pour un dossier relu après une coupure. Absent : lue dans ce passage. */
  readonly lueLe?: string;
}

/** Une lecture plus vieille, ou d'une autre année civile, ne prouve plus la règle du jour. */
export const LECTURE_VALABLE_JOURS = 7;

export function prouveUneRegle(f: SourceDeRegle, le: Date | undefined): boolean {
  if (!estSourceOfficielle(f.url)) return false;
  if (le === undefined) return true;
  if (estPerimee(f.extrait, le)) return false;
  if (f.lueLe === undefined) return true;
  const lue = new Date(f.lueLe);
  const jours = (le.getTime() - lue.getTime()) / 86_400_000;
  return lue.getUTCFullYear() === le.getUTCFullYear() && jours <= LECTURE_VALABLE_JOURS;
}

/** Motifs de refus propres aux règles : réparés sans réécriture payante, corps et FAQ ensemble. */
export const MOTIF_REGLE_NON_CONFIRMEE = "regle_non_confirmee";
export const MOTIF_CONDITION_ABSENTE = "condition_absente";
export const MOTIF_CONTRADICTION = "contradiction_interne";
export const estMotifDeRegle = (motif: string | undefined): boolean =>
  motif === MOTIF_REGLE_NON_CONFIRMEE || motif === MOTIF_CONDITION_ABSENTE;

/** Mots porteurs que le fait partage avec la phrase ; 0 : il parle d'autre chose. */
export function affinite(phrase: string, f: Pick<SourceDeRegle, "enonce" | "extrait">): number {
  const mots = racines(sansPeriodes(phrase));
  const n = communes(mots, racines(`${f.enonce} ${f.extrait}`));
  return n >= 2 && n >= mots.size / 3 ? n : 0;
}

/** Tout ce que la page dit des conditions de la règle : l'extrait, puis les phrases de portée jointes. */
export const porteeConnue = (
  extrait: string,
  url: string,
  faits: ReadonlyArray<SourceDeRegle>,
): string =>
  [
    extrait,
    ...faits
      .filter((f) => f.url === url && f.enonce.startsWith(PREFIXE_CONDITIONS))
      .map((f) => f.extrait),
  ].join(" ; ");

// ── Conseil qui remplace une règle non confirmée ───────────────────────────────────────────────

/** Sans chiffre ni règle : ce que le lecteur vérifie, et auprès de qui. */
export const CONSEIL_DE_VERIFICATION: Readonly<Record<DomaineRegle, string>> = {
  fiscal:
    "Vérifiez la règle en vigueur sur le site officiel des impôts ou auprès de votre expert-comptable.",
  social:
    "Vérifiez la règle en vigueur sur le site de l'Urssaf ou auprès de votre gestionnaire de paie.",
  energie:
    "Vérifiez les conditions en vigueur sur le site officiel de l'administration ou auprès de votre fournisseur d'énergie.",
  donnees: "Vérifiez la règle en vigueur sur le site de la CNIL.",
  recours:
    "Vérifiez sur le site officiel de l'administration si ce recours est ouvert à votre entreprise.",
  droit: "Vérifiez la règle en vigueur sur le site officiel de l'administration avant de décider.",
};

/** Au-delà, l'article renvoie le lecteur ailleurs au lieu de lui répondre : un doute est posé. */
export const CONSEILS_MAX = 2;
export const nombreDeConseils = (texte: string): number =>
  Object.values(CONSEIL_DE_VERIFICATION).reduce((n, c) => n + texte.split(c).length - 1, 0);
