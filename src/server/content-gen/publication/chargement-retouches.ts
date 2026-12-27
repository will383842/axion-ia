/**
 * Chargement des retouches avant le « Rattrapage » (fiches approuvées jamais publiées).
 *
 * Remplace, en base, le texte en attente d'une fiche approuvée non publiée. RIEN n'est publié ni enfilé :
 * on n'écrit que dans `ContentGenJob.outputJsonRaw` (le contenu que le rattrapage publiera ensuite) ou, pour
 * un écartement, dans `ReviewQueue.status` / `reviewNotes`. Jamais de suppression.
 *
 * Module SANS « use server » (la Server Action est dans `actions/content-gen/chargement-retouches.ts`).
 *
 * Sûreté :
 *  - toute entrée est vérifiée d'abord (`apercevoir`) : fiche existante, `approved`, non promue, aucun
 *    Article pour son job. Une entrée en défaut est REFUSÉE seule, sans toucher les autres ;
 *  - `status` et `reviewedAt` ne sont jamais modifiés par une retouche (le rattrapage garde son délai de grâce) ;
 *    un écartement, lui, renseigne `reviewedAt` et `reviewedBy` (la fiche sort du rattrapage) ;
 *  - idempotent : rejouer une retouche réécrit les mêmes valeurs ; rejouer un écartement ne change rien ;
 *  - fiche verrouillée (FOR UPDATE) pendant la revérification et l'écriture ;
 *  - le journal reçoit l'identifiant seulement, jamais le texte.
 */
import { z, ZodError } from "zod";
import type { Prisma } from "../../../../prisma/generated/client";
import { detecterDoublonSujet, type ContenuExistant } from "../quality/garde-doublon-sujet";
import { controlerSurfacePublication, resumerViolations } from "../quality/barrieres-publication";
import { financementPublicAutoriseAujourdhui } from "../quality/doctrine-check";
import { countWords } from "../shared/meta-length";
import { texteDuCorps } from "../shared/sources-et-chapo";
import { refusDePublication } from "./adresse-finale";
import { CLE_RETOUCHE_CHARGEE_LE } from "./marqueur-retouche";

export const PLAFOND_ENTREES = 60;
export const PLAFOND_TEXTE = 200_000;
export const NOTE_ECARTEMENT = "écarté lors du rattrapage (chargement de retouches)";

/**
 * Champs d'`outputJsonRaw` calculés depuis le corps : recalculés à chaque retouche (jamais vidés).
 * `metaDescription`, `directAnswer`, `faqJson`/`faq` et `keyTakeaway` ne sont PAS dans cette liste :
 * ils sont remplacés si l'entrée les fournit, sinon conservés avec un avertissement.
 */
export const CHAMPS_RECALCULES = ["bodyText", "wordCount", "readingTimeMinutes"] as const;

export const entreeSchema = z.object({
  id: z.string().min(1).max(100),
  verdict: z.enum(["GARDER", "RETOUCHE", "ECARTER", "ECARTER_DOUBLON"]),
  texte_corrige: z.string().max(PLAFOND_TEXTE).optional(),
  titre: z.string().max(255).optional(),
  raison: z.string().max(1000).optional(),
  // Facultatifs : `.trim().min(1)` pour qu'une chaîne vide n'efface pas l'existant (absent = conservé).
  meta_description: z.string().trim().min(1).max(300).optional(),
  reponse_directe: z.string().trim().min(1).max(2000).optional(),
  faq: z
    .array(
      z.object({
        question: z.string().trim().min(1).max(500),
        answer: z.string().trim().min(1).max(3000),
      }),
    )
    .max(20)
    .optional(),
  point_cle: z.string().trim().min(1).max(1000).optional(),
});
export const entreesSchema = z.array(entreeSchema).max(PLAFOND_ENTREES);
export type EntreeRetouche = z.infer<typeof entreeSchema>;

/** Retour des actions serveur : Next.js masque les erreurs lancées en production, on renvoie le message. */
export type ResultatChargement =
  { ok: true; bilan: BilanChargement } | { ok: false; erreur: string };

