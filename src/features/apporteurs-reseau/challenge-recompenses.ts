// Récompenses en nature des challenges (lot 5-G1) — PRÊT MAIS ÉTEINT.
//
// La récompense reste une PRIME en euros HT : sa validation crée la commission et l'autofacture
// ordinaires. À la demande de l'apporteur, cette prime est réglée par l'achat d'un lot à son nom :
// Axion règle le fournisseur pour la part HT et ne vire à l'apporteur que la TVA. Ce module
// n'achète rien et ne paie rien : il enregistre le choix, la commande, la remise et le refus.
//
// Statuts : `lot_a_commander` → `commande` → `remis` ; `refuse` (motif) depuis les deux premiers,
// et la prime se règle alors en argent. Aucune ligne n'est supprimée. Textes libres : aucun nom.

import { prisma } from "@/lib/prisma";
import { decryptPii, encryptPii } from "@/lib/pii-crypto";

import type { RegimeApporteur } from "./autofacture-donnees";
import { totalTtcPieceCents } from "./autofacture-donnees";
import { challengesNatureActifs } from "./interrupteur-challenges-nature";
import { challengesPaliersActifs } from "./interrupteur-challenges-paliers";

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
  | "saisie";

export type ResultatLot = { ok: true; id: string } | { ok: false; code: CodeErreurLot };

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
  const prime = await prisma.challengePrime.findUnique({ where: { id: e.primeId } });
  // La prime d'un autre apporteur répond comme une prime inconnue.
  if (!prime || prime.apporteurId !== e.apporteurId) return refus("inconnu");
  if (prime.statut !== "validee" || !prime.commissionId) return refus("prime_non_validee");
  const complements = await prisma.challengePrimeVersement.findMany({
    where: { primeId: prime.id },
    select: { id: true },
  });
  if (complements.length > 0) return refus("complement");
  const commission = await prisma.commissionApporteur.findUnique({
    where: { id: prime.commissionId },
    select: { statut: true, montantCents: true },
  });
  if (!commission || !STATUTS_REGLABLES.includes(commission.statut)) return refus("commission");

  const rang = prime.palierRang;
  if (rang === null || rang === undefined) return refus("lot_inconnu");
  const marche = await prisma.challengePalier.findFirst({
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

  const adresse = e.adresseLivraison?.trim() ?? "";
  if (adresse.length > 500) return refus("saisie");
  try {
    const cree = await prisma.challengeRemiseLot.create({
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

/** La commande au fournisseur : refusée si la part HT est déjà partie par virement. */
export async function marquerLotCommande(
  id: string,
  adminId: string,
  saisie: { fournisseur: string; commandeLe: string },
): Promise<ResultatLot> {
  if (!challengesNatureActifs()) return refus("eteint");
  const fournisseur = texte(saisie.fournisseur, 160);
  const commandeLe = jour(saisie.commandeLe);
  if (!fournisseur || !commandeLe) return refus("saisie");
  const lot = await prisma.challengeRemiseLot.findUnique({ where: { id } });
  if (!lot) return refus("inconnu");
  const prime = await prisma.challengePrime.findUnique({ where: { id: lot.primeId } });
  if (!prime || prime.statut !== "validee" || !prime.commissionId)
    return refus("prime_non_validee");
  const commission = await prisma.commissionApporteur.findUnique({
    where: { id: prime.commissionId },
    select: { statut: true },
  });
  if (!commission || !STATUTS_REGLABLES.includes(commission.statut)) return refus("commission");
  const { count } = await prisma.challengeRemiseLot.updateMany({
    where: { id, statut: "lot_a_commander" },
    data: { statut: "commande", fournisseur, commandeLe, modifiePar: adminId },
  });
  return count === 1 ? { ok: true, id } : refus("statut");
}

/**
 * La remise : date, preuve, et facture du fournisseur AU NOM DE L'APPORTEUR (numéro et coût réel),
 * qui sont la trace comptable. La preuve est chiffrée.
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
    !preuve ||
    // La colonne est bornée : au-delà, le texte chiffré ne tiendrait pas.
    Buffer.byteLength(preuve, "utf8") > 200 ||
    !numero ||
    !saisie.factureAuNomDeLApporteur ||
    !Number.isInteger(cout) ||
    cout <= 0 ||
    cout > 100_000_000
  )
    return refus("saisie");
  const { count } = await prisma.challengeRemiseLot.updateMany({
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
}

/** Refus (motif obligatoire) : la prime se règle alors en argent, et un autre choix reste possible. */
export async function refuserLot(id: string, adminId: string, motif: string): Promise<ResultatLot> {
  if (!challengesNatureActifs()) return refus("eteint");
  const m = texte(motif, 300);
  if (!m || m.length < 3) return refus("saisie");
  const { count } = await prisma.challengeRemiseLot.updateMany({
    where: { id, statut: { in: ["lot_a_commander", "commande"] } },
    data: { statut: "refuse", motif: m, modifiePar: adminId },
  });
  return count === 1 ? { ok: true, id } : refus("statut");
}

// ── Comptabilité, export et effacement : jamais soumis à l'interrupteur ──

const estAbsent = (e: unknown): boolean => {
  const code = (e as { code?: unknown } | null)?.code;
  return code === "P2021" || code === "P2022";
};

export interface LotsDas2 {
  /** Commissions réglées par un lot remis (toutes années) : déclarées à la remise, jamais au virement. */
  readonly commissionIds: string[];
  /** Lots remis dans l'année : montant HT de la commission réglée. */
  readonly remis: ReadonlyArray<{ apporteurId: string; montantHtCents: number }>;
}

/** Ce que l'export DAS2 doit savoir des lots remis : un lot a une valeur, déclarée comme une prime. */
export async function lotsPourDas2(annee: number): Promise<LotsDas2> {
  const vide: LotsDas2 = { commissionIds: [], remis: [] };
  let lots;
  try {
    lots = await prisma.challengeRemiseLot.findMany({
      where: { statut: "remis" },
      select: { primeId: true, valeurHtCents: true, remisLe: true },
    });
  } catch (e) {
    if (estAbsent(e)) return vide;
    throw e;
  }
  if (lots.length === 0) return vide;
  const primes = await prisma.challengePrime.findMany({
    where: { id: { in: lots.map((l) => l.primeId) } },
    select: { id: true, apporteurId: true, commissionId: true },
  });
  const parId = new Map(primes.map((p) => [p.id, p]));
  const commissionIds: string[] = [];
  const remis: Array<{ apporteurId: string; montantHtCents: number }> = [];
  for (const l of lots) {
    const p = parId.get(l.primeId);
    if (!p) continue;
    if (p.commissionId) commissionIds.push(p.commissionId);
    if (l.remisLe && l.remisLe.getUTCFullYear() === annee)
      remis.push({ apporteurId: p.apporteurId, montantHtCents: l.valeurHtCents });
  }
  return { commissionIds, remis };
}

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
    await prisma.challengeRemiseLot.updateMany({
      where: { primeId: { in: ids }, statut: "lot_a_commander" },
      data: { statut: "refuse", motif: "effacement RGPD" },
    });
    await prisma.challengeRemiseLot.updateMany({
      where: { primeId: { in: ids }, adresseVideeLe: null },
      data: { adresseLivraison: null, adresseVideeLe: new Date() },
    });
  } catch (e) {
    if (!estAbsent(e)) throw e;
  }
}
