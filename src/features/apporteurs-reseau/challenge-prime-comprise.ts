/**
 * Challenges d'apporteurs — la prime d'un challenge du mois COMPRISE dans les niveaux d'un challenge de
 * démarrage. Atteint par le WORKER (aucun `server-only`). Lecture seule, sauf l'alerte interne.
 *
 * Le règlement le dit par deux phrases (`lirePrimeComprise`). Sans elles, RIEN ne change. Avec elles, on ne
 * verse sur les niveaux visés que ce qui manque après la prime du mois (`niveauxDeLaPersonne`), et rien
 * tant qu'une vente de ce mois attend son paiement. Dans le doute, on verse plus tard, jamais trop.
 *
 * Aucun montant, seuil, mois ni date ici : tout est lu en base ou au règlement publié. Le recompte est reçu
 * en paramètre (`recompter`), pour que le constat puisse appeler ce module et partager ses ventes lues.
 */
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
  palierAtteint,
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
  type StatutChallenge,
} from "./challenge-regles";
import { compteDansLaCommande, netDeLaCommande } from "./commandes";
import { lireSiretsDevis, siretNet } from "./etablissement-presentation";
import { horsGesteCommercial } from "./geste-commercial";
import { lirePaiementsIntegrauxParFacture } from "./paiement-integral";
import {
  ACTIVITE_PRIME_CHALLENGE,
  PREFIXE_PALIER_CHALLENGE,
  STATUTS_COMMISSION_ETEINTE,
} from "./prime-challenge";
import { recompteDeLaPrimeValidee } from "./prime-contrat-commande";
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

/** Alerte critique, une par jour et par challenge : la prime du mois ne se lit pas. */
export async function alerterPrimeCompriseIllisible(
  challengeId: string,
  maintenant: Date,
): Promise<void> {
  await alerteInterne({
    jobId: `challenge-prime-comprise-illisible-${challengeId}-${jourParisDe(maintenant)}`,
    code: "challenge_prime_comprise_illisible",
    titre: "Challenge de démarrage : la prime du mois ne se lit pas",
    message:
      "Le règlement dit que des niveaux comprennent la prime d'un challenge du mois, mais elle ne se lit pas (phrases, autre challenge ou lecture). Seuls les niveaux de la première version sont versés. À corriger sur le challenge.",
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

interface CommandeDuMois {
  /** Vrai : aucune commission, une facture attend un paiement ou le devis n'est pas entièrement facturé. */
  enAttente: boolean;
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

  const retenues: Array<{ factureId: string; enAttente: boolean; entiere: boolean }> = [];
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
      enAttente: tenue.length === 0 && !entiere,
      entiere,
    });
  }
  // Lecture stricte : un encaissement rejeté retire la date, une panne lève.
  const payees = await lirePaiementsIntegrauxParFacture(
    retenues.filter((r) => r.entiere).map((r) => r.factureId),
  );
  return retenues.map((r) => {
    const le = r.entiere ? (payees.get(r.factureId) ?? null) : null;
    return { enAttente: r.enAttente, payeeLe: le ? jourParisDe(le) : null };
  });
}

/** Le nombre de commandes de Journées IA de la personne, facturées dans le mois, qui attendent leur paiement. */
export async function ventesDuMoisEnAttente(
  apporteurId: string,
  debut: string,
  fin: string,
  presentations: Presentations = presentationsProtegees,
): Promise<number> {
  return (await lireCommandesDuMois(apporteurId, debut, fin, presentations)).filter(
    (c) => c.enAttente,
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

/** J : ce que vaut la prime du mois pour cette personne ; `null` si ses niveaux ne se lisent pas. */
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
  if (prime && prime.montantCorrigeHtCents !== null)
    return Math.max(prime.montantCorrigeHtCents, vire);
  const paliers = (await lirePaliers([autre])).get(autre.id);
  if (!paliers) return null;
  const seuil = paliers[0]!.seuil;
  const regle = {
    ...autre,
    seuil,
    fenetreEnregistree: prime ? fenetreDeLaPrime(prime) : null,
  };
  // Une prime créée à la main compte aussi sur ses pièces : le plus haut des deux comptes.
  const pieces = prime?.creeePar ? [...journeesDesPreuves(prime.preuves).keys()] : null;
  const comptes = [regle];
  if (pieces) {
    const numeros = (
      await prisma.factureFormation.findMany({
        where: { id: { in: pieces } },
        select: { numero: true },
      })
    ).map((f) => f.numero);
    comptes.push({ ...regle, pieces: numeros } as typeof regle);
  }
  let niveau = 0;
  for (const c of comptes) {
    const brut = await recompter(c, apporteurId, estPrimeRetablie(prime?.motif), ventes);
    const r = await recompteDeLaPrimeValidee(brut, apporteurId, autre.reglement, seuil);
    niveau = Math.max(niveau, palierAtteint(paliers, r.nbJournees)?.montantHtCents ?? 0);
  }
  return Math.max(vire, niveau);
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
    const ventesEnAttente = commandes.filter((c) => c.enAttente).length;
    const fins = commandes.map((c) =>
      c.payeeLe !== null && c.payeeLe <= lue.jusquAu ? c.payeeLe : lue.jusquAu,
    );
    return {
      etat: "lue",
      rangsVises,
      mois: lue.mois,
      primeHtCents,
      attente: o.aujourdhui <= lue.jusquAu && ventesEnAttente > 0,
      ventesEnAttente,
      finAttenteLe: fins.sort().at(-1) ?? null,
      jusquAu: lue.jusquAu,
    };
  } catch (err) {
    signalerErreurReseau("prime comprise : lecture en panne", err);
    return { etat: "illisible" };
  }
}
