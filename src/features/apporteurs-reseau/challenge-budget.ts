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
import { netDesJournees } from "./challenge-constat";
import { lirePaliers } from "./challenge-paliers";
import { lireReglagesChallenges } from "./challenge-reglages";
import {
  estPrimeCompriseLue,
  journeesAuProrata,
  jourParisDe,
  lirePrimeComprise,
  montantEnLettres,
} from "./challenge-regles";
import { netDeLaCommande, PREFIXE_PALIER_COMPLEMENT } from "./commandes";
import { PALIER_COMMISSION_TEST } from "./commission-test";
import { ACTIVITE_NEUTRALISATION, dejaEnvoye } from "./commissions";
import { idsDossiersEssai } from "./dossiers-essai-lecture";
import { challengesPaliersActifs } from "./interrupteur-challenges-paliers";
import { lirePaiementsIntegrauxParFacture } from "./paiement-integral";
import {
  ACTIVITE_PRIME_CHALLENGE,
  dejaEngageCents,
  STATUTS_COMMISSION_ETEINTE,
} from "./prime-challenge";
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

/** Les phrases de la prime comprise sont-elles au règlement (même douteuses) ? */
const porteUnePrimeComprise = (reglement: string): boolean => {
  const lue = lirePrimeComprise(reglement);
  return estPrimeCompriseLue(lue) || lue.etat !== "aucune";
};

// ── Les trois chiffres ────────────────────────────────────────────────────

export interface LigneArgent {
  id: string;
  factureId: string;
  activite: string;
  palier: string | null;
  statut: string;
  parrainage: boolean;
  montantCents: number | null;
  creeAt: Date;
}

/** La commande derrière une facture commissionnée : ce que le client a payé et que nous gardons. */
export interface Vente {
  /** Une commande = un devis, sinon la facture seule : comptée une fois, facture refaite comprise. */
  commande: string;
  /** Paiement intégral ; `null` : date inconnue. */
  payeLe: Date | null;
  /** HT des factures payées, avoirs déduits. */
  netHtCents: number;
  /** Part des Journées IA dans ce net ; 0 = vente complémentaire. */
  netJourneesHtCents: number;
  /** Part des Journées dans le prix du devis (0 à 1) : partage la commission, même si tout est remboursé. */
  partJournees: number;
  journees: number;
  /** Une ligne du devis n'a pas de prix : la part des Journées n'est pas connue. */
  prixManquant?: true;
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
  /** Commissions sans montant arrêté : elles manquent au total dû et à la marge. */
  nbAQualifier: number;
}

/**
 * Une ligne qui ne coûte rien : annulée ; retenue ET l'avoir qui la neutralise (les deux ensemble, sinon
 * la somme serait déduite deux fois) ; commission de test. Une reprise, elle, compte dès sa création.
 */
const sansEffet = (l: LigneArgent): boolean =>
  l.statut === "annulee" ||
  l.statut === "retenue" ||
  l.activite === ACTIVITE_NEUTRALISATION ||
  l.palier === PALIER_COMMISSION_TEST;

/** L'identifiant de la ligne que cette reprise ou ce complément corrige ; `null` = ligne d'origine. */
function idOrigine(l: LigneArgent): string | null {
  for (const p of [PREFIXE_PALIER_REPRISE, PREFIXE_PALIER_COMPLEMENT])
    if (l.palier?.startsWith(p)) return l.palier.slice(p.length);
  return null;
}

/** La ligne d'origine d'une reprise ou d'un complément (elle-même sinon). */
export function ligneRacine(parId: ReadonlyMap<string, LigneArgent>, l: LigneArgent): LigneArgent {
  let r = l;
  // Reprise d'un complément d'une ligne : deux pas au plus ; la borne évite toute boucle.
  for (let i = 0; i < 4; i += 1) {
    const o = parId.get(idOrigine(r) ?? "");
    if (!o) break;
    r = o;
  }
  return r;
}

