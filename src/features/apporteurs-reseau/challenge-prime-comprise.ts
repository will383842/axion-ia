/**
 * Challenges d'apporteurs — la prime d'un challenge du mois COMPRISE dans les niveaux d'un challenge de
 * démarrage. Atteint par le WORKER (aucun `server-only`). Lecture seule, sauf l'alerte interne.
 *
 * Le règlement le dit par deux phrases (`lirePrimeComprise`). Sans elles, RIEN ne change. Avec elles, on ne
 * verse sur les niveaux visés que ce qui manque après la prime du mois (`niveauxDeLaPersonne`), et rien
 * tant qu'une vente de ce mois attend son paiement ou sa commission. Dans le doute, on verse plus tard,
 * jamais trop.
 *
 * Aucun montant, seuil, mois ni date ici : tout est lu en base ou au règlement publié. Le recompte est reçu
 * en paramètre (`recompter`), pour que le constat puisse appeler ce module et partager ses ventes lues.
 */
import { ajouterJours } from "@/lib/jours-ouvres";
import { prisma } from "@/lib/prisma";
import { FACTURE_HORS_ESSAI } from "@/server/qualiopi/essai/perimetre";

import { alerteInterne } from "./alerte-interne";
import {
  primeFermeeParUnePersonne,
  type JourneeLue,
  type recompterPrime,
} from "./challenge-constat";
import {
  lirePaliers,
  niveauDe,
  niveauxDeLaPersonne,
  palierAtteint,
  paliersCouverts,
  rangsVisesPar,
  type Palier,
} from "./challenge-paliers";
import {
  bornesDuMois,
  challengeConstatable,
  estPrimeCompriseLue,
  estPrimeRetablie,
  fenetreDeLaPrime,
  jourParisDe,
  journeesDesPreuves,
  lirePrimeComprise,
  MOTIF_REFUS_RECOMPTE,
  PREFIXE_MOTIF_REPRISE_ABANDONNEE,
  seuilsVisesEcrits,
  type StatutChallenge,
} from "./challenge-regles";
import { compteDansLaCommande, netDeLaCommande } from "./commandes";
import { lireSiretsDevis, siretNet } from "./etablissement-presentation";
import { horsGesteCommercial } from "./geste-commercial";
import { lirePaiementsIntegrauxParFacture } from "./paiement-integral";
import {
  ACTIVITE_PRIME_CHALLENGE,
  commissionsDeLaPrime,
  MOTIF_COMPLEMENT_RETIRE,
  MOTIF_EFFACEMENT_RGPD,
  PREFIXE_PALIER_CHALLENGE,
  STATUTS_COMMISSION_ETEINTE,
} from "./prime-challenge";
import { preuvesSousContrat, recompteDeLaPrimeValidee } from "./prime-contrat-commande";
import { analyserLignesJourneeIa } from "./regles";
import { PREFIXE_PALIER_REPRISE } from "./resiliation";
import { signalerErreurReseau } from "./signaler";

export type PrimeComprise =
  | { etat: "sans_objet" } // pas de phrase : niveaux publiés, inchangés
  | { etat: "illisible" } // douteuse, autre challenge introuvable, lecture en panne
  | {
      etat: "lue";
      rangsVises: number[];
      mois: string;
      primeHtCents: number;
      attente: boolean;
      ventesEnAttente: number;
      finAttenteLe: string | null;
      jusquAu: string;
    };

/**
 * `lirePrimeCompriseDe` ne sert que pour un challenge de démarrage, et seulement pour une personne qui peut
 * toucher un niveau visé : assez de Journées pour le premier seuil, ou déjà un versement à un rang visé.
 * `rangsVerses` : les rangs de sa prime et de ses versements. Une phrase douteuse : toujours à lire.
 */
export function primeComprisePertinente(
  challenge: { niveau?: string | null; reglement: string },
  publies: ReadonlyArray<Pick<Palier, "marche" | "seuil">>,
  nbJournees: number,
  rangsVerses: readonly number[],
): boolean {
  if (niveauDe(challenge) !== "demarrage") return false;
  const lue = lirePrimeComprise(challenge.reglement);
  if (!estPrimeCompriseLue(lue)) return lue.etat === "douteuse";
  const vises = rangsVisesPar(lue.seuilsVises, publies);
  if (!vises) return true;
  return nbJournees >= lue.seuilsVises[0] || rangsVerses.some((r) => vises.includes(r));
}

