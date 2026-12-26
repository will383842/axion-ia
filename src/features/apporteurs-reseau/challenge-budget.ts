/**
 * Challenges d'apporteurs — le budget des primes, lu sur TOUT le réseau : aucun nom, aucune ligne
 * par apporteur. Trois chiffres (primes sur encaissé, total dû ou versé sur encaissé, ventes
 * complémentaires), la marge par Journée et les enveloppes annuelles.
 *
 * Le budget ne bloque JAMAIS une prime : il avertit. Aucun seuil ni montant n'est écrit ici, ils
 * sont lus dans les réglages (`challenge-reglages`).
 *
 * Tourne aussi dans le WORKER (étape `enveloppes`) : aucun `server-only`.
 */
import { Prisma } from "../../../prisma/generated/client";

import { prisma } from "@/lib/prisma";

import { alerteInterne } from "./alerte-interne";
import { lireReglagesChallenges } from "./challenge-reglages";
import { jourParisDe, montantEnLettres } from "./challenge-regles";
import { PREFIXE_PALIER_COMPLEMENT } from "./commandes";
import { dejaEnvoye } from "./commissions";
import { idsDossiersEssai } from "./dossiers-essai-lecture";
import { challengesPaliersActifs } from "./interrupteur-challenges-paliers";
import { lirePaiementsIntegrauxParFacture } from "./paiement-integral";
import { ACTIVITE_PRIME_CHALLENGE } from "./prime-challenge";
import { analyserLignesJourneeIa } from "./regles";
import { PREFIXE_PALIER_REPRISE } from "./resiliation";

/** Les huit blocs d'enveloppe (CHECK en base). */
export const BLOCS_ENVELOPPE = [
  "mensuel",
  "temps_fort",
  "demarrage",
  "annuel",
  "cooptation",
  "entrants_decembre",
  "nature",
  "reserve",
] as const;
export type BlocEnveloppe = (typeof BLOCS_ENVELOPPE)[number];

export const LIBELLES_BLOCS: Record<BlocEnveloppe, string> = {
  mensuel: "Challenges du mois",
  temps_fort: "Temps forts",
  demarrage: "Démarrage",
  annuel: "Année",
  cooptation: "Présentation d'un contact",
  entrants_decembre: "Entrants de décembre",
  nature: "Lots en nature",
  reserve: "Réserve",
};

export const estBlocEnveloppe = (v: string): v is BlocEnveloppe =>
  (BLOCS_ENVELOPPE as readonly string[]).includes(v);

const annee = (d: Date): number => Number(jourParisDe(d).slice(0, 4));

// ── Les trois chiffres ────────────────────────────────────────────────────

export interface LigneArgent {
  factureId: string;
  activite: string;
  palier: string | null;
  statut: string;
  parrainage: boolean;
  factureHtCents: number;
  montantCents: number | null;
  verseeAt: Date | null;
  creeAt: Date;
}

/** Ce qu'une facture encaissée contient, d'après son devis. */
export interface NatureVente {
  /** Journées IA de la vente ; 0 = vente complémentaire. */
  journees: number;
}

export interface Chiffres {
  encaisseHtCents: number;
  primesCents: number;
  /** Commissions et primes dues ou versées, reprises déduites. */
  apporteursCents: number;
  complementairesHtCents: number;
  nbJournees: number;
  /** `null` : aucune Journée, ou coût de production non réglé. */
  margeParJourneeCents: number | null;
}

/** Une ligne qui ne compte plus : annulée, retenue, ou reprise avant d'avoir été versée. */
function sansEffet(l: LigneArgent): boolean {
  return (
    l.statut === "annulee" || l.statut === "retenue" || (l.statut === "reprise" && !l.verseeAt)
  );
}

const estAjustement = (l: LigneArgent): boolean =>
  (l.palier ?? "").startsWith(PREFIXE_PALIER_COMPLEMENT) ||
  (l.palier ?? "").startsWith(PREFIXE_PALIER_REPRISE);

const estVente = (l: LigneArgent): boolean =>
  l.activite !== ACTIVITE_PRIME_CHALLENGE && !estAjustement(l) && l.factureHtCents > 0;

/**
 * Pur. Une vente compte l'année de son paiement intégral ; les commissions qu'elle porte la suivent.
 * Les primes, compléments et reprises (sans facture cliente) comptent l'année de leur création.
 */
