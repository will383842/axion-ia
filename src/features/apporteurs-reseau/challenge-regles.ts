/**
 * Challenges d'apporteurs — règles PURES (aucune base, aucune horloge implicite).
 *
 * Un challenge est une INVITATION LIBRE : aucun objectif imposé, aucun classement nominatif,
 * aucun compteur ni relance (risque de salariat). Ce module ne porte que la règle publiée :
 * jamais un chiffre propre à un apporteur.
 *
 * Les dates sont des JOURS CIVILS DE PARIS, chaînes « AAAA-MM-JJ », comparées comme des chaînes
 * (jamais des instants : ni `minuitParisUtc`, ni `finDeJourneeParis`).
 */
import { createHash } from "node:crypto";

import {
  afficheCanonique,
  afficheDepuisFormulaire,
  validerAffiche,
  type Affiche,
} from "./challenge-affiche-cartes";
import { formulesInterdites } from "./challenge-textes-interdits";

export const PRODUITS_CHALLENGE = ["journee-ia"] as const;
export const CRITERES_CHALLENGE = ["facturees_dans_la_periode"] as const;
export type ProduitChallenge = (typeof PRODUITS_CHALLENGE)[number];
export type CritereChallenge = (typeof CRITERES_CHALLENGE)[number];
export type StatutChallenge = "brouillon" | "publie" | "archive";

export const LIBELLE_PRODUIT: Record<ProduitChallenge, string> = { "journee-ia": "Journée IA" };
export const LIBELLE_PRODUIT_PLURIEL: Record<ProduitChallenge, string> = {
  "journee-ia": "Journées IA",
};
export const LIBELLE_CRITERE: Record<CritereChallenge, string> = {
  facturees_dans_la_periode: "Facturées dans la période",
};

const JOUR = /^\d{4}-\d{2}-\d{2}$/;
const PRIME_MAX_CENTS = 100_000_000; // 1 000 000 € : très au-dessous de la borne INT4

