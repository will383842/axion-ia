/**
 * ANALYSE UNIQUE des fichiers reçus avant une date : volume des candidatures (CV, photos, vidéos),
 * pièces des messages de contact, pièces enregistrées des apporteurs et des formateurs.
 *
 * Elle n'efface, ne déplace et ne modifie aucun fichier : elle écrit une ligne de journal par
 * fichier (sain, infecté, à revoir). Reprenable : un fichier qui a son verdict n'est plus relu.
 * Lente et bornée : un fichier à la fois, un nombre et une durée limités par passage.
 * Interrupteur : `ANALYSE_ANCIENS_FICHIERS_ENABLED=true` (worker), éteint par défaut.
 *
 * Sans `server-only` : elle tourne dans le worker.
 */
import { readdir, stat } from "node:fs/promises";
import { dirname, join, relative, sep } from "node:path";

import { prisma } from "@/lib/prisma";
import { fluxTelechargementR2 } from "@/lib/r2-storage";
import {
  analyserFlux,
  analyserOctets,
  limiteAnalyseOctets,
  versionAntivirus,
  type SourceFichier,
  type VerdictAntivirus,
} from "@/server/careers/clamav";
import { analyserFichierStocke, getCvStorageBasePath } from "@/server/careers/cv-storage";

import { ACTION_CONTROLE_INFECTE, type CibleFichier } from "./fichiers-a-controler";
import {
  ACTION_ANALYSE_DEBUT,
  ACTION_ANALYSE_INFECTE,
  ACTION_ANALYSE_PASSAGE,
  ACTION_ANALYSE_REVOIR,
  ACTION_ANALYSE_SAIN,
  CIBLE_FICHIER,
  CIBLE_PIECE_MESSAGE,
  idFichier,
  LISTE_MAX,
} from "./marques-analyse";
import { lireOctets } from "./reprise-fichiers-a-controler";

const PAR_PASSAGE = 100;
const DUREE_PASSAGE_MS = 5 * 60_000;
const PAUSE_MS = 500;
const DELAI_ANTIVIRUS_MS = 120_000;
/** Sans verdict après ce nombre d'essais : le fichier reste « à revoir ». */
const ESSAIS_MAX = 3;
const MUETS_DE_SUITE = 3;

export function analyseActive(): boolean {
  return process.env.ANALYSE_ANCIENS_FICHIERS_ENABLED === "true";
}

interface Dossier {
  readonly type: string;
  readonly id: string;
}

interface Fichier {
  readonly cible: string;
  readonly id: string;
  readonly nature: string;
  /** Taille connue d'avance (volume seulement). */
  readonly taille?: number;
  readonly analyser: (source: SourceFichier) => Promise<VerdictAntivirus | null>;
  readonly dossier?: () => Promise<Dossier | null>;
}

/** Le dossier auquel un fichier du volume appartient, pour le retrouver en console. */
async function dossierDe(racine: string, chemin: string): Promise<Dossier | null> {
  const parties = relative(racine, chemin).split(sep);
  if (parties[0] === "videos" && parties[1]) return { type: "JobApplication", id: parties[1] };
  // Le dossier qui contient le fichier, entier : deux photos d'équipe partagent le premier niveau.
  const repertoire = `${sep}${dirname(relative(racine, chemin))}${sep}`;
  const c = await prisma.jobApplication.findFirst({
    where: {
      OR: [
        { cvStoragePath: { contains: repertoire } },
        { photoStoragePath: { contains: repertoire } },
      ],
    },
    select: { id: true },
  });
  if (c) return { type: "JobApplication", id: c.id };
  const avis = await prisma.customerReview.findFirst({
    where: { photoStoragePath: { contains: repertoire } },
    select: { id: true },
  });
  if (avis) return { type: "customer_review", id: avis.id };
  const collaborateur = await prisma.collaboratorReview.findFirst({
    where: { photoStoragePath: { contains: repertoire } },
    select: { id: true },
  });
  if (collaborateur) return { type: "collaborator_review", id: collaborateur.id };
  const membre = await prisma.teamMember.findFirst({
    where: { photoStoragePath: { contains: repertoire } },
    select: { id: true },
  });
  return membre ? { type: "TeamMember", id: membre.id } : null;
}

const SOURCE_VOLUME = "dossier des candidatures";

