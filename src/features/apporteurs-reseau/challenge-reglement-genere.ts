/**
 * Règlement d'un challenge à plusieurs niveaux, écrit en phrases simples à partir de sa définition.
 *
 * Pur. AUCUN montant, seuil ni date n'est écrit ici : tout vient des arguments. Le texte produit
 * est un brouillon que la console laisse relire et corriger avant toute publication.
 *
 * ⚠️ Certaines phrases sont RECONNUES par le calcul des primes (prix minimum, attente après le
 * rapport, commande de l'apporteur lui-même) : les reformuler change ce qui est contrôlé.
 */
import {
  attenteApresRapport,
  eurosVersCentimes,
  jourEnLettres,
  jourValide,
  lireConditionDePrix,
  montantEnLettres,
  periodeEnLettres,
  reglementExclutLAutoAchat,
} from "./challenge-regles";
import { formulesInterdites } from "./challenge-textes-interdits";
import { dateLimite } from "./versement-mensuel-regles";

export const TYPES_RECOMPENSE = [
  "argent",
  "bon_achat",
  "coffret",
  "voyage",
  "objet",
  "autre",
] as const;
export type TypeRecompense = (typeof TYPES_RECOMPENSE)[number];
/** Seule récompense que le calcul et le contrat savent payer aujourd'hui (les autres : lot 5-G1). */
export const TYPES_CREABLES: readonly TypeRecompense[] = ["argent"];

export const LIBELLES_RECOMPENSE: Record<TypeRecompense, string> = {
  argent: "Prime en argent",
  bon_achat: "Bon d'achat",
  coffret: "Coffret",
  voyage: "Voyage",
  objet: "Objet",
  autre: "Autre",
};

export interface Marche {
  seuil: number;
  montantHtCents: number;
  typeRecompense: TypeRecompense;
  libelleRecompense: string | null;
}

export interface DefinitionReglement {
  debutLe: string;
  finLe: string;
  paiementJusquAu: string;
  marches: readonly Marche[];
  prixNetMinimumCents: number | null;
  carenceJours: number | null;
  /** Vrai quand le règlement doit être accepté avant le versement (lot à venir). */
  acceptationExigee?: boolean;
}

const journees = (n: number): string => (n === 1 ? "1 Journée" : `${n} Journées`);
const euros = (cents: number): string => `${montantEnLettres(cents)} HT`;

/** Jours pour payer une facture reçue de l'apporteur (contrat). */
const JOURS_POUR_PAYER = 30;
/** Au-delà de deux mois, le contrat demande une date de versement par niveau. */
const JOURS_PERIODE_LONGUE = 62;

const NOMBRE_DE_NIVEAUX = ["", "un", "deux", "trois", "quatre", "cinq", "six"];

export function phraseDeMarche(m: Pick<Marche, "seuil" | "montantHtCents">): string {
  return `À partir de ${journees(m.seuil)} : ${euros(m.montantHtCents)} en tout.`;
}

/** Le 10 du mois qui suit ce jour, en lettres (contrat 2.13, article 4.8.5). */
const dixDuMoisSuivant = (jour: string): string =>
  jourEnLettres(dateLimite(jour.slice(0, 7)).jour, true);
/** « mars 2027 ». */
const moisEnLettres = (jour: string): string => jourEnLettres(jour, true).replace(/^\S+ /, "");

/**
 * Le règlement, clause par clause sur le modèle validé des challenges 2027. Changer une phrase ici
 * change ce qui est promis : le contrat (articles 4.8.1 à 4.8.6) et le calcul doivent suivre.
 */
