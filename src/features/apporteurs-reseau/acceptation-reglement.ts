/**
 * Challenges d'apporteurs — accepter le règlement avant le versement d'une prime (lot 5-E1).
 *
 * L'acceptation n'est demandée QUE si le challenge publié le dit (`acceptationRequise`) et que
 * `APPORTEUR_CHALLENGES_PALIERS_ENABLED` est allumé. Sans cela, rien n'est lu ni refusé : une prime
 * promise sans acceptation n'est jamais retenue pour ce motif.
 *
 * La preuve (version et empreinte du règlement) est en ajout seul : jamais modifiée ni supprimée.
 */
import { prisma } from "@/lib/prisma";

import { accordDuReglement, jourParisDe } from "./challenge-regles";
import { lireReglementChallenge } from "./challenge-donnees";
import { periodeDeLaPersonne } from "./challenge-periode-personne";
import { challengesPaliersActifs } from "./interrupteur-challenges-paliers";

export interface ChallengeAccepte {
  id: string;
  acceptationRequise?: boolean | null;
  version?: number | null;
  /** Le texte publié : sans demande écrite, l'absence d'accord n'est jamais opposée. */
  reglement: string;
}

/** Une ligne enregistrée : le jour où cette personne a accepté cette version. */
export type AcceptationLue = { accepteLe: Date } | null;

const versionDe = (c: ChallengeAccepte): number => c.version ?? 1;

export function acceptationDemandee(c: ChallengeAccepte): boolean {
  return (
    challengesPaliersActifs() &&
    c.acceptationRequise === true &&
    accordDuReglement(c.reglement) === "demande"
  );
}

async function lireAcceptation(c: ChallengeAccepte, apporteurId: string): Promise<AcceptationLue> {
  return prisma.challengeAcceptation.findFirst({
    // Un règlement publié ne change jamais au détriment des apporteurs : un accord déjà donné reste valable.
    where: { challengeId: c.id, apporteurId, versionReglement: { lte: versionDe(c) } },
    orderBy: { versionReglement: "desc" },
    select: { accepteLe: true },
  });
}

/** Vrai si la prime peut être validée au regard de l'acceptation. Aucune lecture si rien n'est demandé. */
export async function acceptationSuffisante(
  c: ChallengeAccepte,
  apporteurId: string,
): Promise<boolean> {
  if (!acceptationDemandee(c)) return true;
  return (await lireAcceptation(c, apporteurId)) !== null;
}

export type EtatAcceptation =
  { demandee: false } | { demandee: true; accepteLe: Date | null; empreinte: string };

/** Pour la page du règlement d'UN challenge déjà reconnu lisible. */
export async function etatAcceptation(
  challengeId: string,
  apporteurId: string,
): Promise<EtatAcceptation> {
  if (!challengesPaliersActifs()) return { demandee: false };
  const c = await prisma.challengeApporteur.findUnique({
    where: { id: challengeId },
    select: {
      id: true,
      acceptationRequise: true,
      version: true,
      reglement: true,
      reglementSha256: true,
    },
  });
  if (!c || !acceptationDemandee(c)) return { demandee: false };
  const a = await lireAcceptation(c, apporteurId);
  return { demandee: true, accepteLe: a?.accepteLe ?? null, empreinte: c.reglementSha256 ?? "" };
}

/** Console : ceux, parmi ces apporteurs, qui n'ont pas encore donné l'accord que le règlement demande. */
export async function accordsManquants(
  challengeId: string,
  apporteurIds: ReadonlyArray<string>,
): Promise<Set<string>> {
  if (!challengesPaliersActifs() || apporteurIds.length === 0) return new Set();
  const c = await prisma.challengeApporteur.findUnique({
    where: { id: challengeId },
    select: { id: true, acceptationRequise: true, version: true, reglement: true },
  });
  if (!c || !acceptationDemandee(c)) return new Set();
  const donnes = await prisma.challengeAcceptation.findMany({
    where: {
      challengeId,
      apporteurId: { in: [...apporteurIds] },
      versionReglement: { lte: versionDe(c) },
    },
    select: { apporteurId: true },
  });
  const oui = new Set(donnes.map((a) => a.apporteurId));
  return new Set(apporteurIds.filter((a) => !oui.has(a)));
}

/**
 * Les challenges dont CET apporteur doit encore accepter le règlement : ceux en cours ou annoncés,
 * et ceux passés pour lesquels une prime à lui attend. Ne lit que ses propres lignes.
 * Réservé : jamais sans période à lui, sauf si une prime à lui y attend.
 */
