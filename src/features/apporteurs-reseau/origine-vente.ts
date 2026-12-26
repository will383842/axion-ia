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
import { prisma } from "@/lib/prisma";

import { niveauDe } from "./challenge-paliers";
import { challengeConstatable, finEffective, jourParisDe, lendemainDe } from "./challenge-regles";
import { ACTIVITE_PRIME_CHALLENGE } from "./prime-challenge";

export const ORIGINES_VENTE = ["trouvee_par_apporteur", "trouvee_par_axion"] as const;
export type OrigineVente = (typeof ORIGINES_VENTE)[number];

export const estOrigine = (v: unknown): v is OrigineVente =>
  (ORIGINES_VENTE as readonly unknown[]).includes(v);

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
  | "periode_constatee";

export type ResultatOrigine = { ok: true } | { ok: false; code: CodeErreurOrigine };

const refus = (code: CodeErreurOrigine): ResultatOrigine => ({ ok: false, code });

/** Ce qui compte pour un challenge : pas de ligne, ou « trouvée par l'apporteur ». Toute autre valeur : non. */
export const compteAuxChallenges = (origine: string | null | undefined): boolean =>
  origine == null || origine === "trouvee_par_apporteur";

/**
 * Parmi ces factures, celles dont la COMMANDE porte une origine qui ne compte pas : une ligne posée
 * sur n'importe quelle facture du même devis vaut pour la commande.
 */
export async function facturesEcarteesParOrigine(
  factureIds: readonly string[],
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
  const ecartees = new Set(
    origines.filter((o) => !compteAuxChallenges(o.origine)).map((o) => o.factureId),
  );
  if (ecartees.size === 0) return ecartees;
  const devisEcartes = new Set(
    soeurs.filter((f) => ecartees.has(f.id)).map((f) => f.devisId as string),
  );
  return new Set([
    ...factureIds.filter((id) => ecartees.has(id)),
    ...lues.filter((f) => f.devisId && devisEcartes.has(f.devisId)).map((f) => f.id),
  ]);
}

/** Les Journées lues, sans celles que l'origine écarte. La facture qui porte la commission fait foi. */
export async function sansVentesAxion<T extends { factureId: string; factureCleId?: string }>(
  lues: readonly T[],
): Promise<T[]> {
  const cle = (l: T) => l.factureCleId ?? l.factureId;
  const ecartees = await facturesEcarteesParOrigine(lues.map(cle));
  return lues.filter((l) => !ecartees.has(cle(l)));
}

interface Vente {
  /** Factures de la même commande qui portent une commission de l'apporteur. */
  factureIds: string[];
  apporteurIds: string[];
  /** Jours d'émission (Paris) des factures de la commande. */
  jours: string[];
  journee: boolean;
}