export function genererReglement(d: DefinitionReglement): string {
  const fin = jourEnLettres(d.finLe, true);
  const [premiere, ...suite] = d.marches as [Marche, ...Marche[]];
  const derniere = d.marches.at(-1)!;
  const carence = d.carenceJours ?? 0;
  const longue =
    (Date.parse(`${d.finLe}T00:00:00Z`) - Date.parse(`${d.debutLe}T00:00:00Z`)) / 86_400_000 >=
    JOURS_PERIODE_LONGUE;
  const prix = d.prixNetMinimumCents;
  // L'exemple montre un nombre de Journées entre deux niveaux quand il y en a un.
  const [avant, apres] = d.marches.slice(-2);
  const exemple =
    avant && apres ? (avant.seuil + 1 < apres.seuil ? avant.seuil + 1 : avant.seuil) : null;
  const paye = exemple === null ? null : d.marches.filter((m) => m.seuil <= exemple).at(-1)!;

  const blocs: string[] = [
    suite.length
      ? `Une prime à ${NOMBRE_DE_NIVEAUX[d.marches.length] ?? d.marches.length} niveaux, de ${euros(premiere.montantHtCents).replace(/ HT$/, "")} à ${euros(derniere.montantHtCents)} en tout, aux conditions ci-dessous.`
      : `Une prime de ${euros(premiere.montantHtCents)} en tout, aux conditions ci-dessous.`,
    `Participation libre et gratuite, ${d.acceptationExigee ? "" : "sans inscription, "}sans objectif et sans classement. ${d.acceptationExigee ? "Vous acceptez ce règlement dans votre espace avant le versement d’une prime. " : ""}Cette prime s’ajoute à vos commissions et aux primes des autres challenges publiés, si vous en remplissez les conditions. Ne pas l’obtenir ne change rien à votre contrat ni à vos commissions.`,
    `Qui participe : tous les apporteurs sous contrat. Votre contrat doit être en cours le jour où le client signe la commande de chaque Journée comptée. S’il prend fin ensuite, vous gardez la prime si les autres conditions sont remplies. Si vous avez refusé, avant la publication de ce règlement, l’avenant à votre contrat qui prévoit ces primes, ce challenge s’ouvre à vous dès que vous l’acceptez, au plus tard le ${fin}. Demandez-le-nous : nous vous le proposons de nouveau. Toutes vos Journées de la période comptent alors.`,
    `Ce qui compte : les Journées IA que vous avez apportées vous-même, facturées au client ${periodeEnLettres(d.debutLe, d.finLe)} et payées en entier au plus tard le ${jourEnLettres(d.paiementJusquAu, true)}. La date qui compte ${longue ? "pour la période " : ""}est celle de la facture ; s’il y en a plusieurs pour une même commande, celle de la première. Une Journée trouvée par Axion-IA.com ne compte pas pour la prime. Une Journée commandée par vous ou par votre propre entreprise non plus. Une même Journée peut compter dans plusieurs challenges, mais une seule fois dans chacun.`,
  ];
  if (prix !== null)
    blocs.push(
      `Prix : une Journée compte seulement si son prix net facturé, remises déduites, est d’au moins ${euros(prix)}. Pour une commande de plusieurs Journées, le prix net de la commande est divisé par le nombre de Journées. Si la commande contient aussi une autre prestation, seule la part des Journées est prise en compte.`,
    );
  blocs.push(
    [
      "Combien : le montant dépend du nombre de Journées qui comptent.",
      ...d.marches.map((m) => `- ${phraseDeMarche(m)}`),
      `Chaque montant est un total. Les niveaux (les « paliers » de votre contrat) ne s’additionnent jamais : vous recevez le montant du plus haut niveau atteint, une seule fois par apporteur.${exemple !== null && paye ? ` Exemple : avec ${journees(exemple)}, vous recevez ${euros(paye.montantHtCents)} en tout.` : ""} Il n’y a pas de niveau au-dessus de ${journees(derniere.seuil)}.`,
    ].join("\n"),
  );
  const deuxieme = suite[0];
  if (deuxieme)
    blocs.push(
      `Versement en plusieurs fois : si vous atteignez un niveau plus élevé après un premier versement, nous versons seulement la différence. Exemple : vous avez reçu ${euros(premiere.montantHtCents)} pour ${journees(premiere.seuil)}. ${deuxieme.seuil - premiere.seuil === 1 ? "Une autre Journée est payée à temps" : "D’autres Journées sont payées à temps"} et vous arrivez à ${deuxieme.seuil}. Nous complétons, pour arriver à ${euros(deuxieme.montantHtCents)} en tout.`,
    );
  blocs.push(
    `Remboursement avant un versement : une Journée remboursée en entier ne compte plus. ${prix !== null ? `Après un remboursement partiel, le prix net restant de la commande est divisé par le nombre de Journées. S’il reste au moins ${euros(prix)} par Journée, toutes les Journées de la commande comptent ; en dessous, aucune ne compte. ` : ""}Nous recomptons alors vos Journées : la prime est celle du niveau encore atteint. ${premiere.seuil === 1 ? "Si aucune Journée ne compte, il n’y a pas de prime." : `En dessous de ${journees(premiere.seuil)}, il n’y a pas de prime.`}`,
    `Vérification : la prime n’est pas automatique. Une personne d’Axion-IA.com vérifie chaque condition avant chaque versement${carence > 0 ? `, et attend ${carence} jours après la remise du rapport de chaque Journée nécessaire au niveau versé` : ""}. Si un client conteste par écrit une Journée ou sa facture, cette Journée attend la fin de la contestation. Le niveau que vous atteignez sans elle est versé normalement.`,
  );
  const moisLimite = moisEnLettres(d.paiementJusquAu);
  const siRapport =
    carence > 0
      ? ` ou, si la vérification du dernier rapport nécessaire finit après le mois ${/^[ao]/.test(moisLimite) ? "d’" : "de "}${moisLimite}, au plus tard le 10 du mois qui suit la fin de cette vérification`
      : "";
  const siRapportLong =
    carence > 0
      ? ` ou, si elle est plus tardive, la fin de la vérification du dernier rapport nécessaire (${carence} jours après sa remise)`
      : "";
  const auDebutDuMois =
    "Il peut être versé plus tôt : nous réunissons vos versements une fois par mois, au début du mois.";
  blocs.push(
    longue
      ? `Quand : rien n’est versé avant que le client ait payé. Chaque niveau a sa propre date : il est versé au plus tard le 10 du mois qui suit le paiement en entier de la Journée qui le fait atteindre${siRapportLong}. Les Journées se comptent dans l’ordre où elles sont payées en entier. Pour un niveau atteint avant la publication de ce règlement, le mois de la publication remplace celui du paiement. ${auDebutDuMois} Les autres Journées ne retardent pas ce versement.`
      : `Quand : rien n’est versé avant que le client ait payé. Chaque niveau atteint est versé au plus tard le ${dixDuMoisSuivant(d.paiementJusquAu)}${siRapport}. ${auDebutDuMois} Les autres Journées ne retardent pas ce versement.`,
    `Facture : si votre contrat prévoit ces primes (dès sa signature, ou par un avenant que vous avez accepté), nous établissons la facture pour vous. Sinon, si vous participez à ce challenge (voir « Qui participe »), la prime vous reste due. Nous vous envoyons le détail du calcul dès que la vérification est finie, et au plus tard à la date de versement. Vous nous envoyez ensuite votre facture. Nous la payons dans les ${JOURS_POUR_PAYER} jours qui suivent sa réception, et au plus tard à la date de versement si nous la recevons au moins cinq jours ouvrés avant cette date. Si l’avenant prend effet après la date de versement et que vous ne nous avez pas envoyé de facture, nous versons la prime dans les cinq jours ouvrés qui suivent. Ces règles valent pour chaque versement.`,
    `Informations pour le versement : comme pour vos commissions, il faut une entreprise active au registre public, un régime de TVA déclaré, un compte bancaire à votre nom et les autres pièces prévues par votre contrat. S’il en manque une, le versement attend ; la prime n’est pas perdue. Si votre contrat a pris fin parce que votre entreprise a fermé, la prime est versée comme le prévoit votre contrat pour les commissions, même sans entreprise active. Le versement a lieu au plus tard le 10 du mois qui suit la réception de ce qui manquait ou la fin d’une contestation, ou à la date de versement ci-dessus si elle est plus tardive. Si votre contrat ne prévoit pas ces primes et que vous nous envoyez vous-même votre facture, ce délai du 10 ne s’applique pas : nous la payons dans les ${JOURS_POUR_PAYER} jours qui suivent la réception de ce qui manquait ou la fin de la contestation, ou à la date prévue au paragraphe « Facture » si elle est plus tardive.`,
    "Somme versée : elle vous reste acquise, même si une Journée est remboursée ensuite, sauf fraude, erreur de calcul ou somme versée deux fois.",
    "Évolution : une règle déjà publiée n’est jamais durcie en cours de challenge, sauf si la loi l’impose.",
  );
  return blocs.join("\n\n");
}

