// Récompenses en nature des challenges (lot 5-G1) — PRÊT MAIS ÉTEINT.
//
// La récompense reste une PRIME en euros HT : sa validation crée la commission et l'autofacture
// ordinaires. À la demande de l'apporteur, cette prime est réglée par l'achat d'un lot à son nom :
// Axion règle le fournisseur pour la part HT et ne vire à l'apporteur que la TVA. Ce module
// n'achète rien et ne paie rien : il enregistre le choix, la commande, la remise et le refus.
// La commission passe à `versee` au règlement (circuit de paiement, lot à venir) : la DAS2 la lit
// alors comme toute autre, à la bonne année. Aucun calcul DAS2 propre aux lots.
//
// Statuts : `lot_a_commander` → `commande` → `remis` ; `refuse` (motif) depuis les deux premiers,
// et la prime se règle alors en argent. Aucune ligne n'est supprimée. Textes libres : aucun nom.

import type { ChallengePrime, ChallengeRemiseLot, Prisma } from "../../../prisma/generated/client";

import { prisma } from "@/lib/prisma";
import { decryptPii, encryptPii } from "@/lib/pii-crypto";

import type { RegimeApporteur } from "./autofacture-donnees";
import { totalTtcPieceCents } from "./autofacture-donnees";
import { challengesNatureActifs } from "./interrupteur-challenges-nature";
import { challengesPaliersActifs } from "./interrupteur-challenges-paliers";
import { jourParisDe } from "./challenge-regles";
import { sousVerrouPrime } from "./challenge-verrou";
import { MOTIF_EFFACEMENT_RGPD } from "./prime-challenge";

export type CodeErreurLot =
  | "eteint"
  | "inconnu"
  | "prime_non_validee"
  | "complement"
  | "commission"
  | "lot_inconnu"
  | "valeur"
  | "deja_choisi"
  | "statut"
  | "commande_a_annuler"
  | "saisie";

export type ResultatLot =
  { ok: true; id: string; avant?: Record<string, unknown> } | { ok: false; code: CodeErreurLot };

const refus = (code: CodeErreurLot): ResultatLot => ({ ok: false, code });

/** Commission dont la part HT n'est pas encore partie : un lot peut encore la régler. */
const STATUTS_REGLABLES = ["a_qualifier", "due", "en_attente_vigilance"];

export interface LotPropose {
  readonly type: string;
  readonly libelle: string;
  readonly valeurHtCents: number;
}

/** Les lots qu'une marche propose. Marche en argent et sans liste : aucun. */
export function lotsDuPalier(p: {
  typeRecompense?: string | null;
  libelleRecompense?: string | null;
  valeurHtCents?: number | null;
  lotsAuChoix?: unknown;
}): LotPropose[] {
  const type = p.typeRecompense && p.typeRecompense !== "argent" ? p.typeRecompense : "autre";
  const lots: LotPropose[] = [];
  if (p.typeRecompense && p.typeRecompense !== "argent" && p.libelleRecompense && p.valeurHtCents)
    lots.push({ type, libelle: p.libelleRecompense, valeurHtCents: p.valeurHtCents });
  if (Array.isArray(p.lotsAuChoix)) {
    for (const l of p.lotsAuChoix as ReadonlyArray<Record<string, unknown> | null>) {
      const libelle = l?.["libelle"];
      const valeur = l?.["valeurHtCents"];
      if (typeof libelle === "string" && libelle.trim() && Number.isInteger(valeur))
        lots.push({ type, libelle: libelle.trim(), valeurHtCents: valeur as number });
    }
  }
  return lots;
}

/** Ce que devient une prime réglée en lot : le HT va au fournisseur, seule la TVA est virée. */
export function partsDuLot(
  montantHtCents: number,
  regime: RegimeApporteur,
): { fournisseurHtCents: number; virementHtCents: 0; virementTvaCents: number } {
  return {
    fournisseurHtCents: montantHtCents,
    virementHtCents: 0,
    virementTvaCents: totalTtcPieceCents(regime, [montantHtCents]) - montantHtCents,
  };
}

/**
 * L'apporteur choisit un lot au lieu du virement. `index` désigne le lot dans `lotsDuPalier`.
 * Le lot doit valoir exactement la prime : aucun reste en argent n'est géré.
 */