export function calculerChiffres(e: {
  annee: number;
  lignes: readonly LigneArgent[];
  payees: ReadonlyMap<string, Date | null>;
  natures: ReadonlyMap<string, NatureVente>;
  coutJourneeCents: number | null;
}): Chiffres {
  const vives = e.lignes.filter((l) => !sansEffet(l));
  const encaissees = new Map<string, number>();
  for (const l of vives) {
    if (!estVente(l) || l.parrainage) continue;
    const payee = e.payees.get(l.factureId);
    if (payee && annee(payee) === e.annee) encaissees.set(l.factureId, l.factureHtCents);
  }
  let encaisse = 0;
  let complementaires = 0;
  let htJournees = 0;
  let nbJournees = 0;
  for (const [factureId, ht] of encaissees) {
    encaisse += ht;
    const journees = e.natures.get(factureId)?.journees ?? 0;
    if (journees > 0) {
      htJournees += ht;
      nbJournees += journees;
    } else complementaires += ht;
  }
  let primes = 0;
  let apporteurs = 0;
  let surJournees = 0;
  for (const l of vives) {
    const montant = l.montantCents ?? 0;
    if (estVente(l)) {
      if (!encaissees.has(l.factureId)) continue;
      apporteurs += montant;
      if ((e.natures.get(l.factureId)?.journees ?? 0) > 0) surJournees += montant;
    } else {
      if (annee(l.creeAt) !== e.annee) continue;
      apporteurs += montant;
      if (l.activite === ACTIVITE_PRIME_CHALLENGE) primes += montant;
    }
  }
  const marge =
    nbJournees > 0 && e.coutJourneeCents !== null
      ? Math.round((htJournees - surJournees - primes) / nbJournees) - e.coutJourneeCents
      : null;
  return {
    encaisseHtCents: encaisse,
    primesCents: primes,
    apporteursCents: apporteurs,
    complementairesHtCents: complementaires,
    nbJournees,
    margeParJourneeCents: marge,
  };
}

/** Part en pour cent, au dixième ; `null` sans encaissement. */
export function part(montantCents: number, encaisseCents: number): number | null {
  return encaisseCents > 0 ? Math.round((montantCents * 1000) / encaisseCents) / 10 : null;
}

/** Au-dessus du seuil réglé. Sans seuil réglé ou sans encaissement : jamais en alerte. */
export function auDessus(partPct: number | null, seuilPct: number | null): boolean {
  return partPct !== null && seuilPct !== null && partPct > seuilPct;
}

/** Lecture stricte : une source en échec lève, jamais un chiffre faux. */
async function lireArgent(): Promise<{
  lignes: LigneArgent[];
  payees: Map<string, Date | null>;
  natures: Map<string, NatureVente>;
}> {
  const lues = await prisma.commissionApporteur.findMany({
    select: {
      apporteurId: true,
      factureId: true,
      activite: true,
      palier: true,
      statut: true,
      parrainage: true,
      factureHtCents: true,
      montantCents: true,
      verseeAt: true,
      creeAt: true,
    },
  });
  const essais = await idsDossiersEssai([...new Set(lues.map((l) => l.apporteurId))]);
  const lignes: LigneArgent[] = lues.filter((l) => !essais.has(l.apporteurId));
  const ids = [...new Set(lignes.filter(estVente).map((l) => l.factureId))];
  const payees = await lirePaiementsIntegrauxParFacture(ids);
  const factures = ids.length
    ? await prisma.factureFormation.findMany({
        where: { id: { in: ids } },
        select: { id: true, devisId: true },
      })
    : [];
  const devisIds = [...new Set(factures.map((f) => f.devisId).filter((d): d is string => !!d))];
  const devis = devisIds.length
    ? await prisma.devis.findMany({
        where: { id: { in: devisIds }, journeeIa: true },
        select: { id: true, lignes: true },
      })
    : [];
  const journees = new Map(devis.map((d) => [d.id, analyserLignesJourneeIa(d.lignes).journees]));
  const natures = new Map(
    factures.map((f) => [f.id, { journees: (f.devisId && journees.get(f.devisId)) || 0 }]),
  );
  return { lignes, payees, natures };
}

// ── Les enveloppes ────────────────────────────────────────────────────────

export interface PrimeBudget {
  id: string;
  /** Niveau du challenge ; nul = mensuel. */
  niveau: string | null;
  montantCents: number;
}

export interface LotBudget {
  primeId: string;
  valeurHtCents: number;
}

/**
 * Pur. Une prime consomme l'enveloppe de son niveau ; la part prise en lot en nature passe dans le
 * bloc « nature » (jamais comptée deux fois). La réserve n'est consommée par rien.
 */
