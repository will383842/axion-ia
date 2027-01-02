/**
 * Challenges d'apporteurs — les deux types dont la règle est propre à chacun : « Premiers pas »
 * (période de chacun) et « Présenter un contact » (Journées d'une autre personne).
 *
 * Pur. Un seul contrôle pour toutes les portes (création, import, modification, programmation,
 * publication) : ce que le règlement promet et ce que le calcul lira doivent être la même chose.
 * Aucun montant, aucune durée ni date n'est écrit ici.
 */
import {
  aPlat,
  erreursDeTexte,
  genererReglement,
  joursEntre,
  niveauxDuReglement,
  plusJours,
  validerReglementPaliers,
  type Marche,
  type ReglesPropres,
  type Reserve,
} from "./challenge-reglement-genere";
import {
  attenteApresRapport,
  jourEnLettres,
  type ReglesFenetre,
  lireConditionDePrix,
  montantEnLettres,
  prixCiteSansEtreLu,
  reglementExclutLAutoAchat,
} from "./challenge-regles";
import { DEFINITIONS_REGLAGES } from "./challenge-reglages-defaut";
import { PARRAINAGE_BPS } from "./regles";

/** Tout ce qui décide d'un droit ou d'un montant dans un challenge à niveaux. */
export interface RegleComplete {
  niveau: string;
  debutLe: string;
  finLe: string;
  paiementJusquAu: string;
  marches: readonly Pick<Marche, "seuil" | "montantHtCents">[];
  prixNetMinimumCents: number | null;
  carenceJours: number | null;
  propres: ReglesPropres;
  /** Réservé : ce que « Premiers pas » donne au règlement. */
  reserve?: Reserve | null;
}

/** Le règlement de « Présenter un contact » est écrit pour ce nombre de Journées, et lui seul. */
const JOURNEES_PRESENTATION = 2;

/** Bornes de la durée de chacun, celles du réglage. */
const { min: DUREE_MIN_JOURS, max: DUREE_MAX_JOURS } =
  DEFINITIONS_REGLAGES.duree_premiers_pas_jours;

const estPropre = (niveau: string): boolean => niveau === "demarrage" || niveau === "cooptation";

function erreursDemarrage(d: RegleComplete): string[] {
  const { dureeIndividuelleJours: duree, departAuPlusTotLe: depart, entrantsJusquAu } = d.propres;
  if (
    duree === null ||
    duree < DUREE_MIN_JOURS ||
    duree > DUREE_MAX_JOURS ||
    depart === null ||
    entrantsJusquAu === null
  )
    return [
      `Premiers pas : indiquez la durée pour chacun (${DUREE_MIN_JOURS} à ${DUREE_MAX_JOURS} jours), le départ au plus tôt et la dernière signature.`,
    ];
  const erreurs: string[] = [];
  if (depart < d.debutLe)
    erreurs.push("Premiers pas : le départ au plus tôt ne peut pas précéder le premier jour.");
  if (entrantsJusquAu < depart)
    erreurs.push("Premiers pas : la dernière signature ne peut pas précéder le départ.");
  // Sinon la période des derniers signés serait coupée sans que le règlement le dise.
  else if (d.finLe < plusJours(entrantsJusquAu, duree))
    erreurs.push(
      `Premiers pas : le dernier jour doit être au moins le ${jourEnLettres(plusJours(entrantsJusquAu, duree), true)} (dernière signature et ses ${duree} jours).`,
    );
  return erreurs;
}