/** `null` : le dossier ne se lit pas, ou il est vide alors que des CV sont enregistrés. */
async function fichiersDuVolume(avant: Date): Promise<Fichier[] | null> {
  const racine = getCvStorageBasePath();
  const entrees = await readdir(racine, { recursive: true, withFileTypes: true }).catch(() => null);
  if (!entrees) return null;
  if (!entrees.some((e) => e.isFile())) {
    const attendus = await prisma.jobApplication.count({
      where: { cvStoragePath: { not: null }, submittedAt: { lte: avant } },
    });
    if (attendus > 0) return null;
  }
  const sortie: Fichier[] = [];
  for (const e of entrees) {
    if (!e.isFile() || e.name.endsWith(".part")) continue;
    const chemin = join(e.parentPath, e.name);
    const s = await stat(chemin).catch(() => null);
    if (!s || s.mtime > avant) continue;
    sortie.push({
      cible: CIBLE_FICHIER,
      id: idFichier(racine, chemin),
      nature: relative(racine, chemin).startsWith(`videos${sep}`) ? "vidéo" : "CV ou photo",
      taille: s.size,
      analyser: (source) => analyserFichierStocke(chemin, DELAI_ANTIVIRUS_MS, source),
      dossier: () => dossierDe(racine, chemin),
    });
  }
  return sortie;
}

async function piecesDeMessage(avant: Date): Promise<Fichier[]> {
  const lignes = await prisma.submissionAttachment.findMany({
    where: { statut: "recue", createdAt: { lte: avant } },
    select: { id: true, cleStockage: true, submissionId: true },
  });
  return lignes.map((l) => ({
    cible: CIBLE_PIECE_MESSAGE,
    id: l.id,
    nature: "pièce jointe d'un message",
    analyser: async (source) => {
      const flux = await fluxTelechargementR2(l.cleStockage).catch(() => null);
      return flux
        ? analyserFlux(flux as unknown as AsyncIterable<Uint8Array>, DELAI_ANTIVIRUS_MS, source)
        : null;
    },
    dossier: async () => ({ type: "Submission", id: l.submissionId }),
  }));
}

/** La fiche d'où s'ouvre une pièce enregistrée en base. */
async function dossierDePiece(cible: CibleFichier, id: string): Promise<Dossier | null> {
  switch (cible) {
    case "PieceApporteur": {
      const l = await prisma.pieceApporteur.findUnique({
        where: { id },
        select: { apporteurId: true },
      });
      return l ? { type: "Apporteur", id: l.apporteurId } : null;
    }
    case "ApporteurChangementIbanRib":
      return { type: "ChangementDeCompte", id };
    case "ApporteurFactureRecue": {
      const l = await prisma.apporteurFactureRecue.findUnique({
        where: { id },
        select: { apporteurId: true },
      });
      return l ? { type: "Apporteur", id: l.apporteurId } : null;
    }
    case "TrainerDocument": {
      const l = await prisma.trainerDocument.findUnique({
        where: { id },
        select: { trainerId: true },
      });
      return l ? { type: "Formateur", id: l.trainerId } : null;
    }
    case "OpcoSuiviMessage": {
      const l = await prisma.opcoSuiviMessage.findUnique({
        where: { id },
        select: { suivi: { select: { dossier: { select: { trainingSessionId: true } } } } },
      });
      const session = l?.suivi.dossier.trainingSessionId;
      return session ? { type: "Financement", id: session } : null;
    }
  }
}

/** Les pièces que la console bloque déjà par une marque au journal. */
async function piecesEnregistrees(): Promise<Fichier[]> {
  const listes: ReadonlyArray<[CibleFichier, string, string[]]> = [
    [
      "PieceApporteur",
      "pièce d'apporteur",
      (await prisma.pieceApporteurContenu.findMany({ select: { pieceId: true } })).map(
        (l) => l.pieceId,
      ),
    ],
    [
      "ApporteurChangementIbanRib",
      "RIB d'un changement de compte",
      (
        await prisma.apporteurChangementIbanRib.findMany({
          where: { octets: { not: null } },
          select: { demandeId: true },
        })
      ).map((l) => l.demandeId),
    ],
    [
      "ApporteurFactureRecue",
      "facture reçue",
      (
        await prisma.apporteurFactureRecue.findMany({
          where: { cleR2: { not: null } },
          select: { id: true },
        })
      ).map((l) => l.id),
    ],
    [
      "TrainerDocument",
      "pièce de formateur",
      (await prisma.trainerDocumentContenu.findMany({ select: { trainerDocumentId: true } })).map(
        (l) => l.trainerDocumentId,
      ),
    ],
    [
      "OpcoSuiviMessage",
      "accord de financement",
      (
        await prisma.opcoSuiviMessage.findMany({
          where: { reponduLe: { not: null } },
          select: { id: true },
        })
      ).map((l) => l.id),
    ],
  ];
  return listes.flatMap(([cible, nature, ids]) =>
    ids.map((id) => ({
      cible,
      id,
      nature,
      analyser: async (source: SourceFichier) => {
        const octets = await lireOctets(cible, id);
        return octets ? analyserOctets(octets, DELAI_ANTIVIRUS_MS, source) : null;
      },
      dossier: () => dossierDePiece(cible, id),
    })),
  );
}