export async function choisirLot(e: {
  primeId: string;
  apporteurId: string;
  index: number;
  adresseLivraison?: string | null;
}): Promise<ResultatLot> {
  if (!challengesNatureActifs() || !challengesPaliersActifs()) return refus("eteint");
  const adresse = e.adresseLivraison?.trim() ?? "";
  if (adresse.length > 500) return refus("saisie");
  try {
    // Tout se lit SOUS le verrou de la prime, comme la reprise et l'effacement : rien ne
    // passe entre la lecture et l'écriture, ni une adresse après une demande d'effacement.
    return await sousVerrouPrime(e.primeId, async (tx): Promise<ResultatLot> => {
      const prime = await tx.challengePrime.findUnique({ where: { id: e.primeId } });
      // La prime d'un autre apporteur répond comme une prime inconnue.
      if (!prime || prime.apporteurId !== e.apporteurId) return refus("inconnu");
      if (
        prime.statut !== "validee" ||
        !prime.commissionId ||
        (prime.motif ?? "").includes(MOTIF_EFFACEMENT_RGPD)
      )
        return refus("prime_non_validee");
      // Le premier versement porte la commission de la prime : seul un AUTRE est un complément.
      const versements = await tx.challengePrimeVersement.findMany({
        where: { primeId: prime.id, statut: { in: ["a_valider", "validee", "a_reprendre"] } },
        select: { commissionId: true },
      });
      if (versements.some((v) => v.commissionId !== prime.commissionId)) return refus("complement");
      const commission = await tx.commissionApporteur.findUnique({
        where: { id: prime.commissionId },
        select: { statut: true, montantCents: true },
      });
      if (!commission || !STATUTS_REGLABLES.includes(commission.statut)) return refus("commission");

      const rang = prime.palierRang;
      if (rang === null || rang === undefined) return refus("lot_inconnu");
      const marche = await tx.challengePalier.findFirst({
        where: {
          challengeId: prime.challengeId,
          rang,
          versionReglement: prime.versionReglement ?? 1,
        },
        select: {
          typeRecompense: true,
          libelleRecompense: true,
          valeurHtCents: true,
          lotsAuChoix: true,
        },
      });
      const lot = marche ? lotsDuPalier(marche)[e.index] : undefined;
      if (!lot) return refus("lot_inconnu");
      if (lot.valeurHtCents !== commission.montantCents) return refus("valeur");

      const cree = await tx.challengeRemiseLot.create({
        data: {
          primeId: prime.id,
          palierRang: rang,
          typeRecompense: lot.type,
          libelle: lot.libelle.slice(0, 200),
          valeurHtCents: lot.valeurHtCents,
          adresseLivraison: adresse ? encryptPii(adresse) : null,
        },
        select: { id: true },
      });
      return { ok: true, id: cree.id };
    });
  } catch (err) {
    // Index unique partiel : un lot non refusé existe déjà pour cette prime et ce niveau.
    if ((err as { code?: unknown } | null)?.code === "P2002") return refus("deja_choisi");
    throw err;
  }
}

const texte = (v: string | undefined, max: number): string | null => {
  const t = v?.trim() ?? "";
  return t.length > 0 && t.length <= max ? t : null;
};