function erreursPresentation(d: RegleComplete): string[] {
  const { fenetreMois, plafondBeneficiaires } = d.propres;
  const erreurs: string[] = [];
  if (d.marches.length !== 1 || d.marches[0]!.seuil !== JOURNEES_PRESENTATION)
    erreurs.push(
      `Présenter un contact : un seul niveau, à ${JOURNEES_PRESENTATION} Journées. Le règlement n'est écrit que pour ce nombre.`,
    );
  if (fenetreMois === null || fenetreMois < 1 || fenetreMois > 60)
    erreurs.push("Présenter un contact : indiquez le nombre de mois pour commander (1 à 60).");
  if (plafondBeneficiaires === null || plafondBeneficiaires < 1 || plafondBeneficiaires > 1000)
    erreurs.push("Présenter un contact : indiquez le nombre de personnes au plus (1 à 1 000).");
  if (d.prixNetMinimumCents === null)
    erreurs.push("Présenter un contact : le prix minimum d'une Journée n'est pas réglé.");
  if (!d.carenceJours)
    erreurs.push("Présenter un contact : l'attente après la remise du rapport n'est pas réglée.");
  return erreurs;
}

/** Ce qui manque ou se contredit dans la définition, avant tout texte. Vide pour les autres types. */
export function erreursDesReglesPropres(d: RegleComplete): string[] {
  if (d.niveau === "demarrage") return erreursDemarrage(d);
  if (d.niveau === "cooptation") return erreursPresentation(d);
  return [];
}

/** Le règlement du type choisi. La définition a déjà passé `erreursDesReglesPropres`. */
export function ecrireReglement(d: RegleComplete & { marches: readonly Marche[] }): string {
  if (d.niveau === "cooptation") return reglementPresentation(d);
  const p = d.propres;
  return genererReglement({
    debutLe: d.debutLe,
    finLe: d.finLe,
    paiementJusquAu: d.paiementJusquAu,
    marches: d.marches,
    prixNetMinimumCents: d.prixNetMinimumCents,
    carenceJours: d.carenceJours,
    reserve: d.reserve ?? null,
    ...(d.niveau === "demarrage"
      ? {
          deChacun: {
            dureeJours: p.dureeIndividuelleJours!,
            departLe: p.departAuPlusTotLe!,
            derniereSignatureLe: p.entrantsJusquAu!,
          },
        }
      : {}),
  });
}

/** Les phrases de « Présenter un contact » que le calcul applique : générées, puis exigées au contrôle. */
function phrasesCalculees(d: RegleComplete) {
  const montant = `${montantEnLettres(d.marches[0]!.montantHtCents)} HT`;
  const fin = jourEnLettres(d.finLe, true);
  return {
    objet: `${montant} pour vous et ${montant} pour la personne que vous présentez, quand elle a apporté deux Journées IA`,
    avenant: `il peut le faire au plus tard le ${fin}`,
    contrats:
      "Les deux contrats doivent être en cours le jour où le client signe la commande de la deuxième Journée comptée",
    lien: "elle est venue par votre lien ou votre code, enregistré avant la signature de son contrat",
    signature: `Son contrat est signé par les deux parties entre le jour de la publication de ce règlement et le ${fin}`,
    commandes: `dont les commandes sont signées dans les ${d.propres.fenetreMois} mois qui suivent le jour où Axion-IA.com signe à son tour son contrat, et payées en entier au plus tard le ${jourEnLettres(d.paiementJusquAu, true)}`,
    combien: `${montant} pour vous et ${montant} pour la personne présentée, une seule fois par personne présentée`,
    plafond: `Vous pouvez recevoir cette prime pour ${d.propres.plafondBeneficiaires} personnes au plus`,
    versement: `au plus tard le 10 du mois qui suit le paiement en entier de la deuxième Journée ou, si elle est plus tardive, la fin de la vérification du dernier des deux rapports (${d.carenceJours} jours après sa remise)`,
  };
}