/**
 * Alerte critique, une par jour et par challenge : la prime du mois ne se lit pas. `retenus` : les seuils
 * qui ne sont pas versés ; `null` : ils ne se lisent pas non plus, tout nouveau niveau est retenu.
 */
export async function alerterPrimeCompriseIllisible(
  challengeId: string,
  maintenant: Date,
  retenus: readonly number[] | null = null,
): Promise<void> {
  const effet = retenus
    ? `Les niveaux à ${retenus.join(" et à ")} Journées ne sont pas versés ; les autres niveaux le restent.`
    : "Les niveaux concernés ne se lisent pas non plus : aucun niveau de plus que ceux déjà validés n'est versé.";
  await alerteInterne({
    jobId: `challenge-prime-comprise-illisible-${challengeId}-${jourParisDe(maintenant)}`,
    code: "challenge_prime_comprise_illisible",
    titre: "Challenge de démarrage : la prime du mois ne se lit pas",
    message: `Le règlement dit que des niveaux comprennent la prime d'un challenge du mois, mais elle ne se lit pas (phrases, autre challenge ou lecture). ${effet} À corriger sur le challenge.`,
    cibleType: "challenge",
    cibleId: challengeId,
    niveau: "critique",
    maintenant,
  });
}

type Presentations = () => Promise<ReadonlyArray<{ apporteurId: string; siren: string }>>;

/** Chargé à l'appel : le passage quotidien importe le constat, qui importera ce module. */
const presentationsProtegees: Presentations = async () =>
  (await import("./passage-quotidien")).lirePresentationsProtegees();

/** Jours laissés après la date limite pour qu'un passage crée la commission d'une vente payée à temps. */
const JOURS_POUR_LA_COMMISSION = 2;

interface CommandeDuMois {
  /** Vrai : aucune commission, donc pas encore comptée dans J. Jusqu'à quand : `attendEncore`. */
  sansCommission: boolean;
  /** Jour de Paris du paiement de toute la commande ; `null` tant qu'elle ne l'est pas. */
  payeeLe: string | null;
}

const STATUTS_SANS_EFFET = ["brouillon", "annulee"] as const;

