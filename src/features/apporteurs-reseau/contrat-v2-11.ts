/**
 * Contrat d'apporteur d'affaires, VERSION 2.11 (lot 5a, avenant n° 2 et contrat 2.11 validés par Will le
 * 10/12/2026) : l'attribution devient définitive à la RÉSERVATION d'un rendez-vous, non plus à sa tenue.
 *
 * 2.11 = le texte 2.9 (`CONTRAT_V2_9_MARKDOWN`, INCHANGÉ) par REMPLACEMENTS CONTRÔLÉS : chaque ancre doit
 * exister UNE fois, sinon la construction lève une erreur (comme `inserer` dans `contrat-v2-9.ts`).
 * `CONTRAT_V2_MARKDOWN` (2.8) reste FIGÉ : son empreinte sert aux avenants.
 *
 * ⛔ Rien n'est proposé aux apporteurs : aucun chemin d'envoi ni de signature ne lit ce texte. Il est
 * derrière l'interrupteur ÉTEINT `APPORTEURS_CONTRAT_2_11` (valeur exacte « true ») et non branché
 * à `gabaritDuContrat`. Articles 2.2 et « aucune obligation… ni d'accomplir aucune démarche » (3.2) : mot
 * pour mot inchangés (verrouillé par test).
 */
import { LEGAL_PAGES } from "@/content/legal";

import { CONTRAT_V2_9_MARKDOWN } from "./contrat-v2-9";

export const CONTRAT_VERSION_2_11 = "2.11";

const ANCRE_RUBRIQUE_PERSONNES_PRESENTEES = "personnes-presentees-par-un-apporteur";
const DUREE_ECRITE_DANS_LA_RUBRIQUE = "trois ans à compter de";

/** Corps de la rubrique publique « personnes présentées par un apporteur » (la première rencontrée est la française). */
export function corpsRubriquePersonnesPresentees(): string {
  const trouves: string[] = [];
  const parcourir = (n: unknown): void => {
    if (Array.isArray(n)) n.forEach(parcourir);
    else if (n && typeof n === "object") {
      const o = n as Record<string, unknown>;
      if (o.anchor === ANCRE_RUBRIQUE_PERSONNES_PRESENTEES && typeof o.body === "string")
        trouves.push(o.body);
      Object.values(o).forEach(parcourir);
    }
  };
  parcourir(LEGAL_PAGES);
  return trouves[0] ?? "";
}

/** Vrai si la rubrique publique des personnes présentées annonce la durée de la 2.11 (article 7.2). */
export function noticePorteTroisAns(): boolean {
  return corpsRubriquePersonnesPresentees().includes(DUREE_ECRITE_DANS_LA_RUBRIQUE);
}

/**
 * Interrupteur du contrat 2.11 : allumé SEULEMENT par la valeur exacte « true » ET si la notice publique des
 * personnes présentées annonce déjà la durée de trois ans (la garde est dans le code : en production la variable
 * se pose hors dépôt, aucun test de fichier ne la voit).
 */
export function contrat2_11Actif(env: Record<string, string | undefined> = process.env): boolean {
  return env.APPORTEURS_CONTRAT_2_11 === "true" && noticePorteTroisAns();
}

/** Remplace `ancre` (présente UNE fois) par `nouveau` ; lève une erreur sinon. */
function remplacer(base: string, ancre: string, nouveau: string): string {
  const i = base.indexOf(ancre);
  if (i < 0 || base.indexOf(ancre, i + 1) >= 0) {
    throw new Error(`contrat 2.11 : ancre introuvable ou ambiguë : « ${ancre.slice(0, 70)} »`);
  }
  return base.slice(0, i) + nouveau + base.slice(i + ancre.length);
}

/**
 * Article 12.1 bis du contrat 2.11 (résiliation par la Société, article 11.1 seulement). Texte unique : l'avenant n° 2
 * le cite tel quel (`texte-avenant-2-11.ts`), un test vérifie qu'il figure dans le contrat 2.11 et dans l'avenant.
 */
export const ARTICLE_12_1_BIS_2_11 =
  "**12.1 bis** Lorsque la Société résilie le Contrat au titre de l'article 11.1, les réservations provisoires et les attributions définitives en cours à la date de fin du Contrat se poursuivent jusqu'à leur terme, dans les conditions de l'article 3. Un rendez-vous réservé ou pris pendant une réservation provisoire produit son effet après la fin du Contrat, et toute commande signée pendant une réservation ou une attribution ainsi maintenue est commissionnée selon les articles 4, 5 et 12.3. Le présent article ne s'applique pas à la résiliation prévue à l'article 11.2.";