/** Le règlement de « Présenter un contact », clause par clause sur le modèle des challenges 2027. */
function reglementPresentation(d: RegleComplete): string {
  const p = phrasesCalculees(d);
  const prix = `${montantEnLettres(d.prixNetMinimumCents!)} HT`;
  return [
    `Présenter un contact : ${p.objet}, aux conditions ci-dessous. Dans ce texte, « vous » est l’apporteur qui présente.`,
    "Participation libre et gratuite, sans objectif et sans classement. Présenter quelqu’un ne coûte rien, ni à vous ni à cette personne. Ces primes s’ajoutent aux commissions et aux primes des autres challenges publiés, pour chacun de vous. Ne pas les obtenir ne change rien à vos contrats ni à vos commissions.",
    "Ce qui ne donne droit à rien : présenter une personne, son inscription ou la signature de son contrat. Une prime existe seulement quand des clients ont payé.",
    `Qui participe : vous et la personne présentée, si vos deux contrats prévoient ces primes (dès leur signature, ou par un avenant accepté). Si l’un de vous n’a pas encore accepté cet avenant, ${p.avenant}. ${p.contrats}. Si l’un d’eux prend fin ensuite, chacun garde sa prime si les autres conditions sont remplies.`,
    `La personne présentée : ${p.lien}. Avant d’utiliser ce lien ou ce code, elle n’avait ni contrat avec Axion-IA.com, ni candidature déposée. ${p.signature}. Si plusieurs apporteurs la présentent, le premier lien enregistré compte. Il n’y a qu’un seul niveau : vous ne recevez rien pour les personnes qu’elle présente à son tour.`,
    `Ce qui compte : deux Journées IA que la personne présentée a apportées elle-même, ${p.commandes}. Une Journée trouvée par Axion-IA.com ne compte pas. Une Journée commandée par vous ou par votre propre entreprise non plus, ni une Journée commandée par la personne présentée ou par son entreprise. Les Journées de la personne présentée ne comptent pas pour vos propres challenges.`,
    `Prix : une Journée compte seulement si son prix net facturé, remises déduites, est d’au moins ${prix}. Pour une commande de plusieurs Journées, le prix net de la commande est divisé par le nombre de Journées. Si la commande contient aussi une autre prestation, seule la part des Journées est prise en compte.`,
    `Combien : ${p.combien}. ${p.plafond}. Au-delà, la personne présentée reçoit toujours la sienne. Votre part de ${PARRAINAGE_BPS / 100} % prévue par votre contrat ne change pas : elle est versée à part, selon votre contrat.`,
    `Remboursement avant le versement : une Journée remboursée en entier ne compte plus. Après un remboursement partiel, le prix net restant de la commande est divisé par le nombre de Journées. S’il reste au moins ${prix} par Journée, toutes les Journées de la commande comptent ; en dessous, aucune ne compte. S’il reste moins de deux Journées, il n’y a pas de prime, sauf si une autre Journée remplit les conditions.`,
    `Vérification : ces primes ne sont pas automatiques. Une personne d’Axion-IA.com vérifie chaque condition avant chaque versement, et attend ${d.carenceJours} jours après la remise du rapport de chacune des deux Journées. Si un client conteste par écrit une de ces Journées ou sa facture, le versement attend la fin de la contestation.`,
    `Quand : rien n’est versé avant que les clients aient payé. Chaque prime est versée ${p.versement}. Les Journées se comptent dans l’ordre où elles sont payées en entier. Elle peut être versée plus tôt : nous réunissons les versements de chacun une fois par mois, au début du mois. Si l’un de vous accepte l’avenant après cette date, les primes sont versées dans les cinq jours ouvrés qui suivent sa prise d’effet.`,
    "Ce que chacun peut savoir : si vous recevez cette prime, vous comprenez que la personne présentée a apporté deux Journées. Nous ne vous donnons ni montant, ni nom d’entreprise, ni date. La personne présentée est informée de cette règle par le présent règlement.",
    "Facture : nous établissons la facture pour chacun de vous, comme le prévoient vos contrats.",
    "Informations pour le versement : pour chacun de vous, comme pour les commissions, il faut une entreprise active au registre public, un régime de TVA déclaré, un compte bancaire à son nom et les autres pièces prévues par son contrat. S’il en manque une, le versement attend ; la prime n’est pas perdue. Si un contrat a pris fin parce que l’entreprise a fermé, la prime est versée comme le prévoit ce contrat pour les commissions, même sans entreprise active. Le versement a lieu au plus tard le 10 du mois qui suit la réception de ce qui manquait ou la fin d’une contestation, ou à la date de versement ci-dessus si elle est plus tardive.",
    "Somme versée : elle reste acquise à celui qui l’a reçue, même si une Journée est remboursée ensuite, sauf fraude, erreur de calcul ou somme versée deux fois.",
    "Évolution : une règle déjà publiée n’est jamais durcie en cours de challenge, sauf si la loi l’impose.",
  ].join("\n\n");
}