export async function reglementsAAccepter(
  apporteurId: string,
  aujourdhui: string = jourParisDe(new Date()),
): Promise<{ id: string; titre: string }[]> {
  if (!challengesPaliersActifs()) return [];
  const candidats = await prisma.challengeApporteur.findMany({
    where: {
      acceptationRequise: true,
      statut: { in: ["publie", "archive"] },
      publieAt: { not: null },
    },
    orderBy: { debutLe: "desc" },
    select: {
      id: true,
      version: true,
      acceptationRequise: true,
      reglement: true,
      finLe: true,
      paiementJusquAu: true,
      suspenduLe: true,
      reserveApresId: true,
    },
    take: 100,
  });
  if (candidats.length === 0) return [];
  const [acceptations, primes] = await Promise.all([
    prisma.challengeAcceptation.findMany({
      where: { apporteurId, challengeId: { in: candidats.map((c) => c.id) } },
      select: { challengeId: true },
    }),
    prisma.challengePrime.findMany({
      where: {
        apporteurId,
        statut: { in: ["a_valider", "validee"] },
        challengeId: { in: candidats.map((c) => c.id) },
      },
      select: { challengeId: true },
    }),
  ]);
  const acceptes = new Set(acceptations.map((a) => a.challengeId));
  const enAttente = new Set(primes.map((p) => p.challengeId));
  const liste: { id: string; titre: string }[] = [];
  for (const c of candidats) {
    if (!acceptationDemandee(c) || acceptes.has(c.id)) continue;
    // Demandé jusqu'à la date limite de paiement du client, puis à celui qui a une prime ou un complément.
    const jusquAu = (c.paiementJusquAu ?? c.finLe).toISOString().slice(0, 10);
    // Suspendu : demandé seulement à celui dont une prime attend.
    if ((jusquAu < aujourdhui || c.suspenduLe) && !enAttente.has(c.id)) continue;
    if (c.reserveApresId && !enAttente.has(c.id)) {
      if (!(await periodeDeLaPersonne(c.id, apporteurId))) continue;
    }
    // Même règle de lecture que la page : jamais un challenge pas encore annoncé ou jamais en vigueur.
    const vue = await lireReglementChallenge(c.id, aujourdhui);
    if (vue) liste.push({ id: c.id, titre: vue.titre });
  }
  return liste;
}

export type ResultatAcceptation = { ok: true } | { ok: false; code: "indisponible" | "change" };

/**
 * Un accord reçu par e-mail, saisi en console (contrat fini : le lien de l'espace n'ouvre plus). L'appelant a
 * déjà vérifié le rôle. L'e-mail reste archivé dans la boîte ; la ligne garde qui l'a saisi.
 */
export async function enregistrerAccordRecu(e: {
  challengeId: string;
  apporteurId: string;
  adminId: string;
}): Promise<
  | { ok: true; ajoute: boolean }
  | { ok: false; code: Extract<ResultatAcceptation, { ok: false }>["code"] }
> {
  const c = await prisma.challengeApporteur.findUnique({
    where: { id: e.challengeId },
    select: {
      id: true,
      acceptationRequise: true,
      version: true,
      reglement: true,
      reglementSha256: true,
    },
  });
  if (!c || !acceptationDemandee(c) || !c.reglementSha256)
    return { ok: false, code: "indisponible" };
  if (await lireAcceptation(c, e.apporteurId)) return { ok: true, ajoute: false };
  try {
    await prisma.challengeAcceptation.create({
      data: {
        challengeId: c.id,
        apporteurId: e.apporteurId,
        versionReglement: versionDe(c),
        empreinteSha256: c.reglementSha256,
        canal: "courriel_archive",
        saisiePar: e.adminId,
      },
      select: { id: true },
    });
  } catch (err) {
    if ((err as { code?: unknown } | null)?.code !== "P2002") throw err;
    return { ok: true, ajoute: false };
  }
  return { ok: true, ajoute: true };
}

/**
 * Enregistre l'acceptation de CET apporteur (déjà identifié par son lien) au clic. Idempotent : un
 * second clic ne réécrit rien.
 */
export async function accepterReglement(e: {
  challengeId: string;
  apporteurId: string;
  ipHash: string | null;
  /** L'empreinte du règlement de la page lue : un autre texte depuis, et rien n'est enregistré. */
  empreinte: string;
}): Promise<ResultatAcceptation> {
  const indisponible = { ok: false, code: "indisponible" } as const;
  if (!challengesPaliersActifs()) return indisponible;
  if (!(await lireReglementChallenge(e.challengeId, jourParisDe(new Date())))) return indisponible;
  const c = await prisma.challengeApporteur.findUnique({
    where: { id: e.challengeId },
    select: {
      id: true,
      acceptationRequise: true,
      version: true,
      reglement: true,
      reglementSha256: true,
    },
  });
  if (!c || !acceptationDemandee(c) || !c.reglementSha256) return indisponible;
  if (await lireAcceptation(c, e.apporteurId)) return { ok: true };
  if (e.empreinte !== c.reglementSha256) return { ok: false, code: "change" };
  try {
    await prisma.challengeAcceptation.create({
      data: {
        challengeId: c.id,
        apporteurId: e.apporteurId,
        versionReglement: versionDe(c),
        empreinteSha256: c.reglementSha256,
        canal: "espace_clic",
        ipHash: e.ipHash,
      },
      select: { id: true },
    });
  } catch (err) {
    // Deux clics en même temps : l'unicité en base garde une seule preuve.
    if ((err as { code?: unknown } | null)?.code !== "P2002") throw err;
  }
  return { ok: true };
}