/** Message lisible, en français, pour une erreur de chargement (jamais de détail technique ni de texte collé). */
export function messageErreurChargement(e: unknown): string {
  if (e instanceof SyntaxError) {
    return "Le texte collé n'est pas un JSON valide : vérifiez les guillemets, les virgules et les crochets.";
  }
  if (e instanceof ZodError || (e instanceof Error && e.name === "ZodError")) {
    const z = e as ZodError;
    const i = z.issues?.[0];
    if (i?.code === "too_big" && i.path.length === 0) {
      return `Trop d'entrées : ${PLAFOND_ENTREES} au plus par chargement.`;
    }
    const ou = i && i.path.length > 0 ? ` (champ « ${i.path.join(".")} »)` : "";
    return `Le JSON ne respecte pas le format attendu${ou}. Corrigez-le puis relancez l'aperçu.`;
  }
  const m = e instanceof Error ? e.message : "";
  if (m.startsWith("forbidden")) return "Action réservée aux administrateurs.";
  if (m === "unauthorized") return "Session expirée : reconnectez-vous.";
  return "Le chargement a échoué. Rien n'a été publié ; réessayez, ou prévenez l'équipe technique si cela se répète.";
}

export type ActionPrevue = "remplacer le texte" | "écarter" | "garder" | "déjà écarté" | "refusée";

export interface LigneApercu {
  id: string;
  action: ActionPrevue;
  probleme: string | null;
  /** Ce qui est conservé tel quel faute de champ fourni : à relire avant le rattrapage. */
  avertissements: string[];
}

export interface BilanChargement {
  lignes: LigneApercu[];
  /** Entrées réellement écrites (mode appliquer ; 0 en aperçu). */
  ecrites: number;
  /** Aperçu sans aucun problème : le bouton « Appliquer » peut s'ouvrir. */
  sansProbleme: boolean;
}

interface FicheLue {
  id: string;
  jobId: string;
  status: string;
  promotedToTier1At: Date | null;
  reviewNotes: string | null;
  reviewedBy?: string | null;
  job: { outputJsonRaw: unknown; inputPayload?: unknown; contentType: string };
}

export interface LectureChargement {
  reviewQueue: {
    findMany(args: {
      where: { id: { in: string[] } };
      select: {
        id: true;
        jobId: true;
        status: true;
        promotedToTier1At: true;
        reviewNotes: true;
        reviewedBy: true;
        job: { select: { outputJsonRaw: true; inputPayload: true; contentType: true } };
      };
    }): Promise<FicheLue[]>;
    updateMany(args: {
      where: { id: string; status: "approved"; promotedToTier1At: null };
      data: {
        status: "rejected";
        reviewNotes: string;
        reviewedAt: Date;
        reviewedBy?: string;
      };
    }): Promise<{ count: number }>;
  };
  /**
   * Contenus déjà publiés ou en file (hors le job donné) pour contrôler un nouveau titre.
   * Facultatif : absent ou en panne, le contrôle est sauté (échec ouvert, comme le worker).
   */
  corpusDoublons?(exclureJobId: string): Promise<ReadonlyArray<ContenuExistant>>;
  /**
   * Lit d'avance la partie lente du corpus (hors transaction) : une transaction interactive expire vers 5 s.
   * Facultatif ; une panne est ignorée (le contrôle de doublon échoue ouvert).
   */
  prechargerCorpus?(): Promise<void>;
  article: {
    findMany(args: {
      where: { generatedByJobId: { in: string[] } };
      select: { generatedByJobId: true };
    }): Promise<Array<{ generatedByJobId: string | null }>>;
  };
  contentGenJob: {
    update(args: {
      where: { id: string };
      data: { outputJsonRaw: Prisma.InputJsonValue };
    }): Promise<unknown>;
  };
}

export interface LectureVerrouillable extends LectureChargement {
  /** Verrou de ligne (`SELECT … FOR UPDATE`) sur la fiche, tenu jusqu'à la fin de la transaction. */
  verrouiller(reviewQueueId: string): Promise<void>;
}

export interface PortChargement extends LectureChargement {
  $transaction<T>(fn: (tx: LectureVerrouillable) => Promise<T>): Promise<T>;
}

export interface DepsChargement {
  /** Une ligne de journal par entrée écrite : l'identifiant seulement, jamais le texte. */
  journal?: (id: string, action: ActionPrevue) => Promise<void>;
  /** Identifiant de l'administrateur : inscrit comme relecteur d'un écartement. */
  acteur?: string;
  /** Horloge injectable (tests). */
  maintenant?: () => Date;
  /** Rend les sujets réservés par les jobs des fiches écartées (hors transaction). */
  libererSujets?: (jobIds: ReadonlyArray<string>) => Promise<void>;
}