const REMPLACEMENTS: readonly (readonly [string, string])[] = [
  // 11.1 bis — la validation se fait à la réservation (article 3.2 de la 2.11), non plus à la tenue
  [
    "les rendez-vous qui ont lieu pendant le préavis valident l'attribution",
    "les rendez-vous réservés pendant le préavis valident l'attribution",
  ],
  // 3.2 — titre de l'article et du paragraphe de validation
  [
    "**3.2 — Déclaration, réservation provisoire et validation.**",
    "**3.2 — Déclaration, réservation provisoire et validation par la réservation d'un rendez-vous.**",
  ],
  [
    "**Validation par le rendez-vous.** L'attribution devient **définitive** au **premier rendez-vous qui a eu lieu** entre la Société et un représentant de l'établissement déclaré, **dès lors que ce rendez-vous a été pris pendant la réservation provisoire**. Le rendez-vous peut avoir lieu après le terme des 60 jours : seule la date à laquelle il a été pris doit se situer dans ce délai. L'attribution est définitive à la date à laquelle le rendez-vous a eu lieu, quels qu'en soient la durée et le résultat.",
    "**Validation par la réservation d'un rendez-vous.** L'attribution devient **définitive** à la **réservation du premier rendez-vous** entre la Société et un représentant de l'établissement déclaré, **dès lors que cette réservation est faite pendant la réservation provisoire**. Le rendez-vous peut se tenir après le terme des 60 jours : seule la date de sa réservation doit se situer dans ce délai. L'attribution est définitive à la date de la réservation, quels qu'en soient l'objet, la durée et le résultat du rendez-vous, et même s'il est ensuite reporté, annulé ou n'a pas lieu. La réservation d'un rendez-vous s'entend de sa prise, au sens de l'alinéa suivant.",
  ],
  // ~l.177 : plus de « rendez-vous annulé… ne valide pas » ; la réservation faite par l'Apporteur ne vaut pas
  [
    " Un rendez-vous annulé sans être reporté, ou auquel l'entreprise ne s'est pas présentée, n'a pas eu lieu ; un rendez-vous annulé, manqué ou reporté par l'entreprise ne valide pas l'attribution tant qu'il n'a pas eu lieu.",
    " **Ne vaut pas réservation celle que l'Apporteur, ou une personne agissant pour son compte, effectue lui-même.** Si l'entretien a néanmoins lieu avec l'entreprise, il est réputé réservé le jour où il a lieu.",
  ],
  // ~l.179 : plus de « réputé avoir eu lieu »
  [
    "**Le rendez-vous pris pendant la réservation provisoire et qui n'a pas lieu du fait de la Société, notamment parce qu'elle l'a annulé, est réputé avoir eu lieu à la date à laquelle il était fixé** (article 1304-3 du code civil). La Société ne peut refuser, différer ou annuler un rendez-vous, ni s'abstenir d'en constater la tenue, dans le seul but de faire échec à la validation (article 1.3).",
    "La Société ne peut refuser, différer ou annuler un rendez-vous, ni s'abstenir de constater sa réservation, dans le seul but de faire échec à la validation (article 1.3).",
  ],
  // ~l.181 : plus de maintien jusqu'à la tenue, plus de quinze jours de report
  [
    "Lorsqu'un rendez-vous pris pendant la réservation provisoire n'a pas encore eu lieu au terme des 60 jours, la réservation est maintenue jusqu'au jour où il a lieu. Elle prend fin si ce rendez-vous est annulé ou n'est pas honoré par l'entreprise sans qu'un report soit convenu dans les quinze jours.\n\n",
    "",
  ],
  // ~l.189 : constat dans les cinq jours ouvrés suivant la RÉSERVATION
  [
    "suivant le jour où le rendez-vous a eu lieu ou la commande a été signée, en indiquant",
    "suivant le jour de la réservation du rendez-vous ou de la signature de la commande, en indiquant",
  ],
  [
    "La validation résulte du rendez-vous ou de la commande eux-mêmes",
    "La validation résulte de la réservation du rendez-vous ou de la commande elles-mêmes",
  ],
  [
    "la date à laquelle le rendez-vous a été pris, celle à laquelle il a eu lieu et sa forme",
    "la date à laquelle le rendez-vous a été réservé, celle à laquelle il s'est tenu le cas échéant et sa forme",
  ],
  // Après l'alinéa « aucune obligation… » (inchangé) : lien de réservation, délai restant, lissage
  [
    "**L'Apporteur est informé que ses prénom et nom sont communiqués",
    "**Lien de réservation et modèles de message.** La Société met à la disposition de l'Apporteur, s'il le souhaite, un lien de réservation personnel et des modèles de message ; leur usage est libre (article 2.3) et sans conséquence (article 2.7).\n\n**Délai restant.** La Société indique à l'Apporteur, dans son espace en ligne, le nombre de jours restants de la réservation provisoire. Lorsqu'aucun rendez-vous n'a été réservé à 10 jours du terme, elle lui adresse un message d'information qui ne contient ni instruction ni relance et ne crée aucune obligation (article 2.2).\n\n**Lissage des envois.** Les messages que la Société adresse aux personnes déclarées (article 7.2) sont envoyés au rythme de 10 par jour et par Apporteur au plus ; les suivants partent les jours suivants, dans l'ordre des déclarations, sans dépasser le délai d'un mois de l'article 7.2. Ce lissage ne retire rien aux droits de l'Apporteur : la réservation provisoire court dès l'enregistrement de la déclaration.\n\n**L'Apporteur est informé que ses prénom et nom sont communiqués",
  ],
  // 3.3 bis — l'Apporteur ne déclare ni sa propre société ni son employeur
  [
    "(d) une personne inscrite au registre d'opposition au démarchage tenu par la Société. Le refus",
    "(d) une personne inscrite au registre d'opposition au démarchage tenu par la Société ; (e) la propre entreprise de l'Apporteur, au sens de l'article 4.5 ter, ou son employeur. Le refus",
  ],
  // 3.4 — les 6 mois partent du jour de la RÉSERVATION
  [
    "**6 mois à compter du jour où le rendez-vous a eu lieu** ou,",
    "**6 mois à compter du jour de la réservation du rendez-vous** ou,",
  ],
  [
    "Elle prend rendez-vous le 2 mars, pour le 18 mars : le rendez-vous a lieu, l'attribution est définitive le 18 mars et court jusqu'au 18 septembre. La Société a un échange avec l'entreprise le 1er septembre : l'attribution est prolongée jusqu'au 18 décembre,",
    "Elle réserve un rendez-vous le 2 mars, pour le 18 mars : l'attribution est définitive le 2 mars et court jusqu'au 2 septembre. La Société a un échange avec l'entreprise le 1er septembre : l'attribution est prolongée jusqu'au 2 décembre,",
  ],
  [
    ", sous la seule réserve de son maintien jusqu'à un rendez-vous déjà pris (article 3.2).**",
    ".**",
  ],
  // 3.5 — la Société garde « pris et tenu »
  [
    "La prolongation de l'article 3.4 ne s'applique qu'une fois, dans les mêmes conditions ;",
    "Pour la prise en charge par la Société, le rendez-vous reste celui qui a été pris pendant ces 60 jours et qui s'est tenu (« pris et tenu »). La prolongation de l'article 3.4 ne s'applique qu'une fois, dans les mêmes conditions ;",
  ],
  // 3.7 — réservation faite ou provoquée sans l'accord de l'entreprise
  [
    "L'Apporteur ne déclare que des entreprises dont il a effectivement rencontré ou joint un représentant.",
    "L'Apporteur ne déclare que des entreprises dont il a effectivement rencontré ou joint un représentant. Il ne fait ni ne provoque la réservation d'un rendez-vous au nom d'une entreprise sans l'accord de celle-ci.",
  ],
  [
    "des éléments établissant la fabrication ou l'automatisation d'une déclaration.",
    "des éléments établissant la fabrication ou l'automatisation d'une déclaration, ou une réservation faite ou provoquée par l'Apporteur sans l'accord de l'entreprise.",
  ],
  // 7.2 al. 2 — durée de conservation chiffrée (CNIL : trois ans pour un prospect), mise à l'écart, jamais « sans échéance »
  [
    "aussi longtemps qu'elle poursuit cette activité, sans échéance fixée à l'avance.",
    "pendant trois ans à compter de leur réception ou du dernier contact venu de la personne. À l'issue de ce délai, ou plus tôt à la demande de la personne, elles sont mises à l'écart : retirées des outils de prospection et conservées seulement le temps nécessaire à la preuve des commissions dues à l'Apporteur (article 12), dans la limite de cinq ans après la fin du contrat.",
  ],
  // 4.5 ter — aucune commission sur la commande de l'Apporteur ou de sa propre entreprise (même SIREN)
  [
    "**4.6 — Parrainage.**",
    "**4.5 ter — Commande de l'Apporteur ou de sa propre entreprise.** Aucune commission n'est due sur une commande passée par l'Apporteur ou par sa propre entreprise, c'est-à-dire une entreprise portant le même numéro SIREN que lui, y compris lorsque la demande a été faite depuis sa page ou son lien personnel. Ce cas n'est pas un manquement et n'a aucune autre conséquence pour l'Apporteur ; une commission versée à ce titre fait l'objet d'une reprise par avoir d'autofacture, selon les modalités de l'article 4.5, dans les vingt-quatre mois de son versement, par exception à la dernière phrase de l'article 5.7. Pour l'application de l'article 12.4, la commission ainsi versée est comprise dans la limite prévue à cet article.\n\n**4.6 — Parrainage.**",
  ],
  // 12.1 — réserve en tête, puis 12.1 bis (résiliation par la Société : réservations et attributions maintenues)
  [
    "**12.1** Les réservations provisoires",
    "**12.1** Sous réserve de l'article 12.1 bis, les réservations provisoires",
  ],
  // 12.1 — même règle après la fin du contrat : la réservation, non la tenue
  [
    "un rendez-vous qui a lieu après cette date est sans effet, même s'il a été pris avant elle",
    "un rendez-vous réservé après cette date est sans effet",
  ],
  ["**12.2** **Les autofactures", ARTICLE_12_1_BIS_2_11 + "\n\n**12.2** **Les autofactures"],
  // 21 — survie explicite des articles qui régissent l'attribution maintenue par 12.1 bis
  ["Les articles 3.3, 3.5, 4, 5", "Les articles 3.1, 3.2, 3.3, 3.4, 3.4 bis, 3.5, 3.6, 3.7, 4, 5"],
  // Corrections ultérieures : renvois et précisions
  ["sont traitées selon l'article 12.1.", "sont traitées selon les articles 12.1 et 12.1 bis."],
  [
    "les seules commissions restant à acquérir au titre de l'article 12.3 et les reprises",
    "les seules commissions restant à acquérir au titre des articles 12.1 bis et 12.3 et les reprises",
  ],
  [
    "(déclaration non sincère)",
    "(déclaration non sincère, ou réservation faite ou provoquée sans l'accord de l'entreprise)",
  ],
  [
    "(article 12), dans la limite de cinq ans après la fin du contrat",
    "(article 12), dans la limite de cinq ans à compter du dernier versement de commission relatif à l'entreprise concernée ou, à défaut, de la fin de la réservation ou de l'attribution ou, si aucune n'est née, de l'enregistrement de la déclaration",
  ],
  [
    "d'y remédier restée sans effet pendant quinze jours.",
    "d'y remédier restée sans effet pendant quinze jours. La mise en demeure mentionne expressément la présente clause.",
  ],
  [
    "Sont commissionnées toutes les commandes de l'entreprise attribuée",
    "Sous réserve de l'article 4.5 ter, sont commissionnées toutes les commandes de l'entreprise attribuée",
  ],
  // 13.5 — la clause de passage ne parle plus de la « règle du premier rendez-vous tenu »
  [
    "Par exception, les présentations encore en attente d'attribution le jour où l'Apporteur accepte la présente version passent à la règle du premier rendez-vous tenu (article 3.2) ; l'Apporteur dispose d'au moins trente jours à compter de ce jour pour obtenir ce rendez-vous.",
    "Par exception : (a) pour une déclaration enregistrée avant la prise d'effet et dont la réservation provisoire ou l'attente est encore en cours, un rendez-vous **réservé à compter de la prise d'effet** est régi, avec l'attribution qui en naît, par les articles 3.2, 3.4, 3.7 et 4.5 bis de la présente version ; (b) un rendez-vous réservé avant la prise d'effet reste régi par la règle antérieure (versions antérieures à la 2.8 : confirmation habituelle ; versions 2.8 et 2.9 : rendez-vous pris et tenu) ; (c) les commandes et les commissions déjà nées restent régies, grille comprise, par la version sous laquelle elles sont nées ; (d) l'article 12.1 bis s'applique aussi aux réservations provisoires et aux attributions nées de déclarations enregistrées avant la prise d'effet.",
  ],
];

/** Applique tous les remplacements à `base` ; lève si une ancre manque ou n'est pas unique. */
export function construireContrat2_11(base: string): string {
  return REMPLACEMENTS.reduce((texte, [ancre, nouveau]) => remplacer(texte, ancre, nouveau), base);
}

export const CONTRAT_V2_11_MARKDOWN = construireContrat2_11(CONTRAT_V2_9_MARKDOWN);

/** Le gabarit 2.11, SEULEMENT si l'interrupteur est allumé ; sinon `null` (rien n'est proposé). */
export function gabaritContrat2_11(
  env: Record<string, string | undefined> = process.env,
): string | null {
  return contrat2_11Actif(env) ? CONTRAT_V2_11_MARKDOWN : null;
}