const comparable = (t: string): string => aPlat(t).replace(/’/g, "'").toLowerCase();

/** « Présenter un contact » : le texte porte chaque phrase que le calcul applique, et aucune autre valeur. */
function ecartsPresentation(reglement: string, d: RegleComplete): string[] {
  const erreurs: string[] = [];
  const texte = comparable(reglement);
  for (const phrase of Object.values(phrasesCalculees(d)))
    if (!texte.includes(comparable(phrase)))
      erreurs.push(`Le règlement ne porte pas la phrase « ${phrase} ».`);
  if (niveauxDuReglement(reglement).length > 0)
    erreurs.push("Le règlement promet un niveau qui n'est pas saisi.");
  const montant = d.marches[0]!.montantHtCents;
  const prix = lireConditionDePrix(reglement);
  if (prix.etat !== "minimum" || prix.cents !== d.prixNetMinimumCents)
    erreurs.push("Le règlement ne porte pas le prix minimum réglé.");
  if (prixCiteSansEtreLu(reglement, [montant]))
    erreurs.push("Le règlement cite un autre montant que la prime et le prix minimum.");
  if (attenteApresRapport(reglement) !== d.carenceJours)
    erreurs.push(
      "Le règlement ne porte pas le délai réglé après la remise du rapport (« Réglages »).",
    );
  if (!reglementExclutLAutoAchat(reglement))
    erreurs.push("Le règlement ne dit pas qu'une Journée commandée par vous ne compte pas.");
  // Une seconde valeur, ailleurs dans le texte, serait une promesse que le calcul ignore.
  const autre = (motif: RegExp, attendu: number) =>
    [...texte.matchAll(motif)].some((m) => Number(m[1]) !== attendu);
  if (autre(/(\d+) mois/g, d.propres.fenetreMois!))
    erreurs.push("Le règlement cite un autre nombre de mois que celui saisi.");
  if (autre(/(\d+) personnes/g, d.propres.plafondBeneficiaires!))
    erreurs.push("Le règlement cite un autre nombre de personnes que celui saisi.");
  const dates = texte.match(/\d{1,2}(?:er)? [a-zéû]+ \d{4}/g);
  const connues = [d.finLe, d.paiementJusquAu].map((j) => jourEnLettres(j, true));
  if (dates?.some((j) => !connues.includes(j)))
    erreurs.push("Le règlement cite une autre date que celles saisies.");
  // Ancienne règle : un nombre de jours au lieu du 10 du mois suivant.
  if (/\d+ jours après (?:la remise du dernier|le paiement en entier)/.test(texte))
    erreurs.push("Le versement se compte en mois : au plus tard le 10 du mois qui suit.");
  return erreurs;
}

/** « Premiers pas » : les niveaux d'abord (contrôle commun), puis la période de chacun. */
function ecartsDemarrage(reglement: string, d: RegleComplete): string[] {
  const erreurs: string[] = [];
  const texte = aPlat(reglement);
  const duree = d.propres.dureeIndividuelleJours!;
  if (!texte.includes(`${duree} premiers jours`))
    erreurs.push("Le règlement ne porte pas la durée de chacun.");
  if (
    !texte.includes(
      `du ${jourEnLettres(d.propres.departAuPlusTotLe!, true)} si votre contrat est plus ancien`,
    )
  )
    erreurs.push("Le règlement ne porte pas le départ au plus tôt.");
  if (!texte.includes(`parties au plus tard le ${jourEnLettres(d.propres.entrantsJusquAu!, true)}`))
    erreurs.push("Le règlement ne porte pas la date de la dernière signature.");
  const paiement = `payées en entier au plus tard ${joursEntre(d.finLe, d.paiementJusquAu)} jours après le dernier d’entre eux`;
  if (!comparable(reglement).includes(comparable(paiement)))
    erreurs.push(`Le règlement ne porte pas le délai de paiement du client (« ${paiement} »).`);
  return erreurs;
}

