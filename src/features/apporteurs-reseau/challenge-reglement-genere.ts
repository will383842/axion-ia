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
  eurosVersCentimes,
  jourEnLettres,
  jourValide,
  montantEnLettres,
  periodeEnLettres,
} from "./challenge-regles";
import { formulesInterdites } from "./challenge-textes-interdits";

export const TYPES_RECOMPENSE = [
  "argent",
  "bon_achat",
  "coffret",
  "voyage",
  "objet",
  "autre",
] as const;
export type TypeRecompense = (typeof TYPES_RECOMPENSE)[number];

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
  paiementJusquAu: string | null;
  marches: readonly Marche[];
  prixNetMinimumCents: number | null;
  carenceJours: number | null;
  plafondAnnuelCents: number | null;
  /** Vrai quand le règlement doit être accepté avant le versement (lot à venir). */
  acceptationExigee?: boolean;
}

const journees = (n: number): string => (n === 1 ? "1 Journée IA" : `${n} Journées IA`);

export function phraseDeMarche(m: Marche): string {
  const recompense =
    m.typeRecompense === "argent"
      ? ""
      : ` Elle peut prendre la forme suivante : ${m.libelleRecompense ?? LIBELLES_RECOMPENSE[m.typeRecompense]}.`;
  return `À partir de ${journees(m.seuil)} : ${montantEnLettres(m.montantHtCents)} HT en tout.${recompense}`;
}

export function genererReglement(d: DefinitionReglement): string {
  const periode = periodeEnLettres(d.debutLe, d.finLe);
  const paiement = d.paiementJusquAu
    ? ` et payées en entier au plus tard le ${jourEnLettres(d.paiementJusquAu, true)}`
    : " et payées en entier";
  // Le cumul est dit comme dans les règlements : entre challenges, chacun à ses conditions.
  const cumul =
    "Cette prime s'ajoute à vos commissions et aux primes des autres challenges publiés, si vous en remplissez les conditions.";
  const blocs: string[] = [
    d.acceptationExigee
      ? `Participation libre et gratuite, sans objectif et sans comparaison entre apporteurs. Vous acceptez ce règlement avant le versement d'une prime. ${cumul} Ne pas l'obtenir ne change rien à votre contrat ni à vos commissions.`
      : `Participation libre et gratuite, sans inscription, sans objectif et sans comparaison entre apporteurs. ${cumul} Ne pas l'obtenir ne change rien à votre contrat ni à vos commissions.`,
    "Qui participe : tous les apporteurs sous contrat. Votre contrat est en cours le jour où le client signe la commande de chaque Journée comptée.",
    `Ce qui compte : les Journées IA que vous avez apportées vous-même, facturées au client ${periode}${paiement}. La date qui compte est celle de la facture. Une Journée trouvée par Axion-IA.com ne compte pas. Une Journée commandée par vous ou par votre propre entreprise non plus. Une même Journée peut compter dans plusieurs challenges, mais une seule fois dans chacun.`,
  ];
  if (d.prixNetMinimumCents !== null)
    blocs.push(
      `Prix : une Journée compte seulement si son prix net facturé, remises déduites, est d'au moins ${montantEnLettres(d.prixNetMinimumCents)} HT. Pour une commande de plusieurs Journées, le prix net de la commande est divisé par le nombre de Journées.`,
    );
  blocs.push(
    [
      "Les niveaux :",
      ...d.marches.map((m) => `- ${phraseDeMarche(m)}`),
      "Le montant d'un niveau est un TOTAL, pas une somme : seul le niveau le plus haut que vous atteignez est payé, une seule fois. Les montants des niveaux ne s'additionnent pas.",
    ].join("\n"),
    "Remboursement avant le versement : une Journée remboursée en entier ne compte plus. Après un remboursement partiel, le prix net restant de la commande est divisé par le nombre de Journées.",
  );
  if (d.carenceJours !== null && d.carenceJours > 0)
    blocs.push(
      `Vérification : la prime n'est pas automatique. Une personne d'Axion-IA.com vérifie chaque condition et attend ${d.carenceJours} jours après la remise du rapport de chaque Journée comptée.`,
    );
  else
    blocs.push(
      "Vérification : la prime n'est pas automatique. Une personne d'Axion-IA.com vérifie chaque condition avant le versement.",
    );
  blocs.push(
    "Versement : rien n'est versé avant que le client ait payé. Il suit les mêmes conditions que vos commissions : entreprise active au registre public, régime de TVA déclaré, compte bancaire à votre nom et pièces prévues par votre contrat. S'il en manque une, le versement attend ; la prime n'est pas perdue.",
  );
  if (d.plafondAnnuelCents !== null)
    blocs.push(
      `Repère annuel : au-delà de ${montantEnLettres(d.plafondAnnuelCents)} HT de primes dans l'année, une personne d'Axion-IA.com examine le dossier. Une prime gagnée n'est jamais réduite.`,
    );
  blocs.push(
    "Prime versée : elle vous reste acquise, sauf fraude, erreur de calcul ou somme versée deux fois.",
    "Évolution : une règle déjà publiée n'est jamais durcie en cours de challenge, sauf si la loi l'impose.",
  );
  return blocs.join("\n\n");
}

/** Les montants et seuils des marches qui ne se retrouvent pas dans le règlement. */
export function marchesAbsentesDuReglement(
  reglement: string,
  marches: readonly Marche[],
): Marche[] {
  const aPlat = (t: string): string => t.replace(/[\u00a0\u202f]/g, " ").replace(/\s+/g, " ");
  const texte = aPlat(reglement);
  return marches.filter(
    (m) =>
      !texte.includes(`${journees(m.seuil)} : ${aPlat(montantEnLettres(m.montantHtCents))} HT`),
  );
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
  paiementJusquAu: string | null;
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
  if (!Object.hasOwn(NIVEAUX_CREABLES, niveau)) erreurs.push("Choisissez un niveau de la liste.");

  const debutLe = t("debutLe");
  const finLe = t("finLe");
  const paiement = t("paiementJusquAu");
  if (!jourValide(debutLe)) erreurs.push("Le premier jour n'est pas une date valide.");
  if (!jourValide(finLe)) erreurs.push("Le dernier jour n'est pas une date valide.");
  if (jourValide(debutLe) && jourValide(finLe) && finLe < debutLe)
    erreurs.push("Le dernier jour ne peut pas précéder le premier.");
  if (paiement !== "") {
    if (!jourValide(paiement)) erreurs.push("La date limite de paiement n'est pas valide.");
    else if (jourValide(finLe) && paiement < finLe)
      erreurs.push("La date limite de paiement ne peut pas précéder le dernier jour.");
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
      if (!(TYPES_RECOMPENSE as readonly string[]).includes(b.type))
        erreurs.push(`Niveau ${n} : choisissez un type de récompense.`);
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
      paiementJusquAu: paiement || null,
      theme: t("theme") || null,
      saison: t("saison") || null,
      couleurFamille: t("couleurFamille") || null,
      accrocheEmail: t("accrocheEmail") || null,
      marches,
    },
  };
}

/** Le titre et le règlement, comme pour un challenge à un seuil, plus les niveaux écrits dedans. */
export function validerReglementPaliers(
  titre: string,
  reglement: string,
  marches: readonly Marche[],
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
  for (const m of marchesAbsentesDuReglement(reglement, marches))
    erreurs.push(
      `Le règlement ne porte pas le niveau « ${phraseDeMarche(m)} » : générez-le à nouveau ou corrigez-le.`,
    );
  return erreurs;
}