/** La commande derrière une facture à commission, ou le refus. */
async function lireVente(factureId: string): Promise<Vente | CodeErreurOrigine> {
  const facture = await prisma.factureFormation.findUnique({
    where: { id: factureId },
    select: { id: true, devisId: true, emiseAt: true },
  });
  if (!facture) return "facture_inconnue";
  const commande = facture.devisId
    ? await prisma.factureFormation.findMany({
        where: { devisId: facture.devisId },
        select: { id: true, emiseAt: true },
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
    factureIds: [...new Set(commissions.map((c) => c.factureId))],
    apporteurIds: [...new Set(commissions.map((c) => c.apporteurId))],
    jours: commande.filter((f) => f.emiseAt).map((f) => jourParisDe(f.emiseAt!)),
    journee: devis?.journeeIa === true,
  };
}

/**
 * La période d'un challenge qui couvre la vente est-elle déjà constatée (finie, ou une prime de cet
 * apporteur existe) ? Alors l'origine ne change plus.
 */
export async function periodeConstatee(
  jours: readonly string[],
  apporteurIds: readonly string[],
  maintenant: Date,
): Promise<boolean> {
  const aujourdhui = jourParisDe(maintenant);
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const challenges = await prisma.challengeApporteur.findMany({
    where: { statut: { in: ["publie", "archive"] } },
    select: {
      id: true,
      statut: true,
      archiveAt: true,
      debutLe: true,
      finLe: true,
      niveau: true,
    },
  });
  const couvrants = challenges.filter((c) => {
    const base = {
      debutLe: iso(c.debutLe),
      finLe: iso(c.finLe),
      statut: c.statut,
      archiveJour: c.archiveAt ? jourParisDe(c.archiveAt) : null,
    };
    // Un challenge de présentation ne compte aucune Journée : il ne fige pas l'origine.
    if (niveauDe(c) === "cooptation" || !challengeConstatable(base)) return false;
    const fin = finEffective(base);
    return jours.some((j) => j >= base.debutLe && j <= fin);
  });
  const finie = couvrants.some((c) => {
    const fin = finEffective({
      debutLe: iso(c.debutLe),
      finLe: iso(c.finLe),
      statut: c.statut,
      archiveJour: c.archiveAt ? jourParisDe(c.archiveAt) : null,
    });
    return aujourdhui >= lendemainDe(fin);
  });
  if (finie) return true;
  if (couvrants.length === 0) return false;
  const primes = await prisma.challengePrime.findMany({
    where: {
      challengeId: { in: couvrants.map((c) => c.id) },
      apporteurId: { in: [...apporteurIds] },
    },
    select: { id: true },
  });
  return primes.length > 0;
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
  // Sans ligne la vente compte déjà : ne la retirer d'une période constatée en aucun cas.
  if (
    !compteAuxChallenges(origine) &&
    (await periodeConstatee(vente.jours, vente.apporteurIds, e.maintenant))
  )
    return refus("periode_constatee");
  const deja = await prisma.venteOrigine.findMany({
    where: { factureId: { in: vente.factureIds } },
    select: { factureId: true },
  });
  if (deja.length > 0) return refus("deja_posee");
  try {
    await prisma.$transaction(async (tx) => {
      for (const factureId of vente.factureIds) {
        await tx.venteOrigine.create({
          data: { factureId, origine, preuve, poseePar: e.adminId, poseeLe: e.maintenant },
        });
        await tx.challengeHistorique.create({
          data: historique(factureId, null, origine, e.adminId, "pose"),
        });
      }
    });
  } catch (err) {
    if ((err as { code?: unknown } | null)?.code === "P2002") return refus("deja_posee");
    throw err;
  }
  return { ok: true };
}

/** Corrige une origine posée. Motif obligatoire ; refusée si la période est constatée. */
export async function corrigerOrigineVente(e: {
  factureId: string;
  origine: unknown;
  motif: unknown;
  preuve?: unknown;
  adminId: string;
  maintenant: Date;
}): Promise<ResultatOrigine> {
  if (!estOrigine(e.origine)) return refus("origine_inconnue");
  const origine = e.origine;
  const motif = propre(e.motif, 300);
  if (!motif) return refus("motif");
  const vente = await lireVente(e.factureId);
  if (typeof vente === "string") return refus(vente);
  const lignes = await prisma.venteOrigine.findMany({
    where: { factureId: { in: vente.factureIds } },
    select: { factureId: true, origine: true },
  });
  if (lignes.length === 0) return refus("non_posee");
  if (lignes.length === vente.factureIds.length && lignes.every((l) => l.origine === origine))
    return refus("inchangee");
  const preuve = propre(e.preuve, 500);
  if (origine === "trouvee_par_apporteur" && !vente.journee && !preuve) return refus("preuve");
  if (await periodeConstatee(vente.jours, vente.apporteurIds, e.maintenant))
    return refus("periode_constatee");
  await prisma.$transaction(async (tx) => {
    for (const factureId of vente.factureIds) {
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
  });
  return { ok: true };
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