export function lireEntrees(brut: unknown): EntreeRetouche[] {
  const json = typeof brut === "string" ? (JSON.parse(brut) as unknown) : brut;
  return entreesSchema.parse(json);
}

function estObjet(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

function present(v: unknown): boolean {
  if (typeof v === "string") return v.trim().length > 0;
  if (Array.isArray(v)) return v.length > 0;
  return v !== undefined && v !== null;
}

/**
 * Fusion : garde TOUTES les autres clés ; remplace le corps (et le titre, avec suppression du
 * `metaTitle` s'il change) ; recalcule bodyText / wordCount / readingTimeMinutes ; remplace
 * metaDescription, directAnswer, faq, keyTakeaway seulement si l'entrée les fournit (sinon
 * l'existant est conservé et signalé).
 */
export function fusionnerRetouche(
  raw: unknown,
  e: EntreeRetouche,
  maintenant: Date = new Date(),
): { fusion: Record<string, unknown>; avertissements: string[] } {
  const fusion: Record<string, unknown> = { ...(estObjet(raw) ? raw : {}) };
  const avertissements: string[] = [];
  const corps = e.texte_corrige ?? "";
  fusion["bodyHtml"] = corps;
  // Idempotent : une retouche rejouée garde la date du premier chargement.
  if (!present(fusion[CLE_RETOUCHE_CHARGEE_LE])) {
    fusion[CLE_RETOUCHE_CHARGEE_LE] = maintenant.toISOString();
  }
  if (e.titre !== undefined && e.titre.trim().length > 0) {
    if (e.titre !== fusion["title"]) delete fusion["metaTitle"];
    fusion["title"] = e.titre;
  }
  const texte = texteDuCorps(corps);
  const mots = countWords(texte);
  fusion["bodyText"] = texte;
  fusion["wordCount"] = mots;
  fusion["readingTimeMinutes"] = Math.max(1, Math.round(mots / 200));

  if (e.meta_description !== undefined) fusion["metaDescription"] = e.meta_description;
  else if (present(fusion["metaDescription"])) {
    avertissements.push("meta_description absente : ancienne description conservée");
  }
  if (e.reponse_directe !== undefined) fusion["directAnswer"] = e.reponse_directe;
  else if (present(fusion["directAnswer"])) {
    avertissements.push("reponse_directe absente : ancienne réponse directe conservée");
  }
  if (e.faq !== undefined) {
    // Les générateurs écrivent `faq` (lu par sortieDepuisJson) ; le worker publie `faqJson ?? faq` :
    // on supprime `faqJson`, sinon l'ancienne valeur l'emporterait sur la FAQ fournie.
    fusion["faq"] = e.faq;
    delete fusion["faqJson"];
  } else if (present(fusion["faqJson"]) || present(fusion["faq"])) {
    avertissements.push("faq absente : ancienne FAQ conservée");
  }
  if (e.point_cle !== undefined) fusion["keyTakeaway"] = e.point_cle;
  else if (present(fusion["keyTakeaway"])) {
    avertissements.push("point_cle absent : ancien point clé conservé");
  }
  return { fusion, avertissements };
}

/**
 * Détail du doublon si la retouche CHANGE le titre pour un titre déjà pris (corpus publié ou en file, puis
 * titres des entrées précédentes du MÊME lot) ; `null` sinon. Base de comparaison en panne : échec ouvert,
 * mais signalé par un avertissement (jamais passé sous silence).
 */
async function doublonDuNouveauTitre(
  db: LectureChargement,
  e: EntreeRetouche,
  fiche: FicheLue,
  titresDuLot: ReadonlyMap<string, string>,
): Promise<{ doublon: string | null; avertissement: string | null }> {
  const titre = e.titre?.trim() ?? "";
  const rien = { doublon: null, avertissement: null };
  if (titre.length === 0) return rien;
  const actuel = estObjet(fiche.job.outputJsonRaw) ? fiche.job.outputJsonRaw["title"] : undefined;
  if (e.titre === actuel) return rien;
  const duLot: ContenuExistant[] = [];
  for (const [id, t] of titresDuLot) {
    if (id !== e.id) duLot.push({ titre: t, slug: "", source: "en_file" });
  }
  const dansLeLot = detecterDoublonSujet({ titre }, duLot)?.detail ?? null;
  if (dansLeLot !== null)
    return { doublon: `${dansLeLot} (autre entrée de ce chargement)`, avertissement: null };
  if (!db.corpusDoublons) return rien;
  try {
    const corpus = await db.corpusDoublons(fiche.jobId);
    return {
      doublon: detecterDoublonSujet({ titre }, corpus)?.detail ?? null,
      avertissement: null,
    };
  } catch {
    return {
      doublon: null,
      avertissement:
        "contrôle de doublon de titre non effectué (base de comparaison indisponible) : à vérifier soi-même",
    };
  }
}

async function evaluer(
  db: LectureChargement,
  e: EntreeRetouche,
  fiche: FicheLue | undefined,
  publies: Set<string | null>,
  vues: Set<string>,
  titresDuLot: Map<string, string> = new Map(),
): Promise<LigneApercu> {
  const refus = (probleme: string): LigneApercu => ({
    id: e.id,
    action: "refusée",
    probleme,
    avertissements: [],
  });
  const ok = (action: ActionPrevue, avertissements: string[] = []): LigneApercu => ({
    id: e.id,
    action,
    probleme: null,
    avertissements,
  });
  if (vues.has(e.id)) return refus("identifiant en double dans la liste");
  vues.add(e.id);
  if (!fiche) return refus("fiche introuvable");
  if (publies.has(fiche.jobId)) return refus("déjà publiée : non touchée");
  const ecartement = e.verdict === "ECARTER" || e.verdict === "ECARTER_DOUBLON";
  if (ecartement && fiche.status === "rejected" && fiche.reviewNotes?.startsWith(NOTE_ECARTEMENT)) {
    return ok("déjà écarté");
  }
  if (fiche.status !== "approved") return refus(`non approuvée (état « ${fiche.status} »)`);
  if (fiche.promotedToTier1At !== null) return refus("déjà promue : non touchée");
  if (e.verdict === "GARDER") return ok("garder");
  if (ecartement) return ok("écarter");
  if (!e.texte_corrige || e.texte_corrige.trim().length === 0) {
    return refus("texte corrigé absent pour une retouche");
  }
  // Seule la doctrine de surface est rejouée ici (et par le worker à la publication). Si la fiche porte
  // un `reviewedBy` (approbation humaine), le worker saute la preuve de fact-check et les gardes
  // liens/chiffres, mais aussi la relecture obligatoire, la garde Plan 365, la garde Journée IA et
  // le contrôle d'honnêteté des études de cas (content-publish-worker.ts : `!review.reviewedBy`).
  // Le texte collé n'y est alors plus revérifié, d'où l'avertissement ci-dessous.
  // `reviewedBy` et `status` restent intacts.
  // Course possible avec une publication en cours : le verrou porte sur `review_queue`, pas sur le job ;
  // une publication déjà lancée peut avoir lu l'ancien texte (l'Article, une fois créé, refuse ensuite).
  const { fusion, avertissements } = fusionnerRetouche(fiche.job.outputJsonRaw, e);
  const { doublon, avertissement } = await doublonDuNouveauTitre(db, e, fiche, titresDuLot);
  if (doublon !== null) return refus(`doublon : ${doublon}`);
  if (avertissement !== null) avertissements.push(avertissement);
  const violations = controlerSurfacePublication(fusion, {
    actualite: fiche.job.contentType === "blog_from_rss",
    financementPublicAutorise: financementPublicAutoriseAujourdhui(),
  });
  if (violations.length > 0) {
    return refus(`interdit de doctrine : ${resumerViolations(violations)}`);
  }
  // Même refus immédiat qu'à l'approbation : la phrase est citée.
  const interdit = refusDePublication({
    ...fiche.job,
    id: fiche.jobId,
    inputPayload: fiche.job.inputPayload,
    outputJsonRaw: fusion,
  });
  if (interdit) return refus(interdit);
  if (fiche.reviewedBy) {
    avertissements.push(
      "fiche déjà relue par un humain : le worker ne rejoue ni fact-check ni gardes liens/chiffres sur ce texte, à relire soi-même",
    );
  }
  const titreRetenu = e.titre?.trim() ?? "";
  if (titreRetenu.length > 0) titresDuLot.set(e.id, titreRetenu);
  return ok("remplacer le texte", avertissements);
}

async function evaluerTout(db: LectureChargement, entrees: EntreeRetouche[]) {
  const ids = [...new Set(entrees.map((e) => e.id))];
  const fiches = await db.reviewQueue.findMany({
    where: { id: { in: ids } },
    select: {
      id: true,
      jobId: true,
      status: true,
      promotedToTier1At: true,
      reviewNotes: true,
      reviewedBy: true,
      job: { select: { outputJsonRaw: true, inputPayload: true, contentType: true } },
    },
  });
  const parId = new Map(fiches.map((f) => [f.id, f]));
  const articles =
    fiches.length === 0
      ? []
      : await db.article.findMany({
          where: { generatedByJobId: { in: fiches.map((f) => f.jobId) } },
          select: { generatedByJobId: true },
        });
  const publies = new Set(articles.map((a) => a.generatedByJobId));
  const vues = new Set<string>();
  const lignes: LigneApercu[] = [];
  const titresDuLot = new Map<string, string>();
  for (const e of entrees) {
    lignes.push(await evaluer(db, e, parId.get(e.id), publies, vues, titresDuLot));
  }
  return { lignes, parId };
}

function bilan(lignes: LigneApercu[], ecrites: number): BilanChargement {
  return { lignes, ecrites, sansProbleme: lignes.every((l) => l.probleme === null) };
}

/** Aperçu : AUCUNE écriture. */
export async function apercevoirRetouches(
  db: LectureChargement,
  brut: unknown,
): Promise<BilanChargement> {
  const entrees = lireEntrees(brut);
  const { lignes } = await evaluerTout(db, entrees);
  return bilan(lignes, 0);
}

/**
 * Applique les entrées sans problème ; les autres sont refusées et rapportées. Chaque écriture revérifie
 * l'état dans sa transaction (une fiche publiée entre-temps n'est jamais touchée).
 */
export async function appliquerRetouches(
  db: PortChargement,
  brut: unknown,
  deps: DepsChargement = {},
): Promise<BilanChargement> {
  const entrees = lireEntrees(brut);
  const { lignes, parId: fichesLues } = await evaluerTout(db, entrees);
  // Le corpus des publiés est lu UNE fois ici, avant toute transaction (sinon la lecture, faite par le
  // prisma global, pourrait dépasser le délai de la transaction interactive).
  if (entrees.some((e) => e.titre !== undefined)) {
    try {
      await db.prechargerCorpus?.();
    } catch {
      // Échec ouvert, comme le contrôle lui-même.
    }
  }
  let ecrites = 0;
  for (let i = 0; i < entrees.length; i++) {
    const e = entrees[i]!;
    const ligne = lignes[i]!;
    if (ligne.probleme !== null || ligne.action === "garder" || ligne.action === "déjà écarté") {
      continue;
    }
    const ok = await db.$transaction(async (tx) => {
      await tx.verrouiller(e.id);
      const { lignes: recheck, parId } = await evaluerTout(tx, [e]);
      const l = recheck[0]!;
      if (l.probleme !== null) {
        lignes[i] = l;
        return false;
      }
      if (l.action === "écarter") {
        const note = e.raison ? `${NOTE_ECARTEMENT} — ${e.raison}` : NOTE_ECARTEMENT;
        const r = await tx.reviewQueue.updateMany({
          where: { id: e.id, status: "approved", promotedToTier1At: null },
          data: {
            status: "rejected",
            reviewNotes: note,
            reviewedAt: (deps.maintenant ?? (() => new Date()))(),
            ...(deps.acteur ? { reviewedBy: deps.acteur } : {}),
          },
        });
        return r.count === 1;
      }
      const fiche = parId.get(e.id)!;
      await tx.contentGenJob.update({
        where: { id: fiche.jobId },
        data: {
          outputJsonRaw: fusionnerRetouche(
            fiche.job.outputJsonRaw,
            e,
            (deps.maintenant ?? (() => new Date()))(),
          ).fusion as Prisma.InputJsonValue,
        },
      });
      return true;
    });
    if (ok) {
      ecrites++;
      try {
        await deps.journal?.(e.id, ligne.action);
      } catch {
        // Le journal ne défait jamais une écriture déjà faite.
      }
      const jobId = fichesLues.get(e.id)?.jobId;
      if (ligne.action === "écarter" && jobId) {
        try {
          await deps.libererSujets?.([jobId]);
        } catch {
          // Même règle : l'écartement est acquis.
        }
      }
    }
  }
  return bilan(lignes, ecrites);
}
