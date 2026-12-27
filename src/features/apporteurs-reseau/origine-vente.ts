/**
 * Challenges d'apporteurs — l'ORIGINE d'une vente (lot 5-C1) : « trouvée par l'apporteur » ou
 * « trouvée par Axion ». Seule une Journée trouvée par l'apporteur compte pour un challenge ; les
 * commissions ne sont jamais relues ni recalculées ici.
 *
 * L'origine est posée sur la facture qui porte la commission (`ventes_origine`, une ligne par
 * facture). Sans ligne : « trouvée par l'apporteur » (la commission n'existe qu'avec une entreprise
 * qu'il a déclarée). L'historique est en ajout seul : ni nom, ni coordonnée, ni texte libre.
 *
 * Module sans `server-only` : atteint par le WORKER.
 */
import type { Prisma } from "../../../prisma/generated/client";

import { prisma } from "@/lib/prisma";

import { reglementExclutVentesAxion } from "./challenge-regles";
import { estOrigine, ORIGINES_VENTE, type OrigineVente } from "./origine-vente-types";
import { ACTIVITE_PRIME_CHALLENGE } from "./prime-challenge";

export { estOrigine, ORIGINES_VENTE, type OrigineVente };

/** Liste fermée : seule chose écrite dans le motif de l'historique. */
export type EvenementOrigine = "pose" | "correction" | "reprise";

export const OBJET_HISTORIQUE_ORIGINE = "vente_origine";

export type CodeErreurOrigine =
  | "origine_inconnue"
  | "facture_inconnue"
  | "sans_commission"
  | "preuve"
  | "motif"
  | "deja_posee"
  | "non_posee"
  | "inchangee"
  | "modifiee"
  | "periode_constatee";

export type ResultatOrigine = { ok: true } | { ok: false; code: CodeErreurOrigine };

const refus = (code: CodeErreurOrigine): ResultatOrigine => ({ ok: false, code });

/** Ce qui compte pour un challenge : pas de ligne, ou « trouvée par l'apporteur ». Toute autre valeur : non. */
export const compteAuxChallenges = (origine: string | null | undefined): boolean =>
  origine == null || origine === "trouvee_par_apporteur";

/** Parmi ces factures, celles dont la COMMANDE (tout le devis) porte une ligne d'origine retenue par `garde`. */
async function facturesDontLaCommandePorte(
  factureIds: readonly string[],
  garde: (origine: string) => boolean,
): Promise<Set<string>> {
  if (factureIds.length === 0) return new Set();
  const lues = await prisma.factureFormation.findMany({
    where: { id: { in: [...factureIds] } },
    select: { id: true, devisId: true },
  });
  const devisIds = [...new Set(lues.map((f) => f.devisId).filter((d): d is string => !!d))];
  const soeurs = devisIds.length
    ? await prisma.factureFormation.findMany({
        where: { devisId: { in: devisIds } },
        select: { id: true, devisId: true },
      })
    : [];
  const origines = await prisma.venteOrigine.findMany({
    where: { factureId: { in: [...new Set([...factureIds, ...soeurs.map((f) => f.id)])] } },
    select: { factureId: true, origine: true },
  });
  const portees = new Set(origines.filter((o) => garde(o.origine)).map((o) => o.factureId));
  if (portees.size === 0) return portees;
  const devisPortes = new Set(
    soeurs.filter((f) => portees.has(f.id)).map((f) => f.devisId as string),
  );
  return new Set([
    ...factureIds.filter((id) => portees.has(id)),
    ...lues.filter((f) => f.devisId && devisPortes.has(f.devisId)).map((f) => f.id),
  ]);
}

/**
 * Parmi ces factures, celles dont la COMMANDE porte une origine qui ne compte pas : une ligne posée
 * sur n'importe quelle facture du même devis vaut pour la commande.
 */