const jour = (v: string | undefined): Date | null => {
  if (!v || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const d = new Date(`${v}T00:00:00.000Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v ? d : null;
};

/** Une commande ou une remise se note le jour même ou après, jamais d'avance (la DAS2 lit cette date). */
const pasFutur = (d: Date): boolean => jourParisDe(d) <= jourParisDe(new Date());

/** Un geste sur un lot, sous le verrou de SA prime ; le lot et la prime y sont relus. */
async function sousVerrouDuLot(
  id: string,
  geste: (
    tx: Prisma.TransactionClient,
    lot: ChallengeRemiseLot,
    prime: ChallengePrime | null,
  ) => Promise<ResultatLot>,
): Promise<ResultatLot> {
  const connu = await prisma.challengeRemiseLot.findUnique({ where: { id } });
  if (!connu) return refus("inconnu");
  return sousVerrouPrime(connu.primeId, async (tx) => {
    const lot = await tx.challengeRemiseLot.findUnique({ where: { id } });
    if (!lot) return refus("inconnu");
    const prime = await tx.challengePrime.findUnique({ where: { id: lot.primeId } });
    return geste(tx, lot, prime);
  });
}

/** Lu ligne VERROUILLÉE : le virement écrit la commission sans prendre le verrou de la prime. */
const statutCommission = async (
  tx: Prisma.TransactionClient,
  commissionId: string,
): Promise<string | null> => {
  await tx.$queryRaw`SELECT id FROM "commissions_apporteur" WHERE id = ${commissionId}::uuid FOR UPDATE`;
  const c = await tx.commissionApporteur.findUnique({
    where: { id: commissionId },
    select: { statut: true },
  });
  return c?.statut ?? null;
};

/**
 * La commande au fournisseur : refusée si la part HT est déjà partie par virement. Le montant demandé au
 * fournisseur (port et TVA compris) est égal à la prime HT, au centime.
 */
export async function marquerLotCommande(
  id: string,
  adminId: string,
  saisie: { fournisseur: string; commandeLe: string; montantTtcCents: number },
): Promise<ResultatLot> {
  if (!challengesNatureActifs()) return refus("eteint");
  const fournisseur = texte(saisie.fournisseur, 160);
  const commandeLe = jour(saisie.commandeLe);
  if (!fournisseur || !commandeLe || !pasFutur(commandeLe)) return refus("saisie");
  return sousVerrouDuLot(id, async (tx, lot, prime) => {
    if (saisie.montantTtcCents !== lot.valeurHtCents) return refus("valeur");
    if (jourParisDe(commandeLe) < jourParisDe(lot.choisiLe)) return refus("saisie");
    if (!prime || prime.statut !== "validee" || !prime.commissionId)
      return refus("prime_non_validee");
    const statut = await statutCommission(tx, prime.commissionId);
    if (!statut || !STATUTS_REGLABLES.includes(statut)) return refus("commission");
    // Le niveau a pu baisser depuis le choix : le lot doit valoir la prime d'AUJOURD'HUI.
    const reglee = await tx.commissionApporteur.findUnique({
      where: { id: prime.commissionId },
      select: { montantCents: true },
    });
    if (reglee?.montantCents !== lot.valeurHtCents) return refus("valeur");
    const { count } = await tx.challengeRemiseLot.updateMany({
      where: { id, statut: "lot_a_commander" },
      data: { statut: "commande", fournisseur, commandeLe, modifiePar: adminId },
    });
    return count === 1 ? { ok: true, id } : refus("statut");
  });
}

/**
 * La remise : date, preuve, et facture du fournisseur AU NOM DE L'APPORTEUR (numéro et coût réel),
 * qui sont la trace comptable. La preuve est chiffrée. La prime doit être réglée (commission `versee`)
 * et le coût égal à la prime HT, au centime.
 */
export async function marquerLotRemis(
  id: string,
  adminId: string,
  saisie: {
    remisLe: string;
    preuve: string;
    factureNumero: string;
    factureAuNomDeLApporteur: boolean;
    coutReelTtcCents: number;
  },
): Promise<ResultatLot> {
  if (!challengesNatureActifs()) return refus("eteint");
  const remisLe = jour(saisie.remisLe);
  const preuve = texte(saisie.preuve, 200);
  const numero = texte(saisie.factureNumero, 80);
  const cout = saisie.coutReelTtcCents;
  if (
    !remisLe ||
    !pasFutur(remisLe) ||
    !preuve ||
    // La colonne est bornée : au-delà, le texte chiffré ne tiendrait pas.
    Buffer.byteLength(preuve, "utf8") > 200 ||
    !numero ||
    !saisie.factureAuNomDeLApporteur ||
    !Number.isInteger(cout)
  )
    return refus("saisie");
  return sousVerrouDuLot(id, async (tx, lot, prime) => {
    if (cout !== lot.valeurHtCents) return refus("valeur");
    if (!prime || prime.statut !== "validee" || !prime.commissionId)
      return refus("prime_non_validee");
    if ((await statutCommission(tx, prime.commissionId)) !== "versee") return refus("commission");
    const { count } = await tx.challengeRemiseLot.updateMany({
      where: { id, statut: "commande", commandeLe: { lte: remisLe } },
      data: {
        statut: "remis",
        remisLe,
        preuveRemise: encryptPii(preuve),
        factureFournisseurNumero: numero,
        coutReelTtcCents: cout,
        modifiePar: adminId,
      },
    });
    return count === 1 ? { ok: true, id } : refus("statut");
  });
}

/**
 * Remise notée par erreur : le lot redevient « commandé », la date, la preuve et la facture fausses sont
 * retirées, et la remise juste se note ensuite. Motif obligatoire ; l'ancienne date va au journal.
 */
export async function annulerRemiseLot(
  id: string,
  adminId: string,
  motif: string,
): Promise<ResultatLot> {
  if (!challengesNatureActifs()) return refus("eteint");
  const m = texte(motif, 300);
  if (!m || m.length < 3) return refus("saisie");
  return sousVerrouDuLot(id, async (tx, lot) => {
    // Pour le journal : jamais la preuve ni le motif (textes libres).
    const avant = {
      remisLe: lot.remisLe?.toISOString().slice(0, 10) ?? null,
      factureFournisseurNumero: lot.factureFournisseurNumero,
      coutReelTtcCents: lot.coutReelTtcCents,
    };
    const { count } = await tx.challengeRemiseLot.updateMany({
      where: { id, statut: "remis" },
      data: {
        statut: "commande",
        remisLe: null,
        preuveRemise: null,
        factureFournisseurNumero: null,
        coutReelTtcCents: null,
        motif: m,
        modifiePar: adminId,
      },
    });
    return count === 1 ? { ok: true, id, avant } : refus("statut");
  });
}

/**
 * Refus (motif obligatoire) : la prime se règle alors en argent, et un autre choix reste possible. Un lot
 * déjà commandé ne se refuse qu'une fois la commande annulée et remboursée par le fournisseur (case cochée).
 */
export async function refuserLot(
  id: string,
  adminId: string,
  motif: string,
  commandeRemboursee = false,
): Promise<ResultatLot> {
  if (!challengesNatureActifs()) return refus("eteint");
  const m = texte(motif, 300);
  if (!m || m.length < 3) return refus("saisie");
  return sousVerrouDuLot(id, async (tx, lot, prime) => {
    if (lot.statut === "commande" && !commandeRemboursee) return refus("commande_a_annuler");
    // Prime déjà réglée : refuser le lot ne rendrait rien à l'apporteur, aucun virement ne repart.
    if (
      lot.statut === "commande" &&
      prime?.commissionId &&
      (await statutCommission(tx, prime.commissionId)) === "versee"
    )
      return refus("commission");
    const { count } = await tx.challengeRemiseLot.updateMany({
      where: { id, statut: { in: ["lot_a_commander", "commande"] } },
      data: { statut: "refuse", motif: m, modifiePar: adminId },
    });
    return count === 1 ? { ok: true, id } : refus("statut");
  });
}

// ── Export et effacement : jamais soumis à l'interrupteur ──

const estAbsent = (e: unknown): boolean => {
  const code = (e as { code?: unknown } | null)?.code;
  return code === "P2021" || code === "P2022";
};

async function primesDe(apporteurId: string): Promise<string[]> {
  const primes = await prisma.challengePrime.findMany({
    where: { apporteurId },
    select: { id: true },
  });
  return primes.map((p) => p.id);
}

/** Droit d'accès : ses lots, adresse et preuve de remise en clair. */
export async function lireLotsDe(apporteurId: string) {
  try {
    const ids = await primesDe(apporteurId);
    if (ids.length === 0) return [];
    const lots = await prisma.challengeRemiseLot.findMany({
      where: { primeId: { in: ids } },
      orderBy: { creeAt: "asc" },
    });
    return lots.map((l) => ({
      libelle: l.libelle,
      type: l.typeRecompense,
      valeurHtCents: l.valeurHtCents,
      statut: l.statut,
      motif: l.motif,
      choisiLe: l.choisiLe,
      commandeLe: l.commandeLe,
      remisLe: l.remisLe,
      fournisseur: l.fournisseur,
      factureFournisseurNumero: l.factureFournisseurNumero,
      adresseLivraison: l.adresseLivraison ? decryptPii(l.adresseLivraison) : null,
      preuveRemise: l.preuveRemise ? decryptPii(l.preuveRemise) : null,
    }));
  } catch (e) {
    if (estAbsent(e)) return [];
    throw e;
  }
}

/**
 * Effacement : la ligne est une pièce comptable, gardée. L'adresse de livraison est vidée et datée ;
 * un lot pas encore commandé est refusé (la prime reste due en argent).
 */
export async function neutraliserLotsDe(apporteurId: string): Promise<void> {
  try {
    const ids = await primesDe(apporteurId);
    if (ids.length === 0) return;
    for (const primeId of ids)
      await sousVerrouPrime(primeId, async (tx) => {
        await tx.challengeRemiseLot.updateMany({
          where: { primeId, statut: "lot_a_commander" },
          data: { statut: "refuse", motif: MOTIF_EFFACEMENT_RGPD },
        });
        await tx.challengeRemiseLot.updateMany({
          where: { primeId, adresseVideeLe: null },
          data: { adresseLivraison: null, adresseVideeLe: new Date() },
        });
      });
  } catch (e) {
    if (!estAbsent(e)) throw e;
  }
}