export function consommationParBloc(
  primes: readonly PrimeBudget[],
  lots: readonly LotBudget[],
): Record<BlocEnveloppe, number> {
  const out = Object.fromEntries(BLOCS_ENVELOPPE.map((b) => [b, 0])) as Record<
    BlocEnveloppe,
    number
  >;
  const enLots = new Map<string, number>();
  for (const l of lots)
    enLots.set(l.primeId, (enLots.get(l.primeId) ?? 0) + Math.max(0, l.valeurHtCents));
  for (const p of primes) {
    const bloc = p.niveau && estBlocEnveloppe(p.niveau) ? p.niveau : "mensuel";
    const nature = Math.min(enLots.get(p.id) ?? 0, p.montantCents);
    out.nature += nature;
    out[bloc] += p.montantCents - nature;
  }
  return out;
}

const PRIMES_ENGAGEES = ["a_valider", "validee", "a_reprendre"];

/** Primes engagées (promises comprises) de l'année du jour où le seuil a été atteint. */
export async function lireConsommation(an: number): Promise<Record<BlocEnveloppe, number>> {
  const primes = await prisma.challengePrime.findMany({
    where: {
      statut: { in: PRIMES_ENGAGEES },
      atteintLe: { gte: new Date(`${an}-01-01`), lte: new Date(`${an}-12-31`) },
    },
    select: {
      id: true,
      challengeId: true,
      montantHtCents: true,
      montantCorrigeHtCents: true,
    },
  });
  if (primes.length === 0) return consommationParBloc([], []);
  const challenges = await prisma.challengeApporteur.findMany({
    where: { id: { in: [...new Set(primes.map((p) => p.challengeId))] } },
    select: { id: true, niveau: true, primeHtCents: true },
  });
  const parId = new Map(challenges.map((c) => [c.id, c]));
  const lots = await prisma.challengeRemiseLot.findMany({
    where: { primeId: { in: primes.map((p) => p.id) }, statut: { not: "refuse" } },
    select: { primeId: true, valeurHtCents: true },
  });
  return consommationParBloc(
    primes.map((p) => {
      const c = parId.get(p.challengeId);
      return {
        id: p.id,
        niveau: c?.niveau ?? null,
        montantCents: p.montantCorrigeHtCents ?? p.montantHtCents ?? c?.primeHtCents ?? 0,
      };
    }),
    lots,
  );
}

/** Le palier d'alerte atteint : le seuil réglé, puis l'enveloppe entière. `null` = rien. */
export function palierAlerte(e: {
  consommeCents: number;
  montantCents: number;
  seuilPct: number | null;
}): number | null {
  if (e.consommeCents <= 0) return null;
  if (e.consommeCents >= e.montantCents) return 100;
  if (e.seuilPct !== null && e.consommeCents * 100 >= e.montantCents * e.seuilPct)
    return e.seuilPct;
  return null;
}

export const MOTIF_ENVELOPPE_MAX = 300;

/**
 * Pose le montant d'une enveloppe et garde l'avant et l'après. Une enveloppe qui monte remet
 * l'alerte à zéro.
 */
export async function ecrireEnveloppe(e: {
  annee: number;
  bloc: BlocEnveloppe;
  montantHtCents: number;
  auteur: string;
  motif: string;
}): Promise<{ change: boolean }> {
  const motif = e.motif.trim();
  if (!motif || motif.length > MOTIF_ENVELOPPE_MAX) throw new Error("enveloppe : motif");
  return prisma.$transaction(
    async (tx) => {
      const cle = { annee_bloc: { annee: e.annee, bloc: e.bloc } };
      const avant = await tx.challengeEnveloppe.findUnique({
        where: cle,
        select: { montantHtCents: true },
      });
      if (avant && avant.montantHtCents === e.montantHtCents) return { change: false };
      const donnees = {
        montantHtCents: e.montantHtCents,
        modifiePar: e.auteur,
        modifieLe: new Date(),
        motif,
      };
      const monte = !!avant && e.montantHtCents > avant.montantHtCents;
      const ligne = await tx.challengeEnveloppe.upsert({
        where: cle,
        create: { annee: e.annee, bloc: e.bloc, ...donnees },
        update: { ...donnees, ...(monte ? { alertePct: null, alerteLe: null } : {}) },
        select: { id: true },
      });
      await tx.challengeHistorique.create({
        data: {
          objetType: "enveloppe",
          objetId: ligne.id,
          avant: avant ? { montantHtCents: avant.montantHtCents } : Prisma.JsonNull,
          apres: { annee: e.annee, bloc: e.bloc, montantHtCents: e.montantHtCents },
          auteur: e.auteur,
          motif,
        },
      });
      return { change: true };
    },
    { isolationLevel: "Serializable" },
  );
}

/**
 * L'étape `enveloppes` du passage quotidien : une alerte interne par palier franchi, une seule
 * fois. N'écrit que la trace de l'alerte ; aucune prime n'est touchée.
 */