/** Vrai pour un vrai jour du calendrier (« 2026-02-30 » est faux). */
export function jourValide(j: string): boolean {
  if (!JOUR.test(j)) return false;
  const d = new Date(`${j}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === j;
}

/** « 2 000 », « 2000,50 », « 2 000.5 » → centimes ; null si illisible ou ≤ 0. */
export function eurosVersCentimes(brut: string): number | null {
  const s = brut
    .replace(/[\s  ]/g, "")
    .replace(",", ".")
    .replace(/€$/, "");
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const cents = Math.round(Number(s) * 100);
  return cents > 0 && cents <= PRIME_MAX_CENTS ? cents : null;
}

export interface SaisieChallenge {
  titre: string;
  debutLe: string;
  finLe: string;
  paiementJusquAu: string | null;
  produit: ProduitChallenge;
  critere: CritereChallenge;
  seuil: number;
  primeHtCents: number;
  reglement: string;
  /** Cartes « propres à ce challenge » de l'affiche ; vide ou absent = aucune carte. */
  affiche?: Affiche | null;
}

export type ResultatSaisie =
  { ok: true; valeur: SaisieChallenge } | { ok: false; erreurs: string[] };

/** Contrôle de la saisie de la console (texte brut du formulaire). */
export function validerSaisie(brut: Record<string, string | undefined>): ResultatSaisie {
  const erreurs: string[] = [];
  const t = (k: string) => (brut[k] ?? "").trim();
  const titre = t("titre");
  if (!titre) erreurs.push("Le titre est obligatoire.");
  else if (titre.length > 120) erreurs.push("Le titre fait 120 caractères au plus.");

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

  const produit = t("produit");
  if (!(PRODUITS_CHALLENGE as readonly string[]).includes(produit))
    erreurs.push("Choisissez un produit de la liste.");
  const critere = t("critere");
  if (!(CRITERES_CHALLENGE as readonly string[]).includes(critere))
    erreurs.push("Choisissez le critère de la liste.");

  const seuil = Number(t("seuil"));
  if (!Number.isInteger(seuil) || seuil < 1 || seuil > 999)
    erreurs.push("Le seuil est un entier de 1 à 999.");

  const primeHtCents = eurosVersCentimes(t("primeHt"));
  if (primeHtCents === null) erreurs.push("La prime est un montant en euros, supérieur à 0.");

  // Le règlement garde ses retours à la ligne : seulement les bords sont nettoyés.
  const reglement = (brut["reglement"] ?? "").trim();
  if (!reglement) erreurs.push("Le règlement est obligatoire.");
  else if (reglement.length > 20_000)
    erreurs.push("Le règlement est trop long (20 000 caractères).");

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

  // Cartes de l'affiche : chaque carte cochée doit retrouver son motif dans le règlement.
  const cartes = validerAffiche(afficheDepuisFormulaire(brut), reglement);
  if (!cartes.ok) erreurs.push(...cartes.erreurs);

  if (erreurs.length || primeHtCents === null || !cartes.ok) return { ok: false, erreurs };
  return {
    ok: true,
    valeur: {
      titre,
      debutLe,
      finLe,
      paiementJusquAu: paiement === "" ? null : paiement,
      produit: produit as ProduitChallenge,
      critere: critere as CritereChallenge,
      seuil,
      primeHtCents,
      reglement,
      affiche: cartes.valeur,
    },
  };
}

/**
 * Le règlement demande-t-il un accord avant le versement ? Seule la phrase du règlement généré vaut
 * demande. « douteux » : il parle de l'accepter autrement, ou se dit aussi « sans inscription ».
 */
export function accordDuReglement(reglement: string): "demande" | "aucun" | "douteux" {
  const t = reglement
    .normalize("NFC")
    .replace(/[\u00a0\u202f\s]+/g, " ")
    .replace(/’/g, "'")
    .toLowerCase();
  const demande = t.includes("vous acceptez ce règlement dans votre espace avant le versement");
  if (demande) return /(?:sans|aucune) inscription/.test(t) ? "douteux" : "demande";
  return /accept[^.;:]{0,60}\brèglement|\brèglement[^.;:]{0,60}accept/.test(t)
    ? "douteux"
    : "aucun";
}

type RegleFigee = Pick<
  SaisieChallenge,
  | "titre"
  | "debutLe"
  | "finLe"
  | "paiementJusquAu"
  | "produit"
  | "critere"
  | "seuil"
  | "primeHtCents"
  | "reglement"
  | "affiche"
> & { produitsEligibles?: unknown; reserveApresId?: string | null };

/**
 * La liste des produits telle qu'elle entre dans l'empreinte : `null` sans liste ou avec la liste par
 * défaut (les challenges déjà publiés ne changent pas) ; sinon la liste, sans tenir compte de l'ordre.
 */
function produitsDeLEmpreinte(liste: unknown): unknown {
  if (liste === undefined || liste === null) return null;
  if (!Array.isArray(liste)) return liste;
  return liste.length === 1 && liste[0] === "journee-ia" ? null : [...liste].sort();
}

/**
 * Empreinte SHA-256 (hexadécimal) de la règle COMPLÈTE, posée à la publication : forme canonique
 * (JSON à clés ordonnées) du titre, des dates, du produit, du critère, du seuil, de la prime, du
 * règlement et, si elle n'est pas celle par défaut, de la liste des produits qui comptent. Ce que l'encart affiche et ce que le calcul de la prime lira est couvert.
 */
export function empreinteChallenge(
  c: RegleFigee,
  /** Les niveaux, du plus bas au plus haut : dans l'empreinte SEULEMENT s'il y en a plus d'un. */
  paliers: ReadonlyArray<{ marche: number; seuil: number; montantHtCents: number }> = [],
): string {
  // `affiche` n'entre dans la forme canonique QUE s'il y a des cartes : l'empreinte d'un challenge
  // sans carte reste celle d'avant l'affiche (les challenges déjà publiés ne changent pas).
  const affiche = afficheCanonique(c.affiche);
  const produits = produitsDeLEmpreinte(c.produitsEligibles);
  const canonique = JSON.stringify({
    titre: c.titre,
    debutLe: c.debutLe,
    finLe: c.finLe,
    paiementJusquAu: c.paiementJusquAu ?? null,
    produit: c.produit,
    critere: c.critere,
    seuil: c.seuil,
    primeHtCents: c.primeHtCents,
    reglement: c.reglement,
    ...(affiche ? { affiche } : {}),
    ...(produits !== null ? { produitsEligibles: produits } : {}),
    // Absente de l'empreinte quand la case est vide : les empreintes existantes ne bougent pas.
    ...(c.reserveApresId ? { reserveApresId: c.reserveApresId } : {}),
    ...(paliers.length > 1
      ? { paliers: paliers.map((p) => [p.marche, p.seuil, p.montantHtCents]) }
      : {}),
  });
  return createHash("sha256").update(canonique, "utf8").digest("hex");
}

/** Vrai si l'empreinte enregistrée est celle de la règle telle qu'elle est lue maintenant. */
export function verifierEmpreinteChallenge(
  c: RegleFigee & { reglementSha256: string | null },
  paliers: Parameters<typeof empreinteChallenge>[1] = [],
): boolean {
  return c.reglementSha256 !== null && c.reglementSha256 === empreinteChallenge(c, paliers);
}

/** Deux périodes (bornes incluses) se recouvrent-elles ? */
export function periodesSeChevauchent(
  a: { debutLe: string; finLe: string },
  b: { debutLe: string; finLe: string },
): boolean {
  return a.debutLe <= b.finLe && b.debutLe <= a.finLe;
}

export type EtatListe = "brouillon" | "a_venir" | "en_cours" | "passe" | "archive";

/** Le classement de la liste de la console, au jour de Paris `aujourdhui`. */
export function etatDansLaListe(
  c: { statut: StatutChallenge; debutLe: string; finLe: string },
  aujourdhui: string,
): EtatListe {
  if (c.statut === "brouillon") return "brouillon";
  if (c.statut === "archive") return "archive";
  if (aujourdhui < c.debutLe) return "a_venir";
  if (aujourdhui > c.finLe) return "passe";
  return "en_cours";
}

/** L'encart de l'espace : publié ET jour de Paris dans la période (bornes incluses). */
export function encartVisible(
  c: { statut: StatutChallenge; debutLe: string; finLe: string },
  aujourdhui: string,
): boolean {
  return c.statut === "publie" && c.debutLe <= aujourdhui && aujourdhui <= c.finLe;
}

/**
 * La page du règlement : publié (ou archivé après publication), à partir du premier jour OU dès
 * que le challenge est annoncé (`annonceVisible`, fenêtre ouverte le 20 du mois précédent). Reste
 * lisible après la fin et après l'archivage : c'est le texte qui fonde la prime.
 */
export function reglementVisible(
  c: { statut: StatutChallenge; debutLe: string },
  aujourdhui: string,
): boolean {
  if (c.statut !== "publie" && c.statut !== "archive") return false;
  // SANS INTERRUPTION : ouvert le 20 du mois précédant le début, et jamais refermé ensuite (un début le
  // 15 janvier reste lisible le 5 janvier, alors que la fenêtre de l'encart « À venir » est close).
  return aujourdhui >= ouvertureReglement(c.debutLe);
}

/** « AAAA-MM-20 » du mois qui précède le mois du premier jour : le jour où l'annonce, et le règlement, s'ouvrent. */
export function ouvertureReglement(debutLe: string): string {
  const [a, m] = debutLe.split("-").map(Number) as [number, number];
  const precedent = m === 1 ? { annee: a - 1, mois: 12 } : { annee: a, mois: m - 1 };
  return `${precedent.annee}-${deuxChiffres(precedent.mois)}-20`;
}

const JOURS_DU_MOIS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/** Nombre de jours du mois `m` (1-12) de l'année `a`, février bissextile compris. */
function joursDansLeMois(a: number, m: number): number {
  if (m !== 2) return JOURS_DU_MOIS[m - 1]!;
  return (a % 4 === 0 && a % 100 !== 0) || a % 400 === 0 ? 29 : 28;
}

/** Le mois qui suit (année, mois 1-12) : l'année bascule après décembre. */
function moisDapres(a: number, m: number): { annee: number; mois: number } {
  return m === 12 ? { annee: a + 1, mois: 1 } : { annee: a, mois: m + 1 };
}

const deuxChiffres = (n: number): string => String(n).padStart(2, "0");

/**
 * La fenêtre d'annonce du challenge du MOIS SUIVANT, ouverte à partir du 20 : `debutMin` et
 * `debutMax` encadrent les premiers jours possibles de ce challenge (du 1er au dernier jour du
 * mois suivant). Avant le 20 : `null`, il n'y a rien à annoncer. Purement textuel et numérique
 * (aucun fuseau, aucune horloge) : le mois suivant se déduit du mois courant, l'année bascule en
 * décembre et février compte 28 ou 29 jours selon l'année.
 */
export function fenetreAnnonce(aujourdhui: string): { debutMin: string; debutMax: string } | null {
  const [a, m, d] = aujourdhui.split("-").map(Number) as [number, number, number];
  if (d < 20) return null;
  const suivant = moisDapres(a, m);
  const mois = deuxChiffres(suivant.mois);
  const dernier = deuxChiffres(joursDansLeMois(suivant.annee, suivant.mois));
  return {
    debutMin: `${suivant.annee}-${mois}-01`,
    debutMax: `${suivant.annee}-${mois}-${dernier}`,
  };
}

/**
 * L'annonce du challenge du mois suivant dans l'espace : publié, et son premier jour tombe dans la
 * fenêtre d'annonce (`fenetreAnnonce`). L'annonce s'AJOUTE à l'encart en cours : elle ne le
 * remplace jamais.
 */
export function annonceVisible(
  c: { statut: StatutChallenge; debutLe: string },
  aujourdhui: string,
): boolean {
  if (c.statut !== "publie") return false;
  const fenetre = fenetreAnnonce(aujourdhui);
  if (fenetre === null) return false;
  return fenetre.debutMin <= c.debutLe && c.debutLe <= fenetre.debutMax;
}

/** Jours de grâce après le jour d'annonce : au-delà, l'envoi en masse deviendrait une surprise (garde de fraîcheur). */
export const JOURS_DE_GRACE_ANNONCE = 3;

/** Jour civil + `n` jours (calcul en UTC pur : un jour civil n'a pas de fuseau). */
function plusJours(jour: string, n: number): string {
  const d = new Date(`${jour}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/**
 * Le premier jour où un challenge peut être annoncé, selon sa durée (bornes incluses) : un ou deux jours,
 * trois jours avant (J-3) ; une semaine au plus, sept jours avant (J-7) ; au-delà, ou sans `finLe`, le 20 du
 * mois précédent.
 */
export function ouvertureAnnonce(c: { debutLe: string; finLe?: string }): string {
  if (c.finLe) {
    const jours = (Date.parse(c.finLe) - Date.parse(c.debutLe)) / 86_400_000 + 1;
    if (jours <= 2) return plusJours(c.debutLe, -3);
    if (jours <= 7) return plusJours(c.debutLe, -7);
  }
  return ouvertureReglement(c.debutLe);
}

/** « À venir » quand les paliers sont allumés : publié, annoncé (`ouvertureAnnonce`), pas encore commencé. */
export function annonceAVenir(
  c: { statut: StatutChallenge; debutLe: string; finLe?: string },
  aujourdhui: string,
): boolean {
  return c.statut === "publie" && ouvertureAnnonce(c) <= aujourdhui && aujourdhui < c.debutLe;
}

/**
 * Le jour où l'e-mail d'annonce d'un challenge peut partir : le PLUS TARDIF de deux jours, le jour (de Paris)
 * de la décision d'annoncer (`annonceDecideeAt` : la publication, ou le geste explicite), et le jour
 * d'ouverture selon la durée (`ouvertureAnnonce`). Une seule règle pour « publié avant le 20 », « publié après le 20 » et
 * « publié en cours de mois ».
 *
 * Publié après le 20, l'annonce est donc due LE JOUR MÊME de la publication : rien ici ne la repousse au
 * lendemain (décision du dirigeant, 2026-12-05). Ouverture selon la durée (`ouvertureAnnonce`) ; l'encart
 * « À venir » ne la suit que niveaux allumés. Éteints, il ouvre le 20 (`fenetreAnnonce`), même pour un
 * temps fort : l'e-mail et l'encart n'apparaissent alors pas le même jour.
 */
export function jourAnnonce(c: {
  debutLe: string;
  finLe?: string;
  annonceDecideeAt: Date;
}): string {
  const ouverture = ouvertureAnnonce(c);
  const decision = jourParisDe(c.annonceDecideeAt);
  return decision > ouverture ? decision : ouverture;
}

/**
 * Garde de fraîcheur : l'annonce n'est due que du jour d'annonce à trois jours après, et jamais après la
 * fin du challenge. Passé ce délai, l'envoi en masse n'est plus automatique (il redevient un geste humain).
 */
export function annonceDansSaFenetre(
  c: { debutLe: string; finLe: string; annonceDecideeAt: Date },
  aujourdhui: string,
  /** Jours passés à attendre qu'un autre challenge ait fini de servir (une annonce par jour et par personne). */
  joursDAttente = 0,
): boolean {
  const jour = jourAnnonce(c);
  return (
    jour <= aujourdhui &&
    aujourdhui <= plusJours(jour, JOURS_DE_GRACE_ANNONCE + joursDAttente) &&
    aujourdhui <= c.finLe
  );
}

const MOIS = [
  "janvier",
  "février",
  "mars",
  "avril",
  "mai",
  "juin",
  "juillet",
  "août",
  "septembre",
  "octobre",
  "novembre",
  "décembre",
];
const NOMBRES = [
  "zéro",
  "un",
  "deux",
  "trois",
  "quatre",
  "cinq",
  "six",
  "sept",
  "huit",
  "neuf",
  "dix",
  "onze",
  "douze",
  "treize",
  "quatorze",
  "quinze",
  "seize",
  "dix-sept",
  "dix-huit",
  "dix-neuf",
  "vingt",
];

/** « 1er décembre 2026 » (sans l'année si `avecAnnee` est faux). */
export function jourEnLettres(j: string, avecAnnee: boolean): string {
  const [a, m, d] = j.split("-").map(Number) as [number, number, number];
  return `${d === 1 ? "1er" : String(d)} ${MOIS[m - 1]}${avecAnnee ? ` ${a}` : ""}`;
}

/** « entre le 1er et le 31 décembre 2026 » ou « entre le 15 novembre 2026 et le 15 janvier 2027 ». */
export function periodeEnLettres(debutLe: string, finLe: string): string {
  const [a1, m1] = debutLe.split("-");
  const [a2, m2] = finLe.split("-");
  if (a1 === a2 && m1 === m2) {
    const [, , d1] = debutLe.split("-").map(Number) as [number, number, number];
    return `entre le ${d1 === 1 ? "1er" : d1} et le ${jourEnLettres(finLe, true)}`;
  }
  return `entre le ${jourEnLettres(debutLe, true)} et le ${jourEnLettres(finLe, true)}`;
}

/** « en décembre » pour un mois ENTIER, sinon les deux jours : « entre le 6 et le 7 décembre 2031 ». */
export function facturationEnLettres(debutLe: string, finLe: string): string {
  const [a, m] = finLe.split("-").map(Number) as [number, number];
  const dernier = new Date(Date.UTC(a, m, 0)).getUTCDate();
  const moisEntier =
    debutLe === `${finLe.slice(0, 7)}-01` && finLe === `${finLe.slice(0, 7)}-${dernier}`;
  return moisEntier ? `en ${MOIS[m - 1]}` : periodeEnLettres(debutLe, finLe);
}

export function nombreEnLettres(n: number): string {
  return n >= 0 && n <= 20 ? NOMBRES[n]! : String(n);
}

/** « 2 000 € » à partir des centimes (espace insécable de `toLocaleString` normalisée en espace). */
export function montantEnLettres(cents: number): string {
  const v = (cents / 100).toLocaleString("fr-FR", {
    minimumFractionDigits: cents % 100 ? 2 : 0,
    maximumFractionDigits: 2,
  });
  return `${v.replace(/[  ]/g, " ")} €`;
}

/** Les phrases de l'encart de l'espace (§ 9.2 du plan, à relire par le dirigeant). */
export function phrasesDeLEncart(c: {
  produit: ProduitChallenge;
  seuil: number;
  primeHtCents: number;
  debutLe: string;
  finLe: string;
  paiementJusquAu?: string | null;
}): { principale: string; rassurance: string } {
  const produit =
    c.seuil === 1
      ? `au moins une ${LIBELLE_PRODUIT[c.produit]} a été facturée ${periodeEnLettres(c.debutLe, c.finLe)} et payée en entier`
      : `au moins ${nombreEnLettres(c.seuil)} ${LIBELLE_PRODUIT_PLURIEL[c.produit]} ont été facturées ${periodeEnLettres(c.debutLe, c.finLe)} et payées en entier`;
  const paiement = c.paiementJusquAu
    ? `, paiement reçu au plus tard le ${jourEnLettres(c.paiementJusquAu, true)}`
    : "";
  return {
    principale: `Une prime de ${montantEnLettres(c.primeHtCents)} HT est versée à tout apporteur pour qui ${produit}${paiement}, à des entreprises qui lui sont attribuées selon son contrat.`,
    rassurance:
      "Rien n'est attendu de vous : ne pas l'obtenir ne change rien à votre contrat ni à vos commissions.",
  };
}

// ── Lot I (#2464) : quelles Journées comptent, et quand on constate ─────────────────────────────

/** « AAAA-MM-JJ » du jour de Paris d'un instant (la date de facture compte au jour de Paris). */
export function jourParisDe(d: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

/** Le lendemain d'un jour civil « AAAA-MM-JJ ». */
export function lendemainDe(j: string): string {
  const d = new Date(`${j}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

/**
 * Une Journée compte pour le challenge si : sa date de facture (première facture, jour de Paris) tombe
 * dans la période ; la commande est payée EN ENTIER (et au plus tard le `paiementJusquAu`, s'il existe) ;
 * le net est > 0 (prix réduit : compte ; offerte ou remboursée : non).
 */
export function journeeCompte(e: {
  jourFacture: string;
  debutLe: string;
  finLe: string;
  payeeIntegralementLe: string | null;
  paiementJusquAu: string | null;
  netHtCents: number;
}): boolean {
  if (e.jourFacture < e.debutLe || e.jourFacture > e.finLe) return false;
  if (e.payeeIntegralementLe === null) return false;
  if (e.paiementJusquAu !== null && e.payeeIntegralementLe > e.paiementJusquAu) return false;
  return e.netHtCents > 0;
}

/**
 * Journées qui comptent quand une partie de la commande a été remboursée : Journées du devis × (net / brut),
 * arrondi à l'entier le plus proche, une moitié pile vers le bas. Calcul en entiers, sans virgule.
 * Net nul ou négatif (tout remboursé), ou brut nul : 0. Net au moins égal au brut : toutes.
 */
export function journeesAuProrata(journees: number, netCents: number, brutCents: number): number {
  if (journees < 1 || brutCents <= 0 || netCents <= 0) return 0;
  if (netCents >= brutCents) return journees;
  return Math.floor((2 * journees * netCents + brutCents - 1) / (2 * brutCents));
}

/** Le constat n'a lieu qu'APRÈS la fin : `finLe < aujourdhui <= (paiementJusquAu ?? finLe) + 1 jour`. */
export function fenetreDeConstat(
  c: { finLe: string; paiementJusquAu: string | null },
  aujourdhui: string,
): boolean {
  return aujourdhui > c.finLe && aujourdhui <= lendemainDe(c.paiementJusquAu ?? c.finLe);
}

/** Jours après la date limite de paiement pendant lesquels une prime peut encore être créée (Q2). */
export const DELAI_RATTRAPAGE_JOURS = 60;

/** Début du `litigeMotif` posé par le constat sur la commission d'une prime à reprendre. */
export const PREFIXE_MOTIF_PRIME_A_REPRENDRE = "[prime à reprendre]";
/** Gel d'une commission déjà sur autofacture dont le niveau a baissé : une personne décide. */
export const PREFIXE_MOTIF_NIVEAU_A_VERIFIER = "[niveau à vérifier]";
/** Les suspensions posées par le recompte, jamais par la contestation d'un client. */
export const PREFIXES_GEL_RECOMPTE = [
  PREFIXE_MOTIF_PRIME_A_REPRENDRE,
  PREFIXE_MOTIF_NIVEAU_A_VERIFIER,
] as const;
/** Portée par le `motif` d'une prime refusée qu'une personne a rétablie : la garder dans tout nouveau motif. */
export const MARQUE_PRIME_RETABLIE = "(rétablie)";
export const estPrimeRetablie = (motif: string | null | undefined): boolean =>
  (motif ?? "").includes(MARQUE_PRIME_RETABLIE);

/** Début du `motif` d'une prime remise à `validee` par le dirigeant. */
export const PREFIXE_MOTIF_REPRISE_ABANDONNEE = "[reprise abandonnée]";

/**
 * Le dernier jour où une prime peut encore être CRÉÉE : le lendemain de la date limite de paiement
 * (ou de la fin) + `DELAI_RATTRAPAGE_JOURS`. La règle de comptage ne bouge pas : seul le moment du
 * constat change, pour qu'un passage manqué ne fasse jamais perdre une prime due.
 */
export function dernierJourDeCreation(c: {
  finLe: string;
  paiementJusquAu: string | null;
}): string {
  return plusJours(lendemainDe(c.paiementJusquAu ?? c.finLe), DELAI_RATTRAPAGE_JOURS);
}

/** Création permise : `finLe < aujourdhui <= dernierJourDeCreation`. */
export function fenetreDeCreation(
  c: { finLe: string; paiementJusquAu: string | null },
  aujourdhui: string,
): boolean {
  return aujourdhui > c.finLe && aujourdhui <= dernierJourDeCreation(c);
}

/**
 * Challenge archivé : le dernier jour qui compte est le plus petit de la fin publiée et du jour de
 * l'archivage (jour de Paris). Un challenge publié compte jusqu'à sa fin.
 */
export function finEffective(c: {
  debutLe: string;
  finLe: string;
  statut: string;
  archiveJour: string | null;
}): string {
  if (c.statut === "archive" && c.archiveJour !== null && c.archiveJour < c.finLe)
    return c.archiveJour;
  return c.finLe;
}

/** Constatable : publié, ou archivé à partir de son premier jour (un archivé avant son début n'a rien fait naître). */
export function challengeConstatable(c: {
  debutLe: string;
  finLe: string;
  statut: string;
  archiveJour: string | null;
}): boolean {
  if (c.statut === "publie") return true;
  if (c.statut !== "archive") return false;
  return c.archiveJour !== null && c.archiveJour >= c.debutLe;
}

const MONTANT = String.raw`(\d{1,3}(?:[ .]\d{3})+|\d+)(?:,(\d{1,2}))? ?(?:€|euros?\b|eur\b)`;
const enCents = (e: string, c?: string) =>
  Number(e.replace(/[ .]/g, "")) * 100 + Number((c ?? "").padEnd(2, "0") || 0);
const aPlatPrix = (r: string) =>
  r
    .replace(/’/g, "'")
    .replace(/\s+/g, " ")
    .toLowerCase()
    .replace(/axion-ia\.com/g, "axion-ia");

export type ConditionDePrix =
  { etat: "aucune" } | { etat: "minimum"; cents: number } | { etat: "douteuse" };

/**
 * La condition de prix écrite dans le règlement, montant compris. Un challenge dont le règlement n'en
 * porte pas garde sa règle d'origine : on ne durcit pas une promesse publiée.
 */
export function lireConditionDePrix(reglement: string): ConditionDePrix {
  const t = aPlatPrix(reglement);
  const re = new RegExp(
    String.raw`prix net[^.€]{0,120}?(?:au moins|au minimum|supérieur ou égal à) ${MONTANT}`,
    "g",
  );
  const lus = new Set([...t.matchAll(re)].map((m) => enCents(m[1]!, m[2])));
  if (lus.size === 1) return { etat: "minimum", cents: [...lus][0]! };
  if (lus.size > 1 || /prix (minimum|minimal|plancher)/.test(t)) return { etat: "douteuse" };
  return { etat: "aucune" };
}

/** À la PUBLICATION seulement : le règlement parle-t-il d'un prix que le calcul ne sait pas lire ? */
export function prixCiteSansEtreLu(reglement: string, primesHtCents: readonly number[]): boolean {
  const c = lireConditionDePrix(reglement);
  if (c.etat === "douteuse") return true;
  const t = aPlatPrix(reglement);
  const connus = new Set([...primesHtCents, ...(c.etat === "minimum" ? [c.cents] : [])]);
  if ([...t.matchAll(new RegExp(MONTANT, "g"))].some((m) => !connus.has(enCents(m[1]!, m[2]))))
    return true;
  // Le calcul est en HT : un montant TTC serait lu de travers.
  if (/\bttc\b|\bt\.t\.c\b|toutes taxes comprises/.test(t)) return true;
  // La phrase du prix minimum est lue ; toute AUTRE condition de prix ne l'est pas.
  const phraseLue = new RegExp(
    // Ancrée au début de la phrase : sans cela, un long texte sans point bloque le serveur.
    String.raw`(?<![^.])[^.]*prix net[^.€]{0,120}?(?:au moins|au minimum|supérieur ou égal à) ${MONTANT}`,
    "g",
  );
  return /(prix|tarif|remise)[^.]{0,80}(au moins|au plus|minimum|minimal|plancher|inférieur|supérieur|dessous|moins de|plus de)/.test(
    t.replace(phraseLue, ""),
  );
}

/**
 * Le règlement annonce-t-il une prime d'un montant différent de celui saisi ? Sert au seul MESSAGE du
 * refus : ce qui est refusé reste décidé par `prixCiteSansEtreLu`.
 */
export function primeAbsenteDuReglement(
  reglement: string,
  primesHtCents: readonly number[],
): boolean {
  const re = new RegExp(String.raw`\bprimes? (?:de |d'un montant de |: ?)?${MONTANT}`, "g");
  return [...aPlatPrix(reglement).matchAll(re)].some(
    (m) => !primesHtCents.includes(enCents(m[1]!, m[2])),
  );
}

/**
 * Avec la condition de prix : le prix net restant de la commande, divisé par le nombre de Journées du
 * devis, atteint le minimum (pile compris) → toutes les Journées comptent ; sinon aucune.
 */
export function journeesAuPrixMinimum(
  journeesDevis: number,
  netCents: number,
  minimumCents: number,
): number {
  if (journeesDevis < 1 || netCents < minimumCents * journeesDevis) return 0;
  return journeesDevis;
}

const aPlat = (t: string | undefined): string =>
  (t ?? "").replace(/’/g, "'").replace(/\s+/g, " ").toLowerCase();

/** Le règlement DU challenge fait-il attendre le rapport ? Sinon, rien ne s'ajoute à sa règle. */
export function reglementAttendLeRapport(reglement: string | undefined): boolean {
  return attenteApresRapport(reglement) !== null;
}

/** Jours d'attente écrits au règlement (« attend 30 jours après la remise du rapport »), sinon `null`. Un délai de VERSEMENT n'est pas une attente. */
export function attenteApresRapport(reglement: string | undefined): number | null {
  const m = /\battend(?:re|ons)? (\d{1,3}) jours après la remise du (?:dernier )?rapport/.exec(
    aPlat(reglement),
  );
  return m ? Number(m[1]) : null;
}

/** À la PUBLICATION seulement : le règlement parle-t-il du rapport ou d'un auto-achat ou des ventes d'Axion que le contrôle ne sait pas lire ? */
export function clauseNonLue(reglement: string): "rapport" | "auto_achat" | "origine" | null {
  const t = aPlat(reglement);
  if (/(?<!par )rapport/.test(t) && attenteApresRapport(reglement) === null) return "rapport";
  const parleDAutoAchat =
    /propre (entreprise|société|compte)|auto-achat|vous commandez|(command|achet|pass)ées? (par|pour) (vous|votre)/;
  if (parleDAutoAchat.test(t) && !reglementExclutLAutoAchat(reglement)) return "auto_achat";
  // « Une Journée que nous avons trouvée ne compte pas » : autre phrase que celle que l'outil applique.
  const parleDesVentesAxion =
    /\b(?:axion|nous)\b[^.]{0,40}\btrouvée?s?\b|\btrouvée?s?\b[^.]{0,40}\b(?:axion|nous)\b/;
  return parleDesVentesAxion.test(t) && !reglementExclutVentesAxion(reglement) ? "origine" : null;
}

/** Le règlement DU challenge écarte-t-il une Journée commandée par l'apporteur lui-même ? */
export function reglementExclutLAutoAchat(reglement: string | undefined): boolean {
  return /commandée par vous ou (par )?votre (propre )?entreprise/.test(aPlat(reglement));
}

/** Le règlement DU challenge écarte-t-il une Journée trouvée par Axion ? Muet : il n'est jamais durci. */
export function reglementExclutVentesAxion(reglement: string | undefined): boolean {
  return /trouvées? par axion(-ia(\.com)?)? ne compten?t? pas/.test(aPlat(reglement));
}

/** Le règlement DU challenge dit-il qu'aucun décompte n'est communiqué ? Seule définition : aucun relevé alors. */
export function reglementExclutToutDecompte(reglement: string | undefined): boolean {
  return /aucun décompte/.test(aPlat(reglement?.normalize("NFC")));
}

/** Jour à partir duquel une Journée permet de valider : le plus tardif du paiement et du rapport + 30 jours. */
export function validableAPartirDe(payeeLe: string, rapportRemisLe: string, jours: number): string {
  const apresRapport = plusJours(rapportRemisLe, jours);
  return apresRapport > payeeLe ? apresRapport : payeeLe;
}

/** Au-delà de deux mois, le contrat (article 4.8.5) demande une date de versement par niveau. Même seuil que le règlement généré. */
const JOURS_PERIODE_LONGUE = 62;

export const periodeLongue = (debutLe: string, finLe: string): boolean =>
  (Date.parse(`${finLe}T00:00:00Z`) - Date.parse(`${debutLe}T00:00:00Z`)) / 86_400_000 >=
  JOURS_PERIODE_LONGUE;

/** Le règlement DU challenge promet-il une date de versement par niveau, comptée depuis SON paiement ? */
export function reglementDateChaqueNiveau(reglement: string | undefined): boolean {
  return /chaque niveau a sa propre date/.test(aPlat(reglement));
}

// ── Prime du mois comprise dans les niveaux d'un challenge de démarrage ───────────────────────

export type PrimeCompriseLue = {
  /** Les deux seuils dont le montant comprend la prime du mois, du plus bas au plus haut. */
  seuilsVises: [number, number];
  /** Le mois de l'autre challenge, tel qu'écrit : « mars 2031 ». */
  mois: string;
  /** « AAAA-MM-JJ » : dernier jour d'attente du paiement des ventes de ce mois. */
  jusquAu: string;
};
export type LecturePrimeComprise = PrimeCompriseLue | { etat: "aucune" } | { etat: "douteuse" };

/** Vrai si la lecture est complète (les deux phrases, sans doute). */
export const estPrimeCompriseLue = (l: LecturePrimeComprise): l is PrimeCompriseLue =>
  "seuilsVises" in l;

/** Les bornes d'un mois écrit « mars 2031 » ; `null` si le mois n'est pas reconnu. */
export function bornesDuMois(mois: string): { debutLe: string; finLe: string } | null {
  const [nom, annee] = mois.split(" ");
  const m = MOIS.indexOf(nom ?? "") + 1;
  if (m < 1 || !/^\d{4}$/.test(annee ?? "")) return null;
  const a = Number(annee);
  const base = `${annee}-${deuxChiffres(m)}`;
  return { debutLe: `${base}-01`, finLe: `${base}-${deuxChiffres(joursDansLeMois(a, m))}` };
}

function jourEcrit(texte: string): string | null {
  const [j, nom, annee] = texte.split(" ");
  const m = MOIS.indexOf(nom ?? "") + 1;
  if (m < 1) return null;
  const jour = `${annee}-${deuxChiffres(m)}-${deuxChiffres(Number.parseInt(j ?? "", 10))}`;
  return jourValide(jour) ? jour : null;
}

const PHRASE_NIVEAUX_COMPRIS =
  /les montants des niveaux à (\d+) et à (\d+) journées comprennent la prime du challenge de ([a-zéû]+ \d{4})/g;
const PHRASE_ATTENTE =
  /tant qu'une de vos journées facturées en ([a-zéû]+ \d{4}) attend son paiement, et jusqu'au (\d{1,2}(?:er)? [a-zéû]+ \d{4}) au plus tard/g;

/**
 * Les deux seuils visés, tels qu'écrits, même quand le reste ne se lit pas (mois, date, phrase de l'attente) :
 * ils disent ce qu'il ne faut pas verser. `null` : aucun, ou des seuils qui se contredisent.
 */
export function seuilsVisesEcrits(reglement: string): number[] | null {
  const lus = [...aPlat(reglement.normalize("NFC")).matchAll(PHRASE_NIVEAUX_COMPRIS)].map((m) =>
    [Number(m[1]), Number(m[2])].sort((x, y) => x - y),
  );
  const [premier] = lus;
  return premier && lus.every((s) => s.join() === premier.join()) ? premier : null;
}

/**
 * Les deux phrases qui disent que des niveaux comprennent la prime d'un challenge du mois. « aucune » : ni
 * l'une ni l'autre. « douteuse » : une seule, une répétée, deux mois différents ou une date illisible.
 * Que les seuils visés soient bien des niveaux se vérifie à part (`rangsVisesPar`).
 */
export function lirePrimeComprise(reglement: string): LecturePrimeComprise {
  const t = aPlat(reglement.normalize("NFC"));
  const a = [...t.matchAll(PHRASE_NIVEAUX_COMPRIS)];
  const b = [...t.matchAll(PHRASE_ATTENTE)];
  if (a.length === 0 && b.length === 0) return { etat: "aucune" };
  const douteuse = { etat: "douteuse" } as const;
  if (a.length !== 1 || b.length !== 1) return douteuse;
  const [, s1, s2, mois] = a[0]!;
  const [, moisAttente, date] = b[0]!;
  const seuils = [Number(s1), Number(s2)].sort((x, y) => x - y) as [number, number];
  const jusquAu = jourEcrit(date!);
  if (mois !== moisAttente || !bornesDuMois(mois!) || !jusquAu || seuils[0] === seuils[1])
    return douteuse;
  return { seuilsVises: seuils, mois: mois!, jusquAu };
}

/** Chaque apporteur qui atteint le seuil gagne : aucun palier, aucun classement. */
export function seuilAtteint(n: number, seuil: number): boolean {
  return n >= seuil;
}

/** Motif du refus posé PAR LE CONSTAT seul : le seul refus qu'un recompte peut rouvrir. */
export const MOTIF_REFUS_RECOMPTE = "recompte sous le seuil";

// ── Lot 5-C2 : les produits qui comptent, challenge par challenge ──────────────────────────────

/** Ce qu'une vente comptée peut être. Une « formation » ne compte que si le challenge la coche. */
export type ProduitQuiCompte = ProduitChallenge | "formation";

const PRODUITS_QUI_COMPTENT: readonly ProduitQuiCompte[] = [...PRODUITS_CHALLENGE, "formation"];

/**
 * La liste d'un challenge : sans liste, son seul `produit` ; sinon les produits connus de la liste.
 * `null` : la liste ne se lit pas (ou ne porte aucun produit connu), l'appelant ne décide rien.
 */
export function produitsQuiComptent(c: {
  produit: string;
  produitsEligibles?: unknown;
}): readonly ProduitQuiCompte[] | null {
  const liste = c.produitsEligibles ?? [c.produit];
  if (!Array.isArray(liste)) return null;
  const connus = PRODUITS_QUI_COMPTENT.filter((p) => liste.includes(p));
  return connus.length > 0 ? connus : null;
}

// ── Lot 5-B6 : les fenêtres propres à chaque apporteur ─────────────────────────────────────────

/** Une période de comptage : jours civils de Paris « AAAA-MM-JJ », bornes incluses. */
export interface Fenetre {
  debutLe: string;
  finLe: string;
  paiementJusquAu: string | null;
}

/**
 * Ce qu'un challenge dit des fenêtres individuelles. Deux formes, jamais mélangées :
 * - avec une durée (démarrage) : chacun part de sa contresignature (au plus tôt `departAuPlusTotLe`) ;
 *   `entrantsDepuis` et `entrantsJusquAu` bornent alors la DATE DE SIGNATURE ;
 * - sans durée, avec les deux bornes (entrants d'un mois) : qui signe entre `entrantsDepuis` et la fin
 *   du challenge garde ses Journées jusqu'à `entrantsJusquAu`. Personne d'autre ne change.
 */
export interface ReglesFenetre extends Fenetre {
  dureeIndividuelleJours?: number | null;
  departAuPlusTotLe?: string | null;
  entrantsDepuis?: string | null;
  entrantsJusquAu?: string | null;
  /**
   * Challenge réservé à ceux qui ont fini « Premiers pas » : le challenge de démarrage de référence, sinon
   * `null`. Les deux champs sont obligatoires : une lecture qui oublie la colonne ne compile pas.
   */
  reserveApresId: string | null;
  /** Les règles de la référence ; `null` : sans objet, ou non chargée (le challenge est alors fermé). */
  reserveApres: ReglesFenetre | null;
}

export function aDesFenetresIndividuelles(c: ReglesFenetre): boolean {
  return (
    !!c.reserveApresId || !!c.dureeIndividuelleJours || !!(c.entrantsDepuis && c.entrantsJusquAu)
  );
}

/**
 * Le dernier des jours de « Premiers pas » d'une personne : départ (le plus tard de sa contresignature et du
 * départ au plus tôt) + durée. `null` : pas de Premiers pas pour elle, ou référence incomplète.
 */
function finDesPremiersPas(ref: ReglesFenetre, signeLe: string): string | null {
  if (ref.reserveApresId || !ref.dureeIndividuelleJours || !ref.departAuPlusTotLe) return null;
  if (!ref.entrantsJusquAu || signeLe > ref.entrantsJusquAu) return null;
  if (ref.entrantsDepuis && signeLe < ref.entrantsDepuis) return null;
  const depart = signeLe > ref.departAuPlusTotLe ? signeLe : ref.departAuPlusTotLe;
  return plusJours(depart, ref.dureeIndividuelleJours);
}

const joursEntre = (de: string, a: string): number =>
  Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${de}T00:00:00Z`)) / 86_400_000);

/** La date limite de paiement suit la fin : même écart que sur le challenge, jamais raccourcie. */
function paiementPour(c: Fenetre, finLe: string): string | null {
  if (c.paiementJusquAu === null) return null;
  if (finLe > c.finLe) {
    // Une fin repoussée : la date publiée reste si elle couvre déjà la nouvelle fin.
    return finLe <= c.paiementJusquAu
      ? c.paiementJusquAu
      : plusJours(finLe, joursEntre(c.finLe, c.paiementJusquAu));
  }
  return finLe === c.finLe
    ? c.paiementJusquAu
    : plusJours(finLe, joursEntre(c.finLe, c.paiementJusquAu));
}

/**
 * La fenêtre d'UN apporteur, contresigné le `signeLe` (jour de Paris, ou `null`). `null` : ce challenge
 * ne lui est pas ouvert (démarrage sans contresignature, ou signature hors des bornes). Un challenge
 * sans fenêtre individuelle rend sa période publiée, pour tout le monde.
 */
export function fenetreIndividuelle(c: ReglesFenetre, signeLe: string | null): Fenetre | null {
  const publiee: Fenetre = {
    debutLe: c.debutLe,
    finLe: c.finLe,
    paiementJusquAu: c.paiementJusquAu,
  };
  if (c.reserveApresId) {
    // Dans le doute (pas de contresignature, référence absente ou incomplète) : fermé.
    const fin = signeLe && c.reserveApres ? finDesPremiersPas(c.reserveApres, signeLe) : null;
    if (fin === null) return null;
    const entree = lendemainDe(fin);
    const debutLe = entree > c.debutLe ? entree : c.debutLe;
    return debutLe > c.finLe ? null : { ...publiee, debutLe };
  }
  if (c.dureeIndividuelleJours) {
    if (signeLe === null) return null;
    if (c.entrantsDepuis && signeLe < c.entrantsDepuis) return null;
    if (c.entrantsJusquAu && signeLe > c.entrantsJusquAu) return null;
    const plusTot = c.departAuPlusTotLe ?? c.debutLe;
    const depart = signeLe > plusTot ? signeLe : plusTot;
    // Le jour du départ ne compte pas dans la durée : dernier jour compris = départ + durée.
    const bout = plusJours(depart, c.dureeIndividuelleJours);
    const finLe = bout < c.finLe ? bout : c.finLe;
    if (depart > finLe) return null;
    return { debutLe: depart, finLe, paiementJusquAu: paiementPour(c, finLe) };
  }
  if (!c.entrantsDepuis || !c.entrantsJusquAu) return publiee;
  if (signeLe === null || signeLe < c.entrantsDepuis || signeLe > c.finLe) return publiee;
  // Une amélioration seulement : le premier jour reste celui de tous, la fin ne recule jamais.
  const finLe = c.entrantsJusquAu > c.finLe ? c.entrantsJusquAu : c.finLe;
  return { debutLe: c.debutLe, finLe, paiementJusquAu: paiementPour(c, finLe) };
}

/** La fenêtre qui se termine le plus tard : elle dit quand plus personne ne peut entrer au compte. */
export function derniereFenetre(c: ReglesFenetre): Fenetre {
  if (c.dureeIndividuelleJours || !c.entrantsDepuis || !c.entrantsJusquAu)
    return { debutLe: c.debutLe, finLe: c.finLe, paiementJusquAu: c.paiementJusquAu };
  const finLe = c.entrantsJusquAu > c.finLe ? c.entrantsJusquAu : c.finLe;
  return { debutLe: c.debutLe, finLe, paiementJusquAu: paiementPour(c, finLe) };
}

/**
 * La fenêtre enregistrée sur la prime et celle calculée aujourd'hui : on garde les deux. Une fenêtre
 * acquise ne rétrécit jamais, une amélioration s'ajoute.
 */
export function reunirFenetres(a: Fenetre | null, b: Fenetre | null): Fenetre | null {
  if (!a || !b) return a ?? b;
  const tard = (x: string | null, y: string | null) =>
    x === null || y === null ? null : x > y ? x : y;
  return {
    debutLe: a.debutLe < b.debutLe ? a.debutLe : b.debutLe,
    finLe: a.finLe > b.finLe ? a.finLe : b.finLe,
    paiementJusquAu: tard(a.paiementJusquAu, b.paiementJusquAu),
  };
}

/** Les colonnes d'un challenge (dates comprises) lues comme des jours civils. */
export function reglesFenetreDe(c: {
  debutLe: Date;
  finLe: Date;
  paiementJusquAu: Date | null;
  dureeIndividuelleJours?: number | null;
  departAuPlusTotLe?: Date | null;
  entrantsDepuis?: Date | null;
  entrantsJusquAu?: Date | null;
  reserveApresId: string | null;
  reserveApres: ReglesFenetre | null;
}): ReglesFenetre {
  const j = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : null);
  return {
    debutLe: j(c.debutLe)!,
    finLe: j(c.finLe)!,
    paiementJusquAu: j(c.paiementJusquAu),
    dureeIndividuelleJours: c.dureeIndividuelleJours ?? null,
    departAuPlusTotLe: j(c.departAuPlusTotLe),
    entrantsDepuis: j(c.entrantsDepuis),
    entrantsJusquAu: j(c.entrantsJusquAu),
    reserveApresId: c.reserveApresId ?? null,
    reserveApres: c.reserveApres,
  };
}

/** La fenêtre enregistrée sur une prime, ou `null` si elle suit celle du challenge. */
export function fenetreDeLaPrime(p: {
  fenetreDebutLe?: Date | null;
  fenetreFinLe?: Date | null;
  fenetrePaiementJusquAu?: Date | null;
}): Fenetre | null {
  if (!p.fenetreDebutLe || !p.fenetreFinLe) return null;
  return {
    debutLe: p.fenetreDebutLe.toISOString().slice(0, 10),
    finLe: p.fenetreFinLe.toISOString().slice(0, 10),
    paiementJusquAu: p.fenetrePaiementJusquAu?.toISOString().slice(0, 10) ?? null,
  };
}

// ── Lot 5-D5 : une vente ne paie qu'UNE prime d'un même niveau (décembre OU janvier) ───────────

/** Les niveaux qui se disputent les mêmes ventes : les entrants d'un mois valent un challenge mensuel. */
export function familleDAttribution(niveau: string | null | undefined): string {
  const n = niveau ?? "mensuel";
  return n === "entrants_decembre" ? "mensuel" : n;
}

export interface Candidat {
  /** Journées qu'il tient déjà (validées) : elles ne se redistribuent pas. */
  acquis: number;
  /** Total qu'il doit garder avant toute autre chose (niveau déjà validé). */
  plancher?: number;
  /** Montant dû pour `n` Journées en tout. */
  gain: (n: number) => number;
}

export interface LotDeJournees {
  cle: string;
  journees: number;
  /** Positions, dans la liste des candidats, de ceux qui peuvent compter ces Journées. */
  pour: readonly number[];
}

/**
 * Toutes les répartitions des Journées libres entre les challenges sont essayées ; la plus favorable à
 * l'apporteur est retenue (somme des montants). À égalité, le premier candidat de la liste est servi.
 * Rend, pour chaque lot, le nombre de Journées données à chaque candidat.
 */
export function repartirJournees(
  candidats: readonly Candidat[],
  lots: readonly LotDeJournees[],
): Map<string, number[]> {
  type Etat = { totaux: number[]; choix: Array<{ cle: string; numero: number }> };
  let etats = new Map<string, Etat>([["", { totaux: candidats.map((c) => c.acquis), choix: [] }]]);
  // Une Journée à la fois : des Journées d'une même commande peuvent aller à deux challenges.
  for (const lot of lots) {
    for (let i = 0; i < lot.journees && lot.pour.length > 0; i += 1) {
      const suite = new Map<string, Etat>();
      for (const e of etats.values())
        for (const numero of [...lot.pour].sort((a, b) => a - b)) {
          const totaux = e.totaux.map((t, j) => (j === numero ? t + 1 : t));
          const cle = totaux.join(",");
          if (!suite.has(cle))
            suite.set(cle, { totaux, choix: [...e.choix, { cle: lot.cle, numero }] });
        }
      etats = suite;
    }
  }
  // Bien au-dessus de toute somme de primes : un plancher tenu passe avant le montant.
  const PLANCHER_TENU = 1e13;
  const valeur = (e: Etat) =>
    e.totaux.reduce((n, t, i) => {
      const { plancher, gain } = candidats[i]!;
      return n + gain(t) + (plancher && t >= plancher ? PLANCHER_TENU : 0);
    }, 0);
  const devant = (a: Etat, b: Etat) => {
    for (const [i, t] of a.totaux.entries()) if (t !== b.totaux[i]) return t > b.totaux[i]!;
    return false;
  };
  let meilleur: Etat | null = null;
  for (const e of etats.values()) {
    const ecart = meilleur === null ? 1 : valeur(e) - valeur(meilleur);
    if (ecart > 0 || (ecart === 0 && devant(e, meilleur!))) meilleur = e;
  }
  const out = new Map<string, number[]>();
  for (const { cle, numero } of meilleur?.choix ?? []) {
    const l = out.get(cle) ?? candidats.map(() => 0);
    l[numero]! += 1;
    out.set(cle, l);
  }
  return out;
}

/** Les Journées écrites sur une prime : facture → nombre. */
export function journeesDesPreuves(preuves: unknown): Map<string, number> {
  const out = new Map<string, number>();
  for (const p of Array.isArray(preuves) ? preuves : []) {
    const l = p as { factureId?: unknown; journees?: unknown };
    if (typeof l.factureId === "string" && typeof l.journees === "number")
      out.set(l.factureId, (out.get(l.factureId) ?? 0) + l.journees);
  }
  return out;
}