export const facturesEcarteesParOrigine = (factureIds: readonly string[]) =>
  facturesDontLaCommandePorte(factureIds, (o) => !compteAuxChallenges(o));

/** Parmi ces factures, celles dont la commande porte une origine « trouvée par l'apporteur » ÉCRITE. */
export const facturesConfirmeesParApporteur = (factureIds: readonly string[]) =>
  facturesDontLaCommandePorte(factureIds, (o) => o === "trouvee_par_apporteur");

/** Marque les Journées dont la commande est « trouvée par Axion » ; chaque règlement décide si elles comptent. */
export async function marquerVentesAxion<T extends { factureId: string; factureCleId?: string }>(
  lues: readonly T[],
): Promise<Array<T & { origineAxion?: boolean }>> {
  const cle = (l: T) => l.factureCleId ?? l.factureId;
  const ecartees = await facturesEcarteesParOrigine(lues.map(cle));
  return lues.map((l) => (ecartees.has(cle(l)) ? { ...l, origineAxion: true } : l));
}

interface Vente {
  /** La commande : son devis, sinon la facture seule. Clé du verrou. */
  cle: string;
  /** Factures de la même commande qui portent une commission de l'apporteur. */
  factureIds: string[];
  apporteurIds: string[];
  /** Toutes les factures de la commande, avec ou sans commission. */
  commandeIds: string[];
  journee: boolean;
}

/** La commande derrière une facture à commission, ou le refus. */
async function lireVente(factureId: string): Promise<Vente | CodeErreurOrigine> {
  const facture = await prisma.factureFormation.findUnique({
    where: { id: factureId },
    select: { id: true, devisId: true },
  });
  if (!facture) return "facture_inconnue";
  const commande = facture.devisId
    ? await prisma.factureFormation.findMany({
        where: { devisId: facture.devisId },
        select: { id: true },
      })
    : [facture];
  const commissions = await prisma.commissionApporteur.findMany({
    where: {
      factureId: { in: commande.map((f) => f.id) },
      parrainage: false,
      activite: { not: ACTIVITE_PRIME_CHALLENGE },
    },
    select: { factureId: true, apporteurId: true },
  });
  if (!commissions.some((c) => c.factureId === factureId)) return "sans_commission";
  const devis = facture.devisId
    ? await prisma.devis.findUnique({
        where: { id: facture.devisId },
        select: { journeeIa: true },
      })
    : null;
  return {
    cle: facture.devisId ?? facture.id,
    factureIds: [...new Set(commissions.map((c) => c.factureId))],
    apporteurIds: [...new Set(commissions.map((c) => c.apporteurId))],
    commandeIds: commande.map((f) => f.id),
    journee: devis?.journeeIa === true,
  };
}

const PRIME_DECIDEE = ["validee", "a_reprendre"];

type Tx = Prisma.TransactionClient;

/** Une seule écriture à la fois sur l'origine d'une commande (pose, correction, reprise). */
export const verrouOrigine = (tx: Tx, cle: string) =>
  tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`vente-origine:${cle}`}))`;

/** Même clé que `sousVerrouPrime` : la validation d'une prime et le retrait d'une vente se suivent. */
const verrouPrime = (tx: Tx, primeId: string) =>
  tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`prime-challenge:${primeId}`}))`;

/** Attendre un geste sur une prime (envoi compris) peut dépasser les 5 s par défaut. */
export const DELAIS = { timeout: 120_000, maxWait: 15_000 };

/**
 * La vente fonde-t-elle déjà une prime VALIDÉE ? Alors elle ne peut plus être retirée. La fin de la période
 * ne fige rien : le client paie, et la commission naît, souvent après elle. Jugé sous le verrou de chaque
 * prime de ces apporteurs (dans l'ordre des identifiants) : une validation en cours est attendue.
 */