/** Tout ce qui empêche d'enregistrer ou de publier ce règlement avec cette définition. */
export function erreursDuReglement(
  titre: string,
  reglement: string,
  d: RegleComplete & { marches: readonly Marche[] },
): string[] {
  const definition = erreursDesReglesPropres(d);
  if (definition.length) return definition;
  if (d.niveau !== "cooptation") {
    const erreurs = validerReglementPaliers(titre, reglement, {
      marches: d.marches,
      debutLe: d.debutLe,
      finLe: d.finLe,
      paiementJusquAu: d.paiementJusquAu,
      prixNetMinimumCents: d.prixNetMinimumCents,
      carenceJours: d.carenceJours,
      periodeDeChacun: d.niveau === "demarrage",
    });
    return d.niveau === "demarrage" && reglement
      ? [...erreurs, ...ecartsDemarrage(reglement, d)]
      : erreurs;
  }
  if (!reglement) return ["Le règlement est obligatoire."];
  return [...erreursDeTexte(titre, reglement), ...ecartsPresentation(reglement, d)];
}

type LigneChallenge = {
  titre: string;
  niveau: string | null;
  debutLe: Date;
  finLe: Date;
  paiementJusquAu: Date | null;
  reglement: string;
  prixNetMinimumCents: number | null;
  carenceJours: number | null;
  dureeIndividuelleJours: number | null;
  departAuPlusTotLe: Date | null;
  entrantsJusquAu: Date | null;
  fenetreMois: number | null;
  plafondBeneficiaires: number | null;
};

const enJour = (d: Date): string => d.toISOString().slice(0, 10);

/** Les règles propres d'une ligne de la base, telles que le formulaire les saisit. */
export function reglesPropresDe(
  c: Pick<
    LigneChallenge,
    | "dureeIndividuelleJours"
    | "departAuPlusTotLe"
    | "entrantsJusquAu"
    | "fenetreMois"
    | "plafondBeneficiaires"
  >,
): ReglesPropres {
  return {
    dureeIndividuelleJours: c.dureeIndividuelleJours ?? null,
    departAuPlusTotLe: c.departAuPlusTotLe ? enJour(c.departAuPlusTotLe) : null,
    entrantsJusquAu: c.entrantsJusquAu ? enJour(c.entrantsJusquAu) : null,
    fenetreMois: c.fenetreMois ?? null,
    plafondBeneficiaires: c.plafondBeneficiaires ?? null,
  };
}

/** Les mêmes, en texte pour les champs du formulaire. */
export function textesDesRegles(p: ReglesPropres): Record<keyof ReglesPropres, string> {
  return {
    dureeIndividuelleJours: String(p.dureeIndividuelleJours ?? ""),
    departAuPlusTotLe: p.departAuPlusTotLe ?? "",
    entrantsJusquAu: p.entrantsJusquAu ?? "",
    fenetreMois: String(p.fenetreMois ?? ""),
    plafondBeneficiaires: String(p.plafondBeneficiaires ?? ""),
  };
}