export async function etapeEnveloppes(maintenant: Date): Promise<void> {
  if (!challengesPaliersActifs()) return;
  const an = annee(maintenant);
  // L'année précédente aussi : les primes de décembre se constatent en janvier.
  const enveloppes = await prisma.challengeEnveloppe.findMany({
    where: { annee: { in: [an - 1, an] } },
    select: { id: true, annee: true, bloc: true, montantHtCents: true, alertePct: true },
  });
  if (enveloppes.length === 0) return;
  const reglages = await lireReglagesChallenges();
  const seuil = reglages.alerte_enveloppe_pourcent.valeur;
  const seuilPct = typeof seuil === "number" ? seuil : null;
  const consommations = new Map<number, Record<BlocEnveloppe, number>>();
  for (const env of enveloppes) {
    if (!estBlocEnveloppe(env.bloc)) continue;
    let conso = consommations.get(env.annee);
    if (!conso) {
      conso = await lireConsommation(env.annee);
      consommations.set(env.annee, conso);
    }
    const consomme = conso[env.bloc];
    const palier = palierAlerte({
      consommeCents: consomme,
      montantCents: env.montantHtCents,
      seuilPct,
    });
    if (palier === null || palier <= (env.alertePct ?? 0)) continue;
    const jobId = `apporteur-enveloppe-${env.id}-${env.montantHtCents}-${palier}`;
    const partie = await alerteInterne({
      jobId,
      code: "apporteur_enveloppe_primes",
      titre: `Challenges : enveloppe « ${LIBELLES_BLOCS[env.bloc]} » ${env.annee} à ${palier} %`,
      message: `Primes engagées : ${montantEnLettres(consomme)} HT sur ${montantEnLettres(env.montantHtCents)} HT. Aucune prime n'est bloquée ni réduite.`,
      cibleType: "challenge_enveloppe",
      cibleId: env.id,
      chemin: "apporteurs/challenges/budget",
      maintenant,
    });
    // Envoi en échec : rien n'est noté, le passage suivant réessaie.
    if (!partie && !(await dejaEnvoye(jobId))) continue;
    await prisma.challengeEnveloppe.updateMany({
      where: { id: env.id, alertePct: env.alertePct },
      data: { alertePct: palier, alerteLe: maintenant },
    });
  }
}

// ── La page ───────────────────────────────────────────────────────────────

export interface LigneEnveloppe {
  bloc: BlocEnveloppe;
  montantCents: number | null;
  consommeCents: number;
  palier: number | null;
}

export interface BudgetChallenges {
  annee: number;
  chiffres: Chiffres;
  primesSurEncaissePct: number | null;
  verseSurEncaissePct: number | null;
  complementairesSurEncaissePct: number | null;
  seuilPrimesPct: number | null;
  seuilVersePct: number | null;
  coutJourneeCents: number | null;
  enveloppes: LigneEnveloppe[];
}

export async function lireBudgetChallenges(an: number): Promise<BudgetChallenges> {
  const [reglages, argent, consommation, posees] = await Promise.all([
    lireReglagesChallenges(),
    lireArgent(),
    lireConsommation(an),
    prisma.challengeEnveloppe.findMany({
      where: { annee: an },
      select: { bloc: true, montantHtCents: true },
    }),
  ]);
  const nombre = (v: number | string | null): number | null => (typeof v === "number" ? v : null);
  const coutJourneeCents = nombre(reglages.cout_production_journee_cents.valeur);
  const chiffres = calculerChiffres({ annee: an, ...argent, coutJourneeCents });
  const seuilEnveloppe = nombre(reglages.alerte_enveloppe_pourcent.valeur);
  const montants = new Map(posees.map((p) => [p.bloc, p.montantHtCents]));
  return {
    annee: an,
    chiffres,
    primesSurEncaissePct: part(chiffres.primesCents, chiffres.encaisseHtCents),
    verseSurEncaissePct: part(chiffres.apporteursCents, chiffres.encaisseHtCents),
    complementairesSurEncaissePct: part(chiffres.complementairesHtCents, chiffres.encaisseHtCents),
    seuilPrimesPct: nombre(reglages.seuil_primes_sur_ca_pourcent.valeur),
    seuilVersePct: nombre(reglages.seuil_verse_sur_ca_pourcent.valeur),
    coutJourneeCents,
    enveloppes: BLOCS_ENVELOPPE.map((bloc) => {
      const montantCents = montants.get(bloc) ?? null;
      const consommeCents = consommation[bloc];
      return {
        bloc,
        montantCents,
        consommeCents,
        palier:
          montantCents === null
            ? null
            : palierAlerte({ consommeCents, montantCents, seuilPct: seuilEnveloppe }),
      };
    }),
  };
}