const ACTIONS_VERDICT = [ACTION_ANALYSE_SAIN, ACTION_ANALYSE_INFECTE, ACTION_ANALYSE_REVOIR];

/** Un fichier sans verdict : sa nature, la raison et son dossier, jamais son nom. */
export interface ARevoir {
  readonly nature: string;
  readonly raison: string;
  readonly dossier: Dossier | null;
}

interface Etat {
  note?: ARevoir;
  essais: number;
  clos: "sain" | "infecte" | "revoir" | null;
}

async function etatsNotes(): Promise<Map<string, Etat>> {
  const lignes = await prisma.activityLog.findMany({
    where: { action: { in: ACTIONS_VERDICT } },
    select: { targetType: true, targetId: true, action: true, changes: true },
  });
  const etats = new Map<string, Etat>();
  for (const l of lignes) {
    const cle = `${l.targetType}:${l.targetId}`;
    const e = etats.get(cle) ?? { essais: 0, clos: null };
    if (l.action === ACTION_ANALYSE_INFECTE) e.clos = "infecte";
    else if (l.action === ACTION_ANALYSE_SAIN) e.clos = e.clos === "infecte" ? "infecte" : "sain";
    else {
      e.essais += 1;
      const c = (l.changes ?? {}) as Partial<ARevoir> & { definitif?: boolean };
      e.note = {
        nature: c.nature ?? "fichier",
        raison: c.raison ?? "sans réponse",
        dossier: c.dossier ?? null,
      };
      const definitif = c.definitif === true;
      if (!e.clos && (definitif || e.essais >= ESSAIS_MAX)) e.clos = "revoir";
    }
    etats.set(cle, e);
  }
  return etats;
}

export interface BilanAnalyse {
  /** Fichiers passés à l'antivirus au moins une fois. */
  readonly analyses: number;
  readonly sains: number;
  readonly infectes: number;
  readonly aRevoir: number;
  /** Au plus `LISTE_MAX` ; le compte ci-dessus reste entier. */
  readonly aRevoirListe: ReadonlyArray<ARevoir>;
}

/** Le compte rendu cumulé, lu dans le journal. */
export async function lireBilanAnalyse(): Promise<BilanAnalyse> {
  const etats = [...(await etatsNotes()).values()];
  const sains = etats.filter((e) => e.clos === "sain").length;
  const infectes = etats.filter((e) => e.clos === "infecte").length;
  const aRevoirListe = etats
    .filter((e) => e.clos !== "sain" && e.clos !== "infecte")
    .flatMap((e) => (e.note ? [e.note] : []))
    .slice(0, LISTE_MAX);
  return {
    analyses: etats.length,
    sains,
    infectes,
    aRevoir: etats.length - sains - infectes,
    aRevoirListe,
  };
}

/** La date qui sépare les « anciens » fichiers : posée une fois, au premier passage. */
async function dateDeDebut(): Promise<Date> {
  const l = await prisma.activityLog.findFirst({
    where: { action: ACTION_ANALYSE_DEBUT },
    orderBy: { createdAt: "asc" },
    select: { createdAt: true },
  });
  if (l) return l.createdAt;
  const creee = await prisma.activityLog.create({
    data: { adminUserId: null, action: ACTION_ANALYSE_DEBUT },
    select: { createdAt: true },
  });
  return creee.createdAt;
}

async function noter(
  f: Fichier,
  action: string,
  details: Record<string, unknown> = {},
): Promise<void> {
  const dossier = action === ACTION_ANALYSE_SAIN ? null : await f.dossier?.().catch(() => null);
  await prisma.activityLog.create({
    data: {
      adminUserId: null,
      action,
      targetType: f.cible,
      targetId: f.id,
      changes: {
        nature: f.nature,
        ...details,
        ...(dossier ? { dossier: { type: dossier.type, id: dossier.id } } : {}),
      },
    },
  });
}