/** Les colonnes à écrire pour ces règles (nul = sans objet), type d'affichage compris. */
export function colonnesPropres(niveau: string, p: ReglesPropres) {
  const jour = (j: string | null) => (j ? new Date(`${j}T00:00:00.000Z`) : null);
  return {
    typeLigne: niveau === "cooptation" ? "presentes" : "marches",
    dureeIndividuelleJours: p.dureeIndividuelleJours,
    departAuPlusTotLe: jour(p.departAuPlusTotLe),
    entrantsJusquAu: jour(p.entrantsJusquAu),
    fenetreMois: p.fenetreMois,
    plafondBeneficiaires: p.plafondBeneficiaires,
  };
}

export type RefusRegleChacun = "regle_propre_differente" | "presentation_trop_tot";

/**
 * Au moment de publier (le jour `publieLe`) : le règlement ENREGISTRÉ dit-il encore ce que les colonnes
 * enregistrées feront compter ? « Présenter un contact » compte les contrats signés à partir du jour de la
 * publication : publié avant son premier jour, le calcul en écarterait. `null` pour les autres types.
 */
export function refusDePublier(
  c: LigneChallenge,
  paliers: readonly { seuil: number; montantHtCents: number }[],
  publieLe: string,
): RefusRegleChacun | null {
  const niveau = c.niveau ?? "mensuel";
  if (!estPropre(niveau)) return null;
  if (niveau === "cooptation" && publieLe < enJour(c.debutLe)) return "presentation_trop_tot";
  const erreurs = erreursDuReglement(c.titre, c.reglement, {
    niveau,
    debutLe: enJour(c.debutLe),
    finLe: enJour(c.finLe),
    paiementJusquAu: c.paiementJusquAu ? enJour(c.paiementJusquAu) : "",
    marches: paliers.map((p) => ({
      seuil: p.seuil,
      montantHtCents: p.montantHtCents,
      typeRecompense: "argent",
      libelleRecompense: null,
    })),
    prixNetMinimumCents: c.prixNetMinimumCents ?? null,
    carenceJours: c.carenceJours ?? null,
    propres: reglesPropresDe(c),
  });
  return erreurs.length ? "regle_propre_differente" : null;
}

export type RefusReserve =
  | "reserve_phrase_manquante"
  | "reserve_phrase_sans_case"
  | "reserve_type"
  | "reserve_reference_absente"
  | "reserve_reference_differente"
  | "reserve_cumul";

const PHRASE_RESERVE = /dont les (\d+) jours de premiers pas sont terminés/;
/** Les autres endroits du règlement d'un réservé qui redisent la durée. */
const AUTRES_DUREES = [/ces (\d+) jours partent/g, /pendant vos (\d+) jours compte/g];

/**
 * Challenge réservé : la case et le règlement disent-ils la même chose que « Premiers pas » ? Même contrôle à
 * la publication et au constat. `null` : rien à redire (ou challenge ordinaire, sans la phrase).
 */
export function refusDuReserve(
  c: { niveau: string | null; reglement: string; reserveApresId: string | null },
  reference: ReglesFenetre | null | undefined,
): RefusReserve | null {
  const texte = comparable(c.reglement);
  const phrase = PHRASE_RESERVE.exec(texte);
  if (!c.reserveApresId) return phrase ? "reserve_phrase_sans_case" : null;
  if (!phrase) return "reserve_phrase_manquante";
  const niveau = c.niveau ?? "mensuel";
  if (niveau !== "mensuel" && niveau !== "temps_fort") return "reserve_type";
  const duree = reference?.dureeIndividuelleJours;
  const depart = reference?.departAuPlusTotLe;
  if (!duree || !depart) return "reserve_reference_absente";
  const durees = [
    Number(phrase[1]),
    ...AUTRES_DUREES.flatMap((m) => [...texte.matchAll(m)].map((x) => Number(x[1]))),
  ];
  const date = comparable(`ou du ${jourEnLettres(depart, true)} si votre contrat est plus ancien`);
  if (durees.some((n) => n !== duree) || !texte.includes(date))
    return "reserve_reference_differente";
  return /aux primes des autres challenges publiés|peut compter dans plusieurs challenges/.test(
    texte,
  )
    ? "reserve_cumul"
    : null;
}