const aPlat = (t: string): string => t.replace(/[\u00a0\u202f]/g, " ").replace(/\s+/g, " ");

/** Les niveaux écrits dans un règlement (« À partir de N Journées : X € HT »), dans l'ordre du texte. */
export function niveauxDuReglement(reglement: string): Pick<Marche, "seuil" | "montantHtCents">[] {
  const re =
    /à partir de (\d{1,3}) journées?(?: ia)? : (\d{1,3}(?: \d{3})+|\d+)(?:,(\d{1,2}))? ?€ ht/g;
  return [...aPlat(reglement).toLowerCase().matchAll(re)].map((m) => ({
    seuil: Number(m[1]),
    montantHtCents:
      Number(m[2]!.replace(/ /g, "")) * 100 + Number((m[3] ?? "").padEnd(2, "0") || 0),
  }));
}

/** Ce que le règlement promet et ce qui est saisi doivent être la même chose, dans les deux sens. */
export function ecartsAvecLaSaisie(
  reglement: string,
  s: {
    marches: readonly Marche[];
    debutLe: string;
    finLe: string;
    paiementJusquAu: string;
    prixNetMinimumCents: number | null;
    carenceJours: number | null;
  },
): string[] {
  const erreurs: string[] = [];
  const cle = (m: Pick<Marche, "seuil" | "montantHtCents">) => `${m.seuil}:${m.montantHtCents}`;
  const ecrits = niveauxDuReglement(reglement);
  const lus = new Set(ecrits.map(cle));
  const saisis = new Set(s.marches.map(cle));
  for (const m of s.marches)
    if (!lus.has(cle(m)))
      erreurs.push(`Le règlement ne porte pas le niveau « ${phraseDeMarche(m)} ».`);
  for (const m of ecrits)
    if (!saisis.has(cle(m)))
      erreurs.push(`Le règlement promet un niveau qui n'est pas saisi : « ${phraseDeMarche(m)} ».`);
  const texte = aPlat(reglement);
  const periode = periodeEnLettres(s.debutLe, s.finLe);
  // « entre le 1er janvier et le 31 décembre 2031 » : l'année peut n'être écrite qu'une fois.
  const courte =
    s.debutLe.slice(0, 4) === s.finLe.slice(0, 4)
      ? `entre le ${jourEnLettres(s.debutLe, false)} et le ${jourEnLettres(s.finLe, true)}`
      : periode;
  if (!texte.includes(periode) && !texte.includes(courte))
    erreurs.push(`Le règlement ne porte pas la période saisie (« ${periode} »).`);
  const limite = `au plus tard le ${jourEnLettres(s.paiementJusquAu, true)}`;
  if (!texte.includes(`payées en entier ${limite}`))
    erreurs.push(`Le règlement ne porte pas la date limite de paiement saisie (« ${limite} »).`);
  // Aucune AUTRE période ni date limite : le calcul ne connaît que celles de la saisie.
  const jourEcrit = String.raw`(?:1er|\d{1,2}) [a-zéû]+ \d{4}`;
  const autre = (avant: string, attendu: string) =>
    [...texte.matchAll(new RegExp(`${avant}(${jourEcrit})`, "g"))].some((m) => m[1] !== attendu);
  const periodes = texte.match(
    new RegExp(
      String.raw`entre le (?:1er|\d{1,2})(?: [a-zéû]+)?(?: \d{4})? et le ${jourEcrit}`,
      "g",
    ),
  );
  if (periodes?.some((p) => p !== periode && p !== courte))
    erreurs.push("Le règlement cite une autre période que celle saisie.");
  if (autre("payées en entier au plus tard le ", jourEnLettres(s.paiementJusquAu, true)))
    erreurs.push("Le règlement cite une autre date limite de paiement que celle saisie.");
  if (autre("vous l[’']acceptez, au plus tard le ", jourEnLettres(s.finLe, true)))
    erreurs.push("La date limite pour accepter l'avenant n'est pas le dernier jour saisi.");
  const versement = dixDuMoisSuivant(s.paiementJusquAu);
  if (autre("niveau atteint est versé au plus tard le ", versement))
    erreurs.push(`La date de versement écrite n'est pas la bonne (attendu : « ${versement} »).`);
  const moisLimite = moisEnLettres(s.paiementJusquAu);
  if (
    [...texte.matchAll(/finit après le mois (?:de |d[’'])([a-zéû]+ \d{4})/g)].some(
      (m) => m[1] !== moisLimite,
    )
  )
    erreurs.push(`Le mois de la vérification n'est pas le bon (attendu : « ${moisLimite} »).`);
  // Ancienne règle : un nombre de jours au lieu du 10 du mois suivant.
  if (/\d+ jours après (?:la remise du dernier rapport|le paiement en entier)/.test(texte))
    erreurs.push("Le versement se compte en mois : au plus tard le 10 du mois qui suit.");
  if (
    [...texte.matchAll(/\((\d{1,3}) jours après sa remise\)/g)].some(
      (m) => Number(m[1]) !== (s.carenceJours ?? 0),
    )
  )
    erreurs.push("Le délai de vérification écrit n'est pas celui réglé.");
  const prix = lireConditionDePrix(reglement);
  const lu = prix.etat === "minimum" ? prix.cents : null;
  if (prix.etat === "douteuse" || lu !== s.prixNetMinimumCents)
    erreurs.push(
      s.prixNetMinimumCents === null
        ? "Le règlement parle d'un prix minimum, mais aucun n'est réglé."
        : `Le règlement ne porte pas le prix minimum réglé (${euros(s.prixNetMinimumCents)}).`,
    );
  if ((attenteApresRapport(reglement) ?? 0) !== (s.carenceJours ?? 0))
    erreurs.push(
      "Le règlement ne porte pas le délai réglé après la remise du rapport (« Réglages »).",
    );
  if (!reglementExclutLAutoAchat(reglement))
    erreurs.push(
      "Le règlement ne dit pas qu'une Journée commandée par l'apporteur ou par sa propre entreprise ne compte pas.",
    );
  return erreurs;
}

/** Niveaux que la console sait créer. Les autres mécaniques arrivent avec leurs lots. */
export const NIVEAUX_CREABLES = {
  mensuel: "Mensuel",
  temps_fort: "Temps fort",
  annuel: "Annuel",
} as const;
export type NiveauCreable = keyof typeof NIVEAUX_CREABLES;

export interface MarcheBrute {
  seuil: string;
  montant: string;
  type: string;
  libelle: string;
}

export type CleTexte =
  | "titre"
  | "niveau"
  | "debutLe"
  | "finLe"
  | "paiementJusquAu"
  | "theme"
  | "saison"
  | "couleurFamille"
  | "accrocheEmail"
  | "reglement";

export const CLES_TEXTE: readonly CleTexte[] = [
  "titre",
  "niveau",
  "debutLe",
  "finLe",
  "paiementJusquAu",
  "theme",
  "saison",
  "couleurFamille",
  "accrocheEmail",
  "reglement",
];

export type TextesSaisis = Record<CleTexte, string>;

export interface ChallengePaliersSaisi {
  titre: string;
  niveau: NiveauCreable;
  debutLe: string;
  finLe: string;
  paiementJusquAu: string;
  theme: string | null;
  saison: string | null;
  couleurFamille: string | null;
  accrocheEmail: string | null;
  marches: Marche[];
}

const LONGUEURS = {
  theme: 80,
  saison: 40,
  couleurFamille: 40,
  accrocheEmail: 200,
} as const;

/** Contrôle de tout sauf le règlement (il peut être généré à partir de ce résultat). */
export function validerDefinition(
  textes: TextesSaisis,
  brutes: readonly MarcheBrute[],
  marchesMax: number,
): { ok: true; valeur: ChallengePaliersSaisi } | { ok: false; erreurs: string[] } {
  const erreurs: string[] = [];
  const t = (k: CleTexte) => textes[k].trim();

  const titre = t("titre");
  if (!titre) erreurs.push("Le titre est obligatoire.");
  else if (titre.length > 120) erreurs.push("Le titre fait 120 caractères au plus.");
  const niveau = t("niveau");
  if (!Object.hasOwn(NIVEAUX_CREABLES, niveau))
    erreurs.push("Choisissez un type de challenge de la liste.");

  const debutLe = t("debutLe");
  const finLe = t("finLe");
  const paiement = t("paiementJusquAu");
  if (!jourValide(debutLe)) erreurs.push("Le premier jour n'est pas une date valide.");
  if (!jourValide(finLe)) erreurs.push("Le dernier jour n'est pas une date valide.");
  if (jourValide(debutLe) && jourValide(finLe) && finLe < debutLe)
    erreurs.push("Le dernier jour ne peut pas précéder le premier.");
  if (!jourValide(paiement)) erreurs.push("La date limite de paiement du client est obligatoire.");
  else if (jourValide(finLe) && paiement < finLe)
    erreurs.push("La date limite de paiement ne peut pas précéder le dernier jour.");
  if (niveau === "mensuel" && debutLe.slice(0, 7) !== finLe.slice(0, 7))
    erreurs.push("Un challenge mensuel commence et finit dans le même mois.");
  for (const cle of ["theme", "saison", "accrocheEmail"] as const) {
    const trouvees = formulesInterdites(t(cle));
    if (trouvees.length)
      erreurs.push(`La présentation contient une formule interdite : ${trouvees.join(", ")}.`);
  }
  for (const [cle, max] of Object.entries(LONGUEURS) as [keyof typeof LONGUEURS, number][])
    if (t(cle).length > max) erreurs.push(`Un champ dépasse ${max} caractères.`);

  const marches: Marche[] = [];
  if (brutes.length < 1) erreurs.push("Ajoutez au moins un niveau.");
  else if (brutes.length > marchesMax) erreurs.push(`${marchesMax} niveaux au plus.`);
  else
    brutes.forEach((b, i) => {
      const n = i + 1;
      const seuil = /^\d{1,3}$/.test(b.seuil.trim()) ? Number(b.seuil.trim()) : 0;
      const montant = eurosVersCentimes(b.montant);
      const libelle = b.libelle.trim();
      if (seuil < 1) erreurs.push(`Niveau ${n} : le nombre de Journées va de 1 à 999.`);
      if (montant === null)
        erreurs.push(`Niveau ${n} : le montant est un nombre d'euros, au-dessus de 0.`);
      if (!(TYPES_CREABLES as readonly string[]).includes(b.type))
        erreurs.push(`Niveau ${n} : seule une prime en argent peut être créée pour l'instant.`);
      if (libelle.length > 200)
        erreurs.push(`Niveau ${n} : la description dépasse 200 caractères.`);
      const precedente = marches[marches.length - 1];
      if (precedente && (seuil <= precedente.seuil || (montant ?? 0) <= precedente.montantHtCents))
        erreurs.push(
          `Niveau ${n} : le nombre de Journées et le montant sont plus grands qu'au niveau précédent.`,
        );
      marches.push({
        seuil,
        montantHtCents: montant ?? 0,
        typeRecompense: b.type as TypeRecompense,
        libelleRecompense: libelle || null,
      });
    });

  if (erreurs.length) return { ok: false, erreurs };
  return {
    ok: true,
    valeur: {
      titre,
      niveau: niveau as NiveauCreable,
      debutLe,
      finLe,
      paiementJusquAu: paiement,
      theme: t("theme") || null,
      saison: t("saison") || null,
      couleurFamille: t("couleurFamille") || null,
      accrocheEmail: t("accrocheEmail") || null,
      marches,
    },
  };
}

/** Le titre et le règlement, comme pour un challenge à un seuil, plus l'accord avec la saisie. */
export function validerReglementPaliers(
  titre: string,
  reglement: string,
  saisie: Parameters<typeof ecartsAvecLaSaisie>[1],
): string[] {
  const erreurs: string[] = [];
  if (!reglement) return ["Le règlement est obligatoire."];
  if (reglement.length > 20_000) erreurs.push("Le règlement est trop long (20 000 caractères).");
  for (const [nom, texte] of [
    ["titre", titre],
    ["règlement", reglement],
  ] as const) {
    const trouvees = formulesInterdites(texte);
    if (trouvees.length)
      erreurs.push(
        `Le ${nom} contient une formule de pression ou interdite : ${trouvees.join(", ")}. Un challenge est une invitation libre.`,
      );
  }
  erreurs.push(...ecartsAvecLaSaisie(reglement, saisie));
  return erreurs;
}