export interface Passage {
  readonly traites: number;
  readonly restants: number;
  /** Fichiers connus dont le contenu n'a pas pu être lu (stockage en panne, fichier absent). */
  readonly nonLus: number;
  /** Sources entières qui n'ont pas pu être lues : leurs fichiers ne sont pas dans `restants`. */
  readonly illisibles: string[];
}

export type DernierPassage = Omit<Passage, "traites"> & { readonly le: Date };

export async function lireDernierPassage(): Promise<DernierPassage | null> {
  const l = await prisma.activityLog.findFirst({
    where: { action: ACTION_ANALYSE_PASSAGE },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true, changes: true },
  });
  if (!l) return null;
  const c = (l.changes ?? {}) as Partial<Passage>;
  return {
    le: l.createdAt,
    restants: c.restants ?? 0,
    nonLus: c.nonLus ?? 0,
    illisibles: c.illisibles ?? [],
  };
}

/** `null` : interrupteur éteint ou antivirus sans réponse ; rien n'est noté. */
export async function passerAnalyseAnciens({
  maximum = PAR_PASSAGE,
  dureeMs = DUREE_PASSAGE_MS,
  pauseMs = PAUSE_MS,
}: { maximum?: number; dureeMs?: number; pauseMs?: number } = {}): Promise<Passage | null> {
  if (!analyseActive()) return null;
  if (!(await versionAntivirus())) return null;

  const debut = await dateDeDebut();
  const etats = await etatsNotes();
  const illisibles: string[] = [];
  const lire = async (nom: string, source: () => Promise<Fichier[] | null>) => {
    const fichiers = await source().catch(() => null);
    if (!fichiers) illisibles.push(nom);
    return fichiers ?? [];
  };
  const attente = [
    ...(await lire(SOURCE_VOLUME, () => fichiersDuVolume(debut))),
    ...(await lire("pièces jointes des messages", () => piecesDeMessage(debut))),
    ...(await lire("pièces enregistrées en base", piecesEnregistrees)),
  ].filter((f) => !etats.get(`${f.cible}:${f.id}`)?.clos);
  // Jamais essayés d'abord : un fichier sans verdict ne retient pas les autres.
  const essais = (f: Fichier) => etats.get(`${f.cible}:${f.id}`)?.essais ?? 0;
  attente.sort((a, b) => essais(a) - essais(b));

  const fin = Date.now() + dureeMs;
  let traites = 0;
  let muets = 0;
  let nonLus = 0;
  for (const f of attente) {
    if (traites >= maximum || muets >= MUETS_DE_SUITE || Date.now() >= fin) break;
    let verdict: VerdictAntivirus | null;
    try {
      verdict = await f.analyser({ circuit: `fichier ancien, ${f.nature}`, conserve: true });
    } catch {
      verdict = { issue: "indisponible", raison: "lecture : erreur" };
    }
    // Contenu illisible : aucun verdict, mais le passage le compte.
    if (!verdict) {
      nonLus += 1;
      continue;
    }
    traites += 1;
    // Seul un verdict rendu prouve que l'antivirus répond : lui seul remet le compte à zéro.
    if (verdict.issue !== "indisponible") muets = 0;
    if (verdict.issue === "infecte") {
      await noter(f, ACTION_ANALYSE_INFECTE);
      if (f.cible !== CIBLE_FICHIER && f.cible !== CIBLE_PIECE_MESSAGE) {
        await prisma.activityLog.create({
          data: {
            adminUserId: null,
            action: ACTION_CONTROLE_INFECTE,
            targetType: f.cible,
            targetId: f.id,
          },
        });
      }
    } else if (verdict.issue === "sain") {
      if (f.taille !== undefined && f.taille > limiteAnalyseOctets()) {
        await noter(f, ACTION_ANALYSE_REVOIR, { raison: "trop gros", definitif: true });
      } else {
        await noter(f, ACTION_ANALYSE_SAIN);
      }
    } else if (/size limit exceeded/i.test(verdict.raison)) {
      await noter(f, ACTION_ANALYSE_REVOIR, { raison: "trop gros", definitif: true });
    } else {
      muets += 1;
      await noter(f, ACTION_ANALYSE_REVOIR, { raison: "sans réponse" });
    }
    if (pauseMs > 0) await new Promise((r) => setTimeout(r, pauseMs));
  }
  const bilan = { restants: attente.length - traites, nonLus, illisibles };
  await prisma.activityLog.create({
    data: { adminUserId: null, action: ACTION_ANALYSE_PASSAGE, changes: bilan },
  });
  return { traites, ...bilan };
}