const jourDecale = (jour: string, n: number): Date => {
  const d = new Date(`${jour}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d;
};

/**
 * Les commandes de Journées IA de CETTE personne facturées entre ces deux jours (bornes comprises). Lues sur
 * les FACTURES : une commission ne naît qu'au paiement complet, une facture impayée y est invisible.
 */
async function lireCommandesDuMois(
  apporteurId: string,
  debut: string,
  fin: string,
  presentations: Presentations,
): Promise<CommandeDuMois[]> {
  const filtreFacture = {
    ...FACTURE_HORS_ESSAI,
    avoirDeId: null,
    statut: { notIn: [...STATUTS_SANS_EFFET] },
    // Rien sur les abonnements (factures de plan récurrent).
    planRecurrentId: null,
  };
  const duMois = await prisma.factureFormation.findMany({
    where: {
      ...filtreFacture,
      // Bornes larges en temps universel : le jour de Paris est revérifié plus bas.
      emiseAt: { gte: jourDecale(debut, -1), lt: jourDecale(fin, 2) },
      devis: { is: { journeeIa: true } },
    },
    select: { devisId: true },
  });
  const devisIds = [...new Set(duMois.flatMap((f) => (f.devisId ? [f.devisId] : [])))];
  if (devisIds.length === 0) return [];
  const champs = {
    id: true,
    devisId: true,
    numero: true,
    statut: true,
    avoirDeId: true,
    montantHtCents: true,
    emiseAt: true,
  } as const;
  const [devis, membres, siretsDevis] = await Promise.all([
    prisma.devis.findMany({
      where: { id: { in: devisIds } },
      select: {
        id: true,
        lignes: true,
        montantTotalHtCents: true,
        client: { select: { siren: true, siret: true } },
      },
    }),
    prisma.factureFormation.findMany({
      where: { ...filtreFacture, devisId: { in: devisIds } },
      select: champs,
    }),
    lireSiretsDevis(devisIds),
  ]);
  const avoirs = await prisma.factureFormation.findMany({
    where: {
      avoirDeId: { in: membres.map((m) => m.id) },
      statut: { notIn: [...STATUTS_SANS_EFFET] },
      ...(await horsGesteCommercial()),
    },
    select: champs,
  });
  const commissions = await prisma.commissionApporteur.findMany({
    where: {
      factureId: { in: membres.map((m) => m.id) },
      parrainage: false,
      activite: { not: ACTIVITE_PRIME_CHALLENGE },
      // Une commission éteinte ne tient plus la commande : elle peut encore attendre un paiement.
      statut: { notIn: [...STATUTS_COMMISSION_ETEINTE] as never },
    },
    select: { factureId: true, apporteurId: true },
  });
  const sirens = new Set(
    (await presentations()).filter((p) => p.apporteurId === apporteurId).map((p) => p.siren),
  );
  const dansLeMois = (d: Date | null): boolean => {
    if (!d) return false;
    const j = jourParisDe(d);
    return j >= debut && j <= fin;
  };

  const retenues: Array<{ factureId: string; sansCommission: boolean; entiere: boolean }> = [];
  for (const d of devis) {
    if (analyserLignesJourneeIa(d.lignes).journees < 1) continue;
    const factures = membres
      .filter((m) => m.devisId === d.id)
      .sort(
        (a, b) =>
          (a.emiseAt?.getTime() ?? 0) - (b.emiseAt?.getTime() ?? 0) || a.id.localeCompare(b.id),
      );
    const comptees = factures.filter((m) => compteDansLaCommande(m as never, avoirs as never));
    // La première facture émise, ou la première qui compte : dans le doute, la commande est du mois.
    const emises = [factures, comptees].map((l) => l.find((m) => m.emiseAt)?.emiseAt ?? null);
    if (!emises.some(dansLeMois)) continue;
    const { netCents } = netDeLaCommande(comptees as never, [...factures, ...avoirs] as never);
    if (netCents <= 0) continue;
    const ids = new Set(factures.map((m) => m.id));
    const tenue = commissions.filter((c) => ids.has(c.factureId));
    const siren =
      d.client?.siren ||
      (siretNet(siretsDevis.get(d.id)) ?? siretNet(d.client?.siret))?.slice(0, 9);
    const aElle =
      tenue.length > 0
        ? tenue.some((c) => c.apporteurId === apporteurId)
        : !!siren && sirens.has(siren);
    if (!aElle) continue;
    const entiere =
      comptees.every((m) => m.statut === "payee") &&
      comptees.reduce((n, m) => n + m.montantHtCents, 0) >= d.montantTotalHtCents;
    retenues.push({
      factureId: comptees[0]!.id,
      sansCommission: tenue.length === 0,
      entiere,
    });
  }
  // Lecture stricte : un encaissement rejeté retire la date, une panne lève.
  const payees = await lirePaiementsIntegrauxParFacture(
    retenues.filter((r) => r.entiere).map((r) => r.factureId),
  );
  return retenues.map((r) => {
    const le = r.entiere ? (payees.get(r.factureId) ?? null) : null;
    return { sansCommission: r.sansCommission, payeeLe: le ? jourParisDe(le) : null };
  });
}

/**
 * Une vente sans commission est attendue jusqu'à la date limite comprise ; payée en entier à temps, deux
 * jours de plus, le temps qu'un passage crée sa commission. Ensuite, plus d'attente.
 */
function attendEncore(c: CommandeDuMois, aujourdhui: string, jusquAu: string): boolean {
  if (!c.sansCommission) return false;
  if (aujourdhui <= jusquAu) return true;
  const payeeATemps = c.payeeLe !== null && c.payeeLe <= jusquAu;
  return payeeATemps && aujourdhui <= ajouterJours(jusquAu, JOURS_POUR_LA_COMMISSION);
}

/** Le dernier jour utile d'attente : le plus tardif des paiements du mois, borné à la date limite. */
const finDeLAttente = (commandes: readonly CommandeDuMois[], jusquAu: string): string | null =>
  commandes
    .map((c) => (c.payeeLe !== null && c.payeeLe <= jusquAu ? c.payeeLe : jusquAu))
    .sort()
    .at(-1) ?? null;

/** Les commandes de Journées IA de la personne, facturées dans le mois, sans commission (payées ou non). */
export async function ventesDuMoisEnAttente(
  apporteurId: string,
  debut: string,
  fin: string,
  presentations: Presentations = presentationsProtegees,
): Promise<number> {
  return (await lireCommandesDuMois(apporteurId, debut, fin, presentations)).filter(
    (c) => c.sansCommission,
  ).length;
}

/**
 * L'autre challenge : le seul challenge du mois publié (ou archivé après son premier jour) dont la période
 * couvre tout le mois, et payé au plus tard le jour écrit. Zéro, plusieurs ou une autre date : `null`.
 */
async function challengeDuMois(mois: { debutLe: string; finLe: string }, jusquAu: string) {
  const jour = (d: Date) => d.toISOString().slice(0, 10);
  const lus = await prisma.challengeApporteur.findMany({
    where: { statut: { in: ["publie", "archive"] } },
  });
  const couvrent = lus.filter(
    (c) =>
      niveauDe(c) === "mensuel" &&
      // Un challenge réservé n'est jamais « la prime du mois » d'un démarrage.
      !c.reserveApresId &&
      challengeConstatable({
        debutLe: jour(c.debutLe),
        finLe: jour(c.finLe),
        statut: c.statut as StatutChallenge,
        archiveJour: c.archiveAt ? jourParisDe(c.archiveAt) : null,
      }) &&
      jour(c.debutLe) <= mois.debutLe &&
      jour(c.finLe) >= mois.finLe,
  );
  const [seul] = couvrent;
  return couvrent.length === 1 && seul!.paiementJusquAu && jour(seul!.paiementJusquAu) === jusquAu
    ? seul!
    : null;
}

type ChallengeDuMois = NonNullable<Awaited<ReturnType<typeof challengeDuMois>>>;

/** Ce qui reste viré à la personne sur ce challenge : commissions versées, moins leurs lignes de reprise. */
async function resteVire(apporteurId: string, challengeId: string): Promise<number> {
  const versees = await prisma.commissionApporteur.findMany({
    where: {
      apporteurId,
      activite: ACTIVITE_PRIME_CHALLENGE,
      palier: `${PREFIXE_PALIER_CHALLENGE}${challengeId}`,
      statut: "versee",
    },
    select: { id: true, montantCents: true },
  });
  if (versees.length === 0) return 0;
  const reprises = await prisma.commissionApporteur.findMany({
    where: {
      palier: { in: versees.map((v) => `${PREFIXE_PALIER_REPRISE}${v.id}`) },
      statut: { not: "annulee" },
    },
    select: { palier: true, montantCents: true },
  });
  return versees.reduce((total, v) => {
    const repris = reprises
      .filter((r) => r.palier === `${PREFIXE_PALIER_REPRISE}${v.id}`)
      .reduce((n, r) => n + Math.abs(r.montantCents ?? 0), 0);
    return total + Math.max(0, (v.montantCents ?? 0) - repris);
  }, 0);
}

type PrimeDuMois = NonNullable<Awaited<ReturnType<typeof prisma.challengePrime.findFirst>>>;

/**
 * Le constat peut-il encore proposer ce niveau en complément ? Les mêmes refus que lui (`ajusterComplement`) :
 * prime créée à la main, première commission éteinte, niveau refusé ou repris par une personne, effacement.
 */
async function complementPossible(
  prime: PrimeDuMois,
  premiereVivante: boolean,
  marche: number,
): Promise<boolean> {
  if (prime.creeePar || !premiereVivante) return false;
  const versements = await prisma.challengePrimeVersement.findMany({
    where: { primeId: prime.id },
  });
  const existant = versements.find((v) => v.palierRang === marche);
  if (existant?.statut === "a_valider") return true;
  const retireParLeConstat =
    existant?.motif === MOTIF_COMPLEMENT_RETIRE &&
    (existant.statut === "reprise" ||
      (existant.statut === "refusee" && existant.decideePar === null));
  if (existant && !retireParLeConstat) return false;
  if (
    (prime.motif ?? "").includes(MOTIF_EFFACEMENT_RGPD) ||
    versements.some((v) => v.motif === MOTIF_EFFACEMENT_RGPD)
  )
    return false;
  const fiche = await prisma.apporteurReseau.findUnique({
    where: { id: prime.apporteurId },
    select: { effaceLe: true },
  });
  return !fiche?.effaceLe;
}

/**
 * Ce que la personne touchera sur une prime du mois DÉJÀ validée (une commission existe) : `atteint` est le
 * niveau que ses ventes valent aujourd'hui. Gardée par une personne, ou « à reprendre » sans décision : toutes
 * ses commissions non éteintes. Niveau baissé : ce niveau, même si la ligne est suspendue sur autofacture.
 * Niveau monté : lui seulement si un complément peut encore le payer.
 */
async function resteraDu(
  prime: PrimeDuMois,
  atteint: Palier | null,
  vire: number,
): Promise<number> {
  const vivantes = (await commissionsDeLaPrime(prisma, prime)).filter(
    (l) => !STATUTS_COMMISSION_ETEINTE.includes(l.commission.statut),
  );
  const engage =
    vire +
    vivantes
      .filter((l) => l.commission.statut !== "versee")
      .reduce((n, l) => n + (l.commission.montantCents ?? 0), 0);
  if (!atteint) return engage;
  const gardee = (prime.motif ?? "").startsWith(PREFIXE_MOTIF_REPRISE_ABANDONNEE);
  if (atteint.montantHtCents <= engage) {
    // Corrigée à la main : la somme décidée tient tant que le niveau payé reste atteint.
    const tenue = prime.montantCorrigeHtCents !== null && atteint.marche >= (prime.palierRang ?? 1);
    return gardee || tenue ? engage : Math.max(vire, atteint.montantHtCents);
  }
  if (prime.montantCorrigeHtCents !== null) return engage;
  const premiereVivante = vivantes.some((l) => l.commission.id === prime.commissionId);
  return (await complementPossible(prime, premiereVivante, atteint.marche))
    ? atteint.montantHtCents
    : engage;
}

/**
 * J : ce que la personne a reçu ou recevra vraiment pour ce mois, ni plus ni moins ; `null` si ses niveaux ne
 * se lisent pas.
 */
async function primeDuMois(
  autre: ChallengeDuMois,
  apporteurId: string,
  recompter: typeof recompterPrime,
  ventes: (() => Promise<JourneeLue[]>) | undefined,
): Promise<number | null> {
  const prime = await prisma.challengePrime.findFirst({
    where: { challengeId: autre.id, apporteurId, presenteId: null },
  });
  const vire = await resteVire(apporteurId, autre.id);
  if (prime && primeFermeeParUnePersonne(prime)) return vire;
  // Une commission existe : ce qui est engagé compte, plus seulement ce que les ventes valent.
  const engagee =
    !!prime?.commissionId && (prime.statut === "validee" || prime.statut === "a_reprendre");
  const refuseeParLeConstat = prime?.statut === "refusee" && prime.motif === MOTIF_REFUS_RECOMPTE;
  if (prime && prime.montantCorrigeHtCents !== null && !engagee && !refuseeParLeConstat)
    return Math.max(prime.montantCorrigeHtCents, vire);
  const paliers = (await lirePaliers([autre])).get(autre.id);
  if (!paliers) return null;
  const seuil = paliers[0]!.seuil;
  const regle = {
    ...autre,
    seuil,
    fenetreEnregistree: prime ? fenetreDeLaPrime(prime) : null,
  };
  const fiche = await prisma.apporteurReseau.findUnique({
    where: { id: apporteurId },
    select: { signeParSocieteAt: true, resilieAt: true },
  });
  if (!fiche) throw new Error("prime du mois : apporteur introuvable");
  // Une prime créée à la main compte aussi sur ses pièces : le plus haut des deux comptes. Validée, elle ne
  // suit plus que ses pièces.
  const pieces = prime?.creeePar ? [...journeesDesPreuves(prime.preuves).keys()] : null;
  const comptes = engagee && pieces ? [] : [regle];
  if (pieces) {
    const numeros = (
      await prisma.factureFormation.findMany({
        where: { id: { in: pieces } },
        select: { numero: true },
      })
    ).map((f) => f.numero);
    comptes.push({ ...regle, pieces: numeros } as typeof regle);
  }
  let atteint: Palier | null = null;
  for (const c of comptes) {
    const brut = await recompter(c, apporteurId, estPrimeRetablie(prime?.motif), ventes);
    const r = await recompteDeLaPrimeValidee(brut, apporteurId, autre.reglement, seuil);
    // Comme à la validation et au complément : seulement un niveau franchi pendant le contrat.
    const vu = await preuvesSousContrat(r, fiche, autre.reglement, seuil);
    const couvert = paliersCouverts(paliers, vu.preuves, vu.contrat).at(-1)?.palier ?? null;
    if (couvert && couvert.montantHtCents > (atteint?.montantHtCents ?? 0)) atteint = couvert;
  }
  if (prime && engagee) return resteraDu(prime, atteint, vire);
  // Corrigée puis refusée par le constat : le montant corrigé ne revient qu'avec le compte.
  const attendu = atteint ? (prime?.montantCorrigeHtCents ?? atteint.montantHtCents) : 0;
  return Math.max(vire, attendu);
}

/**
 * La prime du mois comprise dans les niveaux de CE challenge de démarrage, pour CETTE personne, aujourd'hui
 * (jour de Paris). N'écrit rien et ne lève pas : une lecture en panne rend « illisible ».
 */
export async function lirePrimeCompriseDe(o: {
  /** La ligne publiée du challenge de démarrage. */
  challenge: Parameters<typeof lirePaliers>[0][number] & { reglement: string };
  apporteurId: string;
  aujourdhui: string;
  recompter: typeof recompterPrime;
  /** Ventes déjà lues, transmises au recompte. */
  ventes?: () => Promise<JourneeLue[]>;
}): Promise<PrimeComprise> {
  const lue = lirePrimeComprise(o.challenge.reglement);
  if (!estPrimeCompriseLue(lue))
    return { etat: lue.etat === "aucune" ? "sans_objet" : "illisible" };
  try {
    const paliers = (await lirePaliers([o.challenge])).get(o.challenge.id);
    const rangsVises = paliers ? rangsVisesPar(lue.seuilsVises, paliers) : null;
    const mois = bornesDuMois(lue.mois);
    if (!rangsVises || !mois) return { etat: "illisible" };
    const autre = await challengeDuMois(mois, lue.jusquAu);
    if (!autre) return { etat: "illisible" };
    const primeHtCents = await primeDuMois(autre, o.apporteurId, o.recompter, o.ventes);
    if (primeHtCents === null) return { etat: "illisible" };
    const commandes = await lireCommandesDuMois(
      o.apporteurId,
      mois.debutLe,
      mois.finLe,
      presentationsProtegees,
    );
    return {
      etat: "lue",
      rangsVises,
      mois: lue.mois,
      primeHtCents,
      attente: commandes.some((c) => attendEncore(c, o.aujourdhui, lue.jusquAu)),
      ventesEnAttente: commandes.filter((c) => c.sansCommission).length,
      finAttenteLe: finDeLAttente(commandes, lue.jusquAu),
      jusquAu: lue.jusquAu,
    };
  } catch (err) {
    signalerErreurReseau("prime comprise : lecture en panne", err);
    return { etat: "illisible" };
  }
}

/**
 * `finAttenteLe` seul, sans calculer la prime du mois : la date promise d'un niveau visé. `null` : aucune
 * vente ce mois-là. Une lecture en panne LÈVE : jamais une date promise en silence.
 */
export async function finAttenteDeLaPersonne(
  reglement: string,
  apporteurId: string,
): Promise<string | null> {
  const lue = lirePrimeComprise(reglement);
  const mois = estPrimeCompriseLue(lue) ? bornesDuMois(lue.mois) : null;
  if (!estPrimeCompriseLue(lue) || !mois) return null;
  const commandes = await lireCommandesDuMois(
    apporteurId,
    mois.debutLe,
    mois.finLe,
    presentationsProtegees,
  );
  return finDeLAttente(commandes, lue.jusquAu);
}

/**
 * À « Améliorer pour tous » : les deux phrases se lisent ET désignent un seul challenge du mois, payé au plus
 * tard le jour écrit. Sans aucune phrase : rien à vérifier.
 */
export async function phrasesPrimeCompriseValides(
  reglement: string,
  paliers: readonly Palier[],
): Promise<boolean> {
  const lue = lirePrimeComprise(reglement);
  if (!estPrimeCompriseLue(lue)) return lue.etat === "aucune";
  const mois = bornesDuMois(lue.mois);
  return (
    !!mois &&
    !!rangsVisesPar(lue.seuilsVises, paliers) &&
    (await challengeDuMois(mois, lue.jusquAu)) !== null
  );
}

/** Les niveaux d'une personne aujourd'hui, et ce qui reste interdit. */
export interface NiveauxLus {
  comprise: PrimeComprise;
  /** Ce qui peut se créer aujourd'hui. */
  pourVerser: readonly Palier[];
  /** Ce à quoi un versement déjà fait se compare. */
  pourGarder: readonly Palier[];
  /** Cette marche ne se verse pas aujourd'hui : attente, ou lecture illisible et rang visé (ou inconnu). */
  interdit: (marche: number | null | undefined) => boolean;
  /** Le niveau publié atteint par ce compte est-il interdit ? */
  interditPour: (nbJournees: number) => boolean;
}

function niveaux(
  publies: readonly Palier[],
  comprise: PrimeComprise,
  surs: readonly Palier[] | null,
): NiveauxLus {
  const interdit = (marche: number | null | undefined): boolean => {
    if (marche === null || marche === undefined) return false;
    if (comprise.etat === "lue") return comprise.attente && comprise.rangsVises.includes(marche);
    return comprise.etat === "illisible" && !surs?.some((p) => p.marche === marche);
  };
  return {
    comprise,
    ...niveauxDeLaPersonne(publies, comprise, surs),
    interdit,
    interditPour: (n) => interdit(palierAtteint(publies, n)?.marche),
  };
}

/**
 * Les niveaux d'UNE personne sur CE challenge, aujourd'hui (jour de Paris). Sans les deux phrases au
 * règlement, ou si elle ne peut toucher aucun niveau visé : les niveaux publiés, sans autre lecture.
 * Illisible : l'alerte critique est levée ici.
 */
export async function lireNiveauxDeLaPersonne(o: {
  challenge: Parameters<typeof lirePaliers>[0][number] & { reglement: string };
  publies: readonly Palier[];
  apporteurId: string;
  /** Sa prime sur ce challenge, s'il en a une : ses rangs disent ce qu'elle a déjà touché. */
  prime: { id: string; palierRang?: number | null } | null;
  nbJournees: number;
  maintenant: Date;
  recompter: typeof recompterPrime;
  ventes?: () => Promise<JourneeLue[]>;
}): Promise<NiveauxLus> {
  const publie = niveaux(o.publies, { etat: "sans_objet" }, null);
  const lue = lirePrimeComprise(o.challenge.reglement);
  if (niveauDe(o.challenge) !== "demarrage" || (!estPrimeCompriseLue(lue) && lue.etat === "aucune"))
    return publie;
  const versements = o.prime
    ? await prisma.challengePrimeVersement.findMany({
        where: { primeId: o.prime.id },
        select: { palierRang: true },
      })
    : [];
  const rangs = [o.prime?.palierRang, ...versements.map((v) => v.palierRang)].filter(
    (r): r is number => typeof r === "number",
  );
  if (!primeComprisePertinente(o.challenge, o.publies, o.nbJournees, rangs)) return publie;
  const comprise = await lirePrimeCompriseDe({
    challenge: o.challenge,
    apporteurId: o.apporteurId,
    aujourdhui: jourParisDe(o.maintenant),
    recompter: o.recompter,
    ...(o.ventes ? { ventes: o.ventes } : {}),
  });
  if (comprise.etat !== "illisible") return niveaux(o.publies, comprise, null);
  // Jamais un rang visé, quelle que soit la version qui l'a publié. Rangs visés inconnus : rien de plus.
  const ecrits = seuilsVisesEcrits(o.challenge.reglement);
  const vises = ecrits ? rangsVisesPar(ecrits, o.publies) : null;
  await alerterPrimeCompriseIllisible(o.challenge.id, o.maintenant, vises ? ecrits : null);
  return niveaux(
    o.publies,
    comprise,
    vises ? o.publies.filter((p) => !vises.includes(p.marche)) : null,
  );
}

/** La prime du mois ou l'attente ont-elles changé entre deux lectures ? */
export function primeCompriseChangee(avant: PrimeComprise, apres: PrimeComprise): boolean {
  if (avant.etat !== "lue" || apres.etat !== "lue") return avant.etat !== apres.etat;
  return avant.primeHtCents !== apres.primeHtCents || avant.attente !== apres.attente;
}