async function venteFigee(tx: Tx, vente: Vente): Promise<boolean> {
  const deLApporteur = { apporteurId: { in: vente.apporteurIds } };
  const ids = (await tx.challengePrime.findMany({ where: deLApporteur, select: { id: true } }))
    .map((p) => p.id)
    .sort();
  for (const id of ids) await verrouPrime(tx, id);
  const primes = await tx.challengePrime.findMany({
    where: { ...deLApporteur, statut: { in: PRIME_DECIDEE } },
    select: { preuves: true },
  });
  return primes.some(
    (p) =>
      Array.isArray(p.preuves) &&
      (p.preuves as Array<{ factureId?: string; factureCleId?: string } | null>).some(
        (x) =>
          vente.commandeIds.includes(x?.factureId ?? "") ||
          vente.commandeIds.includes(x?.factureCleId ?? ""),
      ),
  );
}

/**
 * Appelé DANS la transaction qui valide une prime : prend son verrou, puis dit si une vente comptée vient
 * d'être écartée (corrigée entre le recompte et l'écriture). Une formation est relue même si le règlement
 * est muet sur l'origine. Relu hors de la transaction : son instantané peut dater d'avant l'attente du verrou.
 */
export async function preuveEcarteeSousVerrou(
  tx: Tx,
  primeId: string,
  reglement: string,
  preuves: ReadonlyArray<{ factureId: string; factureCleId?: string; produit?: string }>,
): Promise<boolean> {
  const cle = (p: { factureId: string; factureCleId?: string }) => p.factureCleId ?? p.factureId;
  const formations = [...new Set(preuves.filter((p) => p.produit === "formation").map(cle))];
  const exclut = reglementExclutVentesAxion(reglement);
  if (!exclut && formations.length === 0) return false;
  await verrouPrime(tx, primeId);
  const relues = exclut ? [...new Set(preuves.map(cle))] : formations;
  if ((await facturesEcarteesParOrigine(relues)).size > 0) return true;
  return (await facturesConfirmeesParApporteur(formations)).size < formations.length;
}

const propre = (v: unknown, max: number): string | null => {
  const t = typeof v === "string" ? v.trim() : "";
  return t.length >= 3 && t.length <= max ? t : null;
};

/** Pose l'origine d'une vente qui n'en a pas encore. `preuve` obligatoire hors Journée trouvée par l'apporteur. */
export async function poserOrigineVente(e: {
  factureId: string;
  origine: unknown;
  preuve?: unknown;
  adminId: string;
  maintenant: Date;
}): Promise<ResultatOrigine> {
  if (!estOrigine(e.origine)) return refus("origine_inconnue");
  const origine = e.origine;
  const vente = await lireVente(e.factureId);
  if (typeof vente === "string") return refus(vente);
  const preuve = propre(e.preuve, 500);
  if (origine === "trouvee_par_apporteur" && !vente.journee && !preuve) return refus("preuve");
  return prisma.$transaction(async (tx) => {
    await verrouOrigine(tx, vente.cle);
    const deja = await tx.venteOrigine.findMany({
      where: { factureId: { in: vente.commandeIds } },
      select: { factureId: true },
    });
    if (deja.length > 0) return refus("deja_posee");
    // Sans ligne la vente compte déjà : jamais retirée d'une prime validée.
    if (!compteAuxChallenges(origine) && (await venteFigee(tx, vente)))
      return refus("periode_constatee");
    for (const factureId of vente.factureIds) {
      await tx.venteOrigine.create({
        data: { factureId, origine, preuve, poseePar: e.adminId, poseeLe: e.maintenant },
      });
      await tx.challengeHistorique.create({
        data: historique(factureId, null, origine, e.adminId, "pose"),
      });
    }
    return { ok: true };
  }, DELAIS);
}

/**
 * Corrige une origine posée, ou confirme celle que la reprise a écrite. Motif obligatoire ; une vente qui
 * fonde une prime validée ne se retire plus.
 */