/**
 * Pur. Une vente compte l'année de son paiement intégral, une prime l'année de sa validation. Une reprise
 * ou un complément suit TOUJOURS sa ligne d'origine : même année, même nature (une reprise de prime a
 * l'activité « reprise », jamais « prime_challenge »).
 */
export function calculerChiffres(e: {
  /** `null` : toutes les années. */
  annee: number | null;
  lignes: readonly LigneArgent[];
  /** Par `factureId` d'une ligne de vente. */
  ventes: ReadonlyMap<string, Vente>;
  coutJourneeCents: number | null;
}): Chiffres {
  const parId = new Map(e.lignes.map((l) => [l.id, l]));
  const vives = e.lignes.filter((l) => !sansEffet(l));
  // Une commande compte UNE année : celle du paiement ; sans date, celle de sa commission la plus récente.
  const datees = new Map<string, { v: Vente; le: Date }>();
  for (const l of vives) {
    const v = e.ventes.get(l.factureId);
    if (!v || l.parrainage) continue;
    const le = v.payeLe ?? l.creeAt;
    const connue = datees.get(v.commande);
    if (!connue || le > connue.le) datees.set(v.commande, { v, le });
  }
  const commandes = new Map<string, Vente>();
  const retenue = (d: Date): boolean => e.annee === null || annee(d) === e.annee;
  for (const [cle, { v, le }] of datees) if (retenue(le)) commandes.set(cle, v);
  let encaisse = 0;
  let htJournees = 0;
  let nbJournees = 0;
  for (const v of commandes.values()) {
    encaisse += v.netHtCents;
    htJournees += v.netJourneesHtCents;
    nbJournees += v.journees;
  }
  let primes = 0;
  let apporteurs = 0;
  let surJournees = 0;
  let nbAQualifier = 0;
  for (const l of vives) {
    const montant = l.montantCents ?? 0;
    const o = ligneRacine(parId, l);
    const v = e.ventes.get(o.factureId);
    if (v) {
      if (!commandes.has(v.commande)) continue;
      apporteurs += montant;
      if (l.montantCents === null && !l.parrainage) nbAQualifier += 1;
      // Commande mixte : la commission se partage comme le prix.
      surJournees += montant * v.partJournees;
    } else if (retenue(o.creeAt)) {
      apporteurs += montant;
      if (o.activite === ACTIVITE_PRIME_CHALLENGE) primes += montant;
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
    complementairesHtCents: encaisse - htJournees,
    nbJournees,
    margeParJourneeCents: marge,
    nbAQualifier,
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

const FACTURE = {
  id: true,
  devisId: true,
  statut: true,
  avoirDeId: true,
  montantHtCents: true,
  emiseAt: true,
} as const;

/** Lecture stricte : une source en échec lève, jamais un chiffre faux. */
export async function lireArgent(): Promise<{
  lignes: Array<LigneArgent & { apporteurId: string }>;
  ventes: Map<string, Vente>;
}> {
  const lues = await prisma.commissionApporteur.findMany({
    select: {
      id: true,
      apporteurId: true,
      factureId: true,
      activite: true,
      palier: true,
      statut: true,
      parrainage: true,
      montantCents: true,
      creeAt: true,
    },
  });
  const essais = await idsDossiersEssai([...new Set(lues.map((l) => l.apporteurId))]);
  const lignes = lues.filter((l) => !essais.has(l.apporteurId));
  // Le `factureId` d'une prime, d'un complément ou d'une reprise ne désigne aucune facture.
  const ids = [
    ...new Set(
      lignes
        .filter((l) => l.activite !== ACTIVITE_PRIME_CHALLENGE && idOrigine(l) === null)
        .map((l) => l.factureId),
    ),
  ];
  const ventes = new Map<string, Vente>();
  if (ids.length === 0) return { lignes, ventes };
  const payees = await lirePaiementsIntegrauxParFacture(ids);
  const cles = await prisma.factureFormation.findMany({
    where: { id: { in: ids } },
    select: FACTURE,
  });
  const devisIds = [...new Set(cles.map((f) => f.devisId).filter((d): d is string => !!d))];
  const membres = [
    ...cles.filter((f) => !f.devisId),
    ...(await prisma.factureFormation.findMany({
      where: { devisId: { in: devisIds }, avoirDeId: null },
      select: FACTURE,
    })),
  ];
  // Un avoir ne porte pas le devis : il se lit par la facture qu'il rectifie. Geste commercial compris :
  // l'argent rendu n'est plus encaissé, même quand la commission, elle, ne baisse pas.
  const avoirs = await prisma.factureFormation.findMany({
    where: { avoirDeId: { in: membres.map((m) => m.id) } },
    select: FACTURE,
  });
  const devis = await prisma.devis.findMany({
    where: { id: { in: devisIds }, journeeIa: true },
    select: { id: true, lignes: true, montantTotalHtCents: true },
  });
  const devisDe = new Map(devis.map((d) => [d.id, d]));
  for (const f of cles) {
    const deLaCommande = membres.filter((m) =>
      f.devisId ? m.devisId === f.devisId : m.id === f.id,
    );
    const { brutCents, netCents } = netDeLaCommande(
      deLaCommande.filter((m) => m.statut === "payee"),
      avoirs,
    );
    const net = Math.max(0, netCents);
    const duDevis = f.devisId ? devisDe.get(f.devisId) : undefined;
    const prevues = duDevis ? analyserLignesJourneeIa(duDevis.lignes).journees : 0;
    const prix = duDevis?.montantTotalHtCents ?? 0;
    ventes.set(f.id, {
      commande: f.devisId ?? f.id,
      payeLe: payees.get(f.id) ?? null,
      netHtCents: net,
      // Un prix de ligne manque : la commande compte entière en Journées.
      netJourneesHtCents: prevues > 0 ? (netDesJournees(duDevis!.lignes, net) ?? net) : 0,
      partJournees:
        prevues > 0 ? (prix > 0 ? (netDesJournees(duDevis!.lignes, prix) ?? prix) / prix : 1) : 0,
      // Rapporté au prix du devis : une facture remboursée puis refaite ne double pas le brut.
      ...(prevues > 0 && netDesJournees(duDevis!.lignes, net) === null && { prixManquant: true }),
      journees:
        duDevis === undefined
          ? 0
          : journeesAuProrata(prevues, net, Math.min(brutCents, duDevis.montantTotalHtCents)),
    });
  }
  return { lignes, ventes };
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
  const primes = await lirePrimesEngagees({
    atteintLe: { gte: new Date(`${an}-01-01`), lte: new Date(`${an}-12-31`) },
  });
  if (primes.length === 0) return consommationParBloc([], []);
  const lots = await prisma.challengeRemiseLot.findMany({
    where: { primeId: { in: primes.map((p) => p.id) }, statut: { not: "refuse" } },
    select: { primeId: true, valeurHtCents: true },
  });
  return consommationParBloc(primes, lots);
}

/** Les primes engagées qui répondent au filtre, chacune avec ce qu'elle engage ; dossiers d'essai écartés. */
export async function lirePrimesEngagees(
  filtre: Prisma.ChallengePrimeWhereInput,
): Promise<Array<PrimeBudget & { commissionId: string | null }>> {
  const lues = await prisma.challengePrime.findMany({
    where: { statut: { in: PRIMES_ENGAGEES }, ...filtre },
    select: {
      id: true,
      apporteurId: true,
      challengeId: true,
      montantHtCents: true,
      montantCorrigeHtCents: true,
      commissionId: true,
      palierRang: true,
    },
  });
  const essais = await idsDossiersEssai([...new Set(lues.map((p) => p.apporteurId))]);
  const primes = lues.filter((p) => !essais.has(p.apporteurId));
  if (primes.length === 0) return [];
  // Un niveau plus haut atteint après la validation : le montant de la prime ne monte qu'à la validation du
  // complément, mais la somme est déjà promise.
  const attendus = await prisma.challengePrimeVersement.findMany({
    where: { primeId: { in: primes.map((p) => p.id) }, statut: "a_valider" },
    select: { primeId: true, palierRang: true, montantHtCents: true },
  });
  const enPlus = new Map<string, number>();
  for (const v of attendus) enPlus.set(v.primeId, (enPlus.get(v.primeId) ?? 0) + v.montantHtCents);
  const challenges = await prisma.challengeApporteur.findMany({
    where: { id: { in: [...new Set(primes.map((p) => p.challengeId))] } },
    select: {
      id: true,
      niveau: true,
      primeHtCents: true,
      version: true,
      seuil: true,
      reglement: true,
    },
  });
  const parId = new Map(challenges.map((c) => [c.id, c]));
  const amputees = await primesAuComplementEteint(primes);
  return Promise.all(
    primes.map(async (p) => {
      const c = parId.get(p.challengeId);
      const base = p.montantCorrigeHtCents ?? p.montantHtCents ?? c?.primeHtCents ?? 0;
      let montantCents = base + (enPlus.get(p.id) ?? 0);
      // Un complément annulé ou retenu à la main reste dans le montant de la prime : on compte ce
      // qui est encore engagé, ou le niveau en attente (son TOTAL) s'il y en a un.
      if (amputees.has(p.id) && p.montantCorrigeHtCents === null) {
        const marches = attendus.filter((v) => v.primeId === p.id).map((v) => v.palierRang);
        const engage = await dejaEngageCents(prisma, p);
        if (!marches.length) montantCents = Math.min(base, engage);
        else if (c && porteUnePrimeComprise(c.reglement ?? "")) {
          // Prime du mois comprise : le niveau publié n'est pas dû en entier.
          const haut = Math.max(...marches);
          const enAttente = attendus.find((v) => v.primeId === p.id && v.palierRang === haut);
          montantCents = engage + (enAttente?.montantHtCents ?? 0);
        } else if (c) {
          const lus = (await lirePaliers([c])).get(c.id);
          const niveau = lus?.find((x) => x.marche === Math.max(...marches));
          // Niveaux illisibles : on garde le compte du haut, l'alerte part tôt plutôt que tard.
          if (niveau) montantCents = Math.max(engage, niveau.montantHtCents);
        }
      }
      return {
        id: p.id,
        niveau: c?.niveau ?? null,
        montantCents,
        commissionId: p.commissionId,
      };
    }),
  );
}

/** Les primes dont la commission d'un complément (jamais la première) ne paie plus rien. */
async function primesAuComplementEteint(
  primes: ReadonlyArray<{ id: string; commissionId: string | null }>,
): Promise<Set<string>> {
  const versements = await prisma.challengePrimeVersement.findMany({
    where: { primeId: { in: primes.map((p) => p.id) }, commissionId: { not: null } },
    select: { primeId: true, commissionId: true },
  });
  const premieres = new Set(primes.map((p) => p.commissionId));
  const complements = versements.filter((v) => !premieres.has(v.commissionId));
  if (complements.length === 0) return new Set();
  const commissions = await prisma.commissionApporteur.findMany({
    where: { id: { in: complements.map((v) => v.commissionId!) } },
    select: { id: true, statut: true },
  });
  const eteintes = commissions.filter((c) => STATUTS_COMMISSION_ETEINTE.includes(c.statut));
  const ids = new Set(eteintes.map((c) => c.id));
  return new Set(complements.filter((v) => ids.has(v.commissionId!)).map((v) => v.primeId));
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
  const ecrire = () =>
    prisma.$transaction(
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
  // Double clic ou deux personnes : le conflit d'écriture est rejoué une fois, qui lit le montant posé.
  return ecrire().catch((err: unknown) => {
    const code = (err as { code?: unknown } | null)?.code;
    if (code === "P2034" || code === "P2002") return ecrire();
    throw err;
  });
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
      where: { id: env.id, alertePct: env.alertePct, montantHtCents: env.montantHtCents },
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