export async function corrigerOrigineVente(e: {
  factureId: string;
  origine: unknown;
  motif: unknown;
  preuve?: unknown;
  /** L'origine affichée à la personne : si elle a changé depuis, rien n'est écrit. */
  attendue?: unknown;
  /** Nombre d'écritures vues dans l'historique de la commande : une confirmation, qui garde la même valeur, se voit ainsi. */
  ecrituresVues?: unknown;
  adminId: string;
  maintenant: Date;
}): Promise<ResultatOrigine> {
  if (!estOrigine(e.origine)) return refus("origine_inconnue");
  const origine = e.origine;
  const motif = propre(e.motif, 300);
  if (!motif) return refus("motif");
  const vente = await lireVente(e.factureId);
  if (typeof vente === "string") return refus(vente);
  const preuve = propre(e.preuve, 500);
  return prisma.$transaction(async (tx) => {
    await verrouOrigine(tx, vente.cle);
    // Relues SOUS le verrou : une autre correction a pu passer entre-temps.
    const lignes = await tx.venteOrigine.findMany({
      where: { factureId: { in: vente.commandeIds } },
      select: { factureId: true, origine: true },
    });
    if (lignes.length === 0) return refus("non_posee");
    if (e.attendue !== undefined && lignes.some((l) => l.origine !== e.attendue))
      return refus("modifiee");
    if (e.ecrituresVues !== undefined) {
      const ecritures = await tx.challengeHistorique.findMany({
        where: { objetType: OBJET_HISTORIQUE_ORIGINE, objetId: { in: vente.commandeIds } },
        select: { id: true },
      });
      if (ecritures.length !== e.ecrituresVues) return refus("modifiee");
    }
    if (
      lignes.every((l) => l.origine === origine) &&
      !(await seulementReprises(
        tx,
        lignes.map((l) => l.factureId),
      ))
    )
      return refus("inchangee");
    if (origine === "trouvee_par_apporteur" && !vente.journee && !preuve) return refus("preuve");
    // Rendre une vente à l'apporteur est toujours permis : une erreur ne lui fait jamais perdre une prime due.
    if (!compteAuxChallenges(origine) && (await venteFigee(tx, vente)))
      return refus("periode_constatee");
    // Une ligne restée sur une autre facture de la commande suit : une commande n'a qu'une origine.
    for (const factureId of new Set([...vente.factureIds, ...lignes.map((l) => l.factureId)])) {
      const avant = lignes.find((l) => l.factureId === factureId)?.origine ?? null;
      const champs = { origine, motif, poseePar: e.adminId, poseeLe: e.maintenant };
      await tx.venteOrigine.upsert({
        where: { factureId },
        create: { factureId, preuve, ...champs },
        update: { ...champs, ...(preuve ? { preuve } : {}) },
      });
      await tx.challengeHistorique.create({
        data: historique(factureId, avant, origine, e.adminId, "correction"),
      });
    }
    return { ok: true };
  }, DELAIS);
}

/** Vrai si aucune personne n'a encore posé ni corrigé ces lignes : seule la reprise les a écrites. */
async function seulementReprises(tx: Tx, factureIds: readonly string[]): Promise<boolean> {
  const ecritures = await tx.challengeHistorique.findMany({
    where: { objetType: OBJET_HISTORIQUE_ORIGINE, objetId: { in: [...factureIds] } },
    select: { motif: true },
  });
  return ecritures.length > 0 && ecritures.every((h) => h.motif === "reprise");
}

/** Une ligne d'historique : identifiants et champ changé, motif pris dans la liste fermée. */
export function historique(
  factureId: string,
  avant: string | null,
  apres: OrigineVente,
  auteur: string,
  evenement: EvenementOrigine,
) {
  return {
    objetType: OBJET_HISTORIQUE_ORIGINE,
    objetId: factureId,
    ...(avant ? { avant: { origine: avant } } : {}),
    apres: { origine: apres },
    auteur,
    motif: evenement,
  };
}
