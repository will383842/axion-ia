/**
 * Ports RÉELS de la chaîne éditoriale (lot L4, conception du branchement § 3.2).
 *
 * Fichier d'entrées-sorties : seul endroit du branchement qui touche la base, le réseau et
 * l'environnement. L'orchestrateur, lui, reste pur. Éteint par défaut : rien n'appelle ce module
 * tant que `chaineDoitTraiter` rend faux (voir `execution-io.ts`).
 *
 * Contrat « stub.invalid » (ADR 0026) : sous l'URL factice du build, rien ne part.
 */

import { publicationAutoChaineActive } from "../../quality/chaine-sans-relecture";
import { estAnnulationJob } from "../est-annulation-job";
import { etatExecution } from "@/server/queue/lib/annulation-job";
import { contexteDuJob, executionAbandonnee } from "@/server/queue/lib/signal-job";
import { existsSync } from "node:fs";
import { lookup } from "node:dns/promises";
import { join } from "node:path";
import { isIP } from "node:net";
import { prisma } from "@/lib/prisma";
import { sendTelegram } from "@/lib/telegram";
import { logStep } from "../../shared/generation-log";
import { chargerCarteRequetes } from "../../strategie/carte-requetes-source";
import type { CarteRequetes } from "../../strategie/carte-requetes";
import { briefSchema } from "../../equipe/brief";
import { readContentGenConfigDirect } from "../../config-store";
import {
  declarerIntentionReelle,
  enrichirContexteReel,
} from "../../porte-qualite-contexte-reel-io";
import { evaluerPorte } from "../../porte-qualite/porte";
import {
  CLE_CONFIG_PORTE,
  contexteDepuisEnv,
  reglagesDepuisConfig,
} from "../../porte-qualite/observation";
import type {
  PortsChaine,
  BriefPret,
  LigneRefusChaine,
  EvenementJournal,
  RepriseApresEcriture,
  CorrectionARelire,
  ContenuARelire,
} from "../orchestrateur";
import type { EntreePorte, ResultatAppelPorte, SortiePorte } from "../contrat-porte";
import type { ArticleRedige } from "../roles/redacteur";
import { leverBlocageJour, signalerBlocageJour } from "../../alertes-budget";
import {
  depenseDuJourParisUsd,
  plafondJourUsdEffectif,
  verifierPlafondJour,
} from "../../queue/plafond-jour";
import { lireVueCoupeCircuitIo } from "../../porte-qualite-coupe-circuit-io";
import type { FaitSource } from "../roles/collecteur-faits";
import { hotePublic, type ResultatLien } from "../roles/verificateur-faits";
import { guideConvictionActif } from "../../brand/guide-conviction";
import { BlogClaudeRefusError } from "../../providers/blog-claude-ledger";
import { PlafondAtteintError, type AppelModele, type RoleChaine } from "../roles/commun";
import { panneDuFournisseur } from "./panne-fournisseur";
import { ROLES_VOIE_API } from "./selection";
import { lireDepensesParRoleDuJob } from "@/server/seo-pilotage/lecture-unique/depenses";
import { ChaineEteinteError } from "../roles/interrupteur";
import { pagesProchesDuTitre } from "../roles/pages-reelles";
import { hotesSiteChaine, pagesReellesActif } from "./pages-reelles-env";
// Copie TS du `pageExiste` du lot 5 (le worker n'embarque pas `scripts/`), gardée en parité par test.
import { pageExiste } from "./page-existe";
import { reparerFormeAvantPorte } from "./reparation-forme";
import { creerAppelModeleChaine } from "./appel-modele-io";
import { lireExemplesRecentsSecteur } from "./exemples-io";
import { lireConnaissancesInternes } from "./connaissances-io";
import { contenuPorteDepuisEntree, sortiePorteDepuisVerdict } from "./porte-adaptateur";

/** C44 : note de la fiche de relecture quand un défaut de FOND n'a pas pu être réécrit. */
export const NOTE_RELECTURE_OBLIGATOIRE = "[C44] fond non corrigé, relecture humaine";
/** C44 : note quand l'article n'est retenu que pour un avis « à nuancer » (aucun défaut de fond). */
export const NOTE_RELECTURE_AVIS = "[C44] avis « à nuancer », relecture humaine";

const SITE_DEFAUT = "https://axion-ia.com";
const DELAI_LIEN_MS = 5000;
const REDIRECTIONS_MAX = 3;

export function urlSiteChaine(): string {
  return process.env.NEXT_PUBLIC_SITE_URL?.trim() || SITE_DEFAUT;
}

export const estUrlStub = (env: Readonly<Record<string, string | undefined>> = process.env) =>
  env["DATABASE_URL"]?.includes("stub.invalid") === true;

// ── Test d'un lien externe (R6) : redirections à la main, hôtes publics seulement ────────────────

/** Adresse résolue privée, locale ou réservée : refusée à chaque saut (anti-SSRF). */
export function adressePrivee(adresse: string): boolean {
  const v = isIP(adresse);
  if (v === 4) {
    const [a = 0, b = 0] = adresse.split(".").map(Number);
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 198 && (b === 18 || b === 19)) ||
      (a === 192 && b === 0 && Number(adresse.split(".")[2]) === 0) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      a >= 224
    );
  }
  if (v === 6) {
    const m = adresse.toLowerCase();
    return (
      m === "::1" ||
      m === "::" ||
      m.startsWith("fc") ||
      m.startsWith("fd") ||
      m.startsWith("fe8") ||
      m.startsWith("fe9") ||
      m.startsWith("fea") ||
      m.startsWith("feb") ||
      m.startsWith("::ffff:") ||
      m.startsWith("64:ff9b:") ||
      m.startsWith("2002:")
    );
  }
  return true; // illisible : refusé
}

type Resolveur = (hote: string) => Promise<ReadonlyArray<string>>;
type Requeteur = (
  url: string,
  methode: "HEAD" | "GET",
) => Promise<{ status: number; location: string | null }>;

/**
 * Suit les redirections À LA MAIN (3 au plus). À chaque saut : hôte public (`hotePublic`) ET toutes
 * les adresses résolues publiques. Lève en cas d'erreur réseau ou d'hôte refusé (jamais « ok »).
 */
export async function testerLienExterne(
  urlDepart: string,
  deps: { readonly resoudre?: Resolveur; readonly requeter?: Requeteur } = {},
): Promise<ResultatLien> {
  const resoudre: Resolveur =
    deps.resoudre ??
    (async (h) => (await lookup(h, { all: true })).map((a: { address: string }) => a.address));
  const requeter: Requeteur =
    deps.requeter ??
    (async (url, methode) => {
      const r = await fetch(url, {
        method: methode,
        redirect: "manual",
        signal: AbortSignal.timeout(DELAI_LIEN_MS),
        headers: { "user-agent": "Axion-IA-verification-liens/1.0" },
      });
      // Le corps n'est jamais lu : la connexion est libérée.
      await r.body?.cancel().catch(() => undefined);
      return { status: r.status, location: r.headers.get("location") };
    });

  let url = urlDepart;
  for (let saut = 0; saut <= REDIRECTIONS_MAX; saut++) {
    const u = new URL(url);
    if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error("schéma refusé");
    if (!hotePublic(url)) throw new Error("hôte non public");
    const adresses = await resoudre(u.hostname);
    if (adresses.length === 0 || adresses.some(adressePrivee)) {
      throw new Error("adresse résolue non publique");
    }
    let r = await requeter(url, "HEAD");
    // HEAD refusé ou en erreur côté serveur : le GET tranche.
    if (r.status === 405 || r.status === 501 || r.status === 403) r = await requeter(url, "GET");
    if (r.status >= 300 && r.status < 400) {
      if (!r.location) return { statut: r.status, urlFinale: url };
      url = new URL(r.location, url).toString();
      continue;
    }
    return { statut: r.status, urlFinale: url };
  }
  return { statut: 310, urlFinale: url }; // trop de redirections : jamais « 200 »
}

// ── Porte réelle ────────────────────────────────────────────────────────────────────────────────

/** Évalue la porte qualité sur le contenu final de la chaîne. Erreur = « erreur » (échec fermé). */
export async function appelerPorteReelle(
  jobId: string,
  contentType: string,
  entree: EntreePorte,
): Promise<ResultatAppelPorte> {
  try {
    if (estUrlStub()) return { etat: "erreur", message: "base factice (build)" };
    const maintenant = new Date();
    const contenu = contenuPorteDepuisEntree(entree, contentType, maintenant);
    if (!contenu) return { etat: "erreur", message: "contenu inexploitable pour la porte" };
    const reglages = reglagesDepuisConfig(await readContentGenConfigDirect(CLE_CONFIG_PORTE, null));
    const base = contexteDepuisEnv(reglages, maintenant, process.env);
    // B05 : le contenu déclare son intention AVANT que la porte ne la lise (idempotent, ne lève jamais).
    await declarerIntentionReelle(jobId, entree.brief.requetePrincipale);
    const contexte = await enrichirContexteReel(base, {
      jobId,
      contenu,
      sortie: { primaryKeyword: entree.brief.requetePrincipale },
    });
    const verdict = evaluerPorte(contenu, contexte);
    return { etat: "ok", sortie: sortiePorteDepuisVerdict(verdict), coutUsd: 0 };
  } catch (e) {
    if (estAnnulationJob(e)) throw e;
    return { etat: "erreur", message: e instanceof Error ? e.message.slice(0, 200) : "erreur" };
  }
}

// ── Points de reprise : brief et faits ──────────────────────────────────────────────────────────

/**
 * Écriture tardive : refusée seulement si cette exécution a dépassé son délai ET que le job a été
 * relancé, pour ne pas écraser la relance. Sans relance, le travail déjà payé est enregistré.
 */
async function ecraseraitUneRelance(jobId: string): Promise<boolean> {
  const e = contexteDuJob(jobId);
  if (!e?.controller.signal.aborted || e.jeton === undefined) return false;
  return (await etatExecution(jobId, e.jeton)) === "relance";
}

const ENVELOPPE_VERSION = 1;

interface EnveloppeBrief {
  readonly version: typeof ENVELOPPE_VERSION;
  readonly brief: unknown;
  readonly structure: unknown;
  readonly relectureHumaineObligatoire: boolean;
}

/** Brief relu : validé par zod, la structure par ses champs structurants. Sinon `null` (pas de demi-rejeu). */
export function briefPretDepuisJson(valeur: unknown): BriefPret | null {
  if (typeof valeur !== "object" || valeur === null || Array.isArray(valeur)) return null;
  const e = valeur as Partial<EnveloppeBrief>;
  if (e.version !== ENVELOPPE_VERSION) return null;
  const brief = briefSchema.safeParse(e.brief);
  if (!brief.success) return null;
  const s = e.structure as Record<string, unknown> | null | undefined;
  if (
    !s ||
    typeof s !== "object" ||
    s["versionStructure"] !== 1 ||
    typeof s["h1"] !== "string" ||
    !Array.isArray(s["planHn"]) ||
    !Array.isArray(s["faitsACollecter"]) ||
    typeof s["appelAction"] !== "string"
  ) {
    return null;
  }
  return {
    verdict: "brief_pret",
    brief: brief.data,
    structure: s as unknown as BriefPret["structure"],
    relectureHumaineObligatoire: e.relectureHumaineObligatoire === true,
  };
}

async function ligneBrief(jobId: string): Promise<{ id: string } | null> {
  return prisma.contenuBrief.findFirst({
    where: { jobId },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
}

async function memoriserBrief(jobId: string, brief: BriefPret): Promise<void> {
  const enveloppe: EnveloppeBrief = {
    version: ENVELOPPE_VERSION,
    brief: brief.brief,
    structure: brief.structure,
    relectureHumaineObligatoire: brief.relectureHumaineObligatoire,
  };
  const donnees = {
    statut: "valide",
    motCle: brief.brief.motCle.slice(0, 200),
    intentionRecherche: brief.brief.intention,
    angleUnique: brief.structure.angleUnique.slice(0, 500),
    brief: enveloppe as never,
  };
  const existant = await ligneBrief(jobId);
  if (await ecraseraitUneRelance(jobId)) return;
  if (existant) await prisma.contenuBrief.update({ where: { id: existant.id }, data: donnees });
  else await prisma.contenuBrief.create({ data: { jobId, ...donnees } });
}

/** Budget de l'article atteint : le brief abandonné redevient valide pour la relance. */
export async function revaliderBriefAbandonne(jobId: string): Promise<void> {
  await prisma.contenuBrief
    .updateMany({ where: { jobId, statut: "abandonne" }, data: { statut: "valide" } })
    .catch(() => undefined);
}

async function relireBrief(jobId: string): Promise<BriefPret | null> {
  const ligne = await prisma.contenuBrief.findFirst({
    where: { jobId, statut: "valide" },
    orderBy: { createdAt: "asc" },
    select: { brief: true },
  });
  return ligne ? briefPretDepuisJson(ligne.brief) : null;
}

/**
 * R4 — points de reprise après l'écriture, rangés dans l'enveloppe JSON du brief (colonne existante,
 * clé `reprise` ajoutée : un lecteur plus ancien l'ignore, aucune migration). Un nouveau brief
 * (`memoriserBrief`) réécrit l'enveloppe entière et efface donc la reprise périmée.
 */
async function fusionnerReprise(
  jobId: string,
  fusion: (reprise: Record<string, unknown>) => Record<string, unknown>,
): Promise<void> {
  const ligne = await prisma.contenuBrief.findFirst({
    where: { jobId, statut: "valide" },
    orderBy: { createdAt: "asc" },
    select: { id: true, brief: true },
  });
  if (!ligne || typeof ligne.brief !== "object" || ligne.brief === null) return;
  const env = ligne.brief as Record<string, unknown>;
  const ancienne =
    typeof env["reprise"] === "object" && env["reprise"] !== null
      ? (env["reprise"] as Record<string, unknown>)
      : {};
  if (await ecraseraitUneRelance(jobId)) return;
  await prisma.contenuBrief.update({
    where: { id: ligne.id },
    data: { brief: { ...env, reprise: fusion(ancienne) } as never },
  });
}

async function memoriserArticle(
  jobId: string,
  article: ArticleRedige,
  reecritures: number,
  avis?: ReadonlyArray<CorrectionARelire>,
  autreMotif?: true,
  preuves?: RepriseApresEcriture["preuves"],
): Promise<void> {
  // Un nouvel article invalide le verdict d'avant : on repart d'une reprise sans verdict.
  await fusionnerReprise(jobId, () => ({
    version: 1,
    article,
    reecritures,
    ...(avis && avis.length > 0 ? { avis } : {}),
    ...(autreMotif ? { autreMotif } : {}),
    ...(preuves && preuves.length > 0 ? { preuves } : {}),
  }));
}

async function memoriserVerdict(jobId: string, sortie: SortiePorte): Promise<void> {
  await fusionnerReprise(jobId, (r) => ({ ...r, verdict: sortie }));
}

/**
 * Correction ciblée : l'appel a eu lieu. Rangé à côté de `reprise` (qui est réécrite à chaque
 * article mémorisé) ; un nouveau brief efface les deux.
 */
async function memoriserCorrectionAppelee(jobId: string): Promise<void> {
  const ligne = await prisma.contenuBrief.findFirst({
    where: { jobId, statut: "valide" },
    orderBy: { createdAt: "asc" },
    select: { id: true, brief: true },
  });
  if (!ligne || typeof ligne.brief !== "object" || ligne.brief === null) return;
  const brief = { ...(ligne.brief as Record<string, unknown>), correctionAppelee: true } as never;
  if (await ecraseraitUneRelance(jobId)) return;
  await prisma.contenuBrief.update({ where: { id: ligne.id }, data: { brief } });
}

async function relireCorrectionAppelee(jobId: string): Promise<boolean> {
  const ligne = await prisma.contenuBrief.findFirst({
    where: { jobId, statut: "valide" },
    orderBy: { createdAt: "asc" },
    select: { brief: true },
  });
  const env = ligne?.brief as Record<string, unknown> | null | undefined;
  return env?.["correctionAppelee"] === true;
}

/** Dépôt de secours, rangé à côté de `reprise` (clé ajoutée : aucune migration). */
async function memoriserDepotSecours(jobId: string, contenu: ContenuARelire): Promise<void> {
  const ligne = await prisma.contenuBrief.findFirst({
    where: { jobId, statut: "valide" },
    orderBy: { createdAt: "asc" },
    select: { id: true, brief: true },
  });
  const env =
    typeof ligne?.brief === "object" && ligne.brief !== null
      ? (ligne.brief as Record<string, unknown>)
      : {};
  const brief = { ...env, depotSecours: { version: 1, contenu } } as never;
  if (await ecraseraitUneRelance(jobId)) return;
  // Voie dépôt arrêtée avant le dossier de preuves : aucune ligne n'existe encore.
  if (ligne) await prisma.contenuBrief.update({ where: { id: ligne.id }, data: { brief } });
  else await prisma.contenuBrief.create({ data: { jobId, statut: "valide", brief } });
}

/** Dépôt de secours relu : forme vérifiée, sinon `null` (on rejoue la chaîne). */
export function depotSecoursDepuisJson(brief: unknown): ContenuARelire | null {
  if (typeof brief !== "object" || brief === null) return null;
  const d = (brief as Record<string, unknown>)["depotSecours"] as
    Record<string, unknown> | undefined;
  if (!d || typeof d !== "object" || d["version"] !== 1) return null;
  const c = d["contenu"] as Record<string, unknown> | undefined;
  const a = c?.["article"] as Record<string, unknown> | undefined;
  if (
    !c ||
    !a ||
    typeof a["directAnswer"] !== "string" ||
    typeof a["bodyHtml"] !== "string" ||
    !Array.isArray(a["faq"]) ||
    typeof c["titre"] !== "string" ||
    typeof c["metaDescription"] !== "string" ||
    !Array.isArray(c["faits"]) ||
    typeof c["note"] !== "number" ||
    typeof c["versionPorte"] !== "string" ||
    typeof c["reecrituresFaites"] !== "number" ||
    typeof c["coutUsd"] !== "number" ||
    typeof c["relectureObligatoire"] !== "boolean" ||
    (c["correctionsARelire"] !== undefined &&
      !(Array.isArray(c["correctionsARelire"]) && c["correctionsARelire"].every(estAvisRelu)))
  ) {
    return null;
  }
  return c as unknown as ContenuARelire;
}

async function relireDepotSecours(jobId: string): Promise<ContenuARelire | null> {
  const ligne = await prisma.contenuBrief.findFirst({
    where: { jobId, statut: "valide" },
    orderBy: { createdAt: "asc" },
    select: { brief: true },
  });
  return ligne ? depotSecoursDepuisJson(ligne.brief) : null;
}

const estAvisRelu = (x: unknown): boolean => {
  if (typeof x !== "object" || x === null) return false;
  const a = x as Record<string, unknown>;
  return (
    typeof a["probleme"] === "string" &&
    typeof a["attendu"] === "string" &&
    typeof a["demandeePar"] === "string" &&
    (typeof a["section"] === "number" || typeof a["section"] === "string")
  );
};

/** Reprise relue : forme vérifiée, sinon `null` (on repaie plutôt que de rejouer à moitié). */
export function repriseDepuisJson(brief: unknown): RepriseApresEcriture | null {
  if (typeof brief !== "object" || brief === null) return null;
  const r = (brief as Record<string, unknown>)["reprise"] as Record<string, unknown> | undefined;
  if (!r || typeof r !== "object" || r["version"] !== 1) return null;
  const a = r["article"] as Record<string, unknown> | undefined;
  if (
    !a ||
    typeof a["directAnswer"] !== "string" ||
    typeof a["bodyHtml"] !== "string" ||
    a["bodyHtml"] === "" ||
    !Array.isArray(a["faq"]) ||
    typeof a["h1DansSortieBrute"] !== "boolean" ||
    typeof r["reecritures"] !== "number" ||
    !Number.isInteger(r["reecritures"]) ||
    r["reecritures"] < 0
  ) {
    return null;
  }
  const v = r["verdict"] as Record<string, unknown> | undefined;
  const verdictValide =
    v !== undefined &&
    typeof v === "object" &&
    v !== null &&
    typeof v["versionPorte"] === "string" &&
    typeof v["verdict"] === "string" &&
    typeof v["note"] === "number" &&
    Array.isArray(v["criteres"]);
  // Avis mémorisés : une forme abîmée invalide la reprise (on repaie, l'avis n'est pas perdu).
  const avis = r["avis"];
  if (avis !== undefined && !(Array.isArray(avis) && avis.every(estAvisRelu))) return null;
  // Preuves abîmées ou absentes : la liste « Sources » est plus courte, et le doute le dit.
  const preuves = (Array.isArray(r["preuves"]) ? r["preuves"] : []).filter(
    (x: unknown): x is { phrase: string; url: string } =>
      typeof (x as Record<string, unknown> | null)?.["phrase"] === "string" &&
      typeof (x as Record<string, unknown> | null)?.["url"] === "string",
  );
  return {
    ...(preuves.length > 0 ? { preuves } : {}),
    ...(avis !== undefined ? { avis: avis as ReadonlyArray<CorrectionARelire> } : {}),
    ...(r["autreMotif"] === true ? { autreMotif: true as const } : {}),
    article: a as unknown as ArticleRedige,
    reecritures: r["reecritures"],
    ...(verdictValide ? { verdict: v as unknown as SortiePorte } : {}),
  };
}

async function relireReprise(jobId: string): Promise<RepriseApresEcriture | null> {
  const ligne = await prisma.contenuBrief.findFirst({
    where: { jobId, statut: "valide" },
    orderBy: { createdAt: "asc" },
    select: { brief: true },
  });
  return ligne ? repriseDepuisJson(ligne.brief) : null;
}

/** R4 — plafonds testés avant la première écriture : motif d'un report, sinon `null`. */
async function verifierAvantEcriture(): Promise<string | null> {
  const plafondJour = await plafondJourUsdEffectif(process.env);
  const jour = await verifierPlafondJour(() => depenseDuJourParisUsd(), plafondJour, false);
  if (jour.retenu) {
    // C33 — dit qu'un budget bloque (une alerte par jour et par budget) ; ne change pas le report.
    await signalerBlocageJour(jour.motif, plafondJour, () => depenseDuJourParisUsd()).catch(
      () => undefined,
    );
    return jour.message;
  }
  // C33 — le plafond du jour laisse passer : efface la bannière « bloqué » (sans écriture si absente).
  await leverBlocageJour().catch(() => undefined);
  try {
    const vue = await lireVueCoupeCircuitIo();
    if (vue.interrupteurActif && vue.etat.etat === "ok" && vue.etat.valeur.actif) {
      return "coupe-circuit de la porte qualité actif (B17)";
    }
  } catch {
    // Lecture impossible : on n'invente pas un report, la porte (échec fermé) tranchera.
  }
  return null;
}

async function memoriserFaits(jobId: string, faits: ReadonlyArray<FaitSource>): Promise<void> {
  if (await ecraseraitUneRelance(jobId)) return;
  // Voie dépôt : R2 n'est jamais lancé, donc aucun brief n'existe : une ligne vide le porte.
  const brief =
    (await ligneBrief(jobId)) ??
    (await prisma.contenuBrief.create({ data: { jobId, statut: "valide" }, select: { id: true } }));
  const lecture = new Date();
  await prisma.$transaction([
    // On NEUTRALISE les faits d'une passe précédente (cliquet RGPD 39-5 : aucune suppression) :
    // `retire` les écarte de la relecture, la ligne reste.
    prisma.contenuFait.updateMany({
      where: { briefId: brief.id, statut: { not: "retire" } },
      data: { statut: "retire" },
    }),
    prisma.contenuFait.createMany({
      data: faits.map((f) => ({
        briefId: brief.id,
        enonce: f.enonce.slice(0, 1000),
        extrait: f.extrait,
        url: f.url.slice(0, 1000),
        editeur: f.editeur?.slice(0, 200) ?? null,
        datePublication: new Date(`${f.datePublication}T00:00:00Z`),
        dateLecture: lecture,
        confiance: f.confiance,
        valeur: f.valeur?.slice(0, 100) ?? null,
        statut: "propose",
      })),
    }),
  ]);
  await marquerDossierVide(brief.id, faits.length === 0);
}

/** Un dossier VIDE n'a aucune ligne : la marque évite de repayer la collecte à la reprise. */
async function marquerDossierVide(briefId: string, vide: boolean): Promise<void> {
  const ligne = await prisma.contenuBrief.findFirst({
    where: { id: briefId },
    select: { brief: true },
  });
  const env =
    typeof ligne?.brief === "object" && ligne.brief !== null
      ? (ligne.brief as Record<string, unknown>)
      : {};
  if (vide === (env["dossierVide"] === true)) return;
  const { dossierVide: _ancien, ...reste } = env;
  await prisma.contenuBrief.update({
    where: { id: briefId },
    data: { brief: (vide ? { ...reste, dossierVide: true } : reste) as never },
  });
}

async function dossierMarqueVide(briefId: string): Promise<boolean> {
  const ligne = await prisma.contenuBrief.findFirst({
    where: { id: briefId },
    select: { brief: true },
  });
  return (ligne?.brief as { dossierVide?: unknown } | null | undefined)?.dossierVide === true;
}

async function relireFaits(jobId: string): Promise<ReadonlyArray<FaitSource> | null> {
  const brief = await ligneBrief(jobId);
  if (!brief) return null;
  const lignes = await prisma.contenuFait.findMany({
    where: { briefId: brief.id, statut: { not: "retire" } },
    orderBy: { createdAt: "asc" },
  });
  if (lignes.length === 0) return (await dossierMarqueVide(brief.id)) ? [] : null;
  const faits: FaitSource[] = [];
  for (const l of lignes) {
    // Une ligne illisible rend le dossier entier inutilisable : on repaie R3 plutôt que de rejouer à moitié.
    if (!l.datePublication || (l.confiance !== "haute" && l.confiance !== "moyenne")) return null;
    faits.push({
      enonce: l.enonce,
      valeur: l.valeur,
      extrait: l.extrait,
      url: l.url,
      editeur: l.editeur,
      datePublication: l.datePublication.toISOString().slice(0, 10),
      confiance: l.confiance,
      texteReference: false,
      ...(l.dateLecture ? { lueLe: l.dateLecture.toISOString().slice(0, 10) } : {}),
    });
  }
  return faits;
}

// ── Refus et journal ────────────────────────────────────────────────────────────────────────────

async function enregistrerRefus(jobId: string, l: LigneRefusChaine): Promise<void> {
  const brief = await ligneBrief(jobId);
  await prisma.contenuRefus.create({
    data: {
      jobId,
      briefId: brief?.id ?? null,
      tentative: l.tentative,
      role: l.role.slice(0, 40),
      code: l.code,
      critere: l.critere?.slice(0, 10) ?? null,
      detail: l.raison,
      sectionEnCause: l.section?.slice(0, 300) ?? null,
      preuve: l.preuve ?? null,
      coutDepenseUsd: l.coutUsd,
      versionPorte: l.versionPorte?.slice(0, 60) ?? null,
    },
  });
}

/** Dépense du registre pour ce contenu, par rôle de la chaîne (passages précédents). */
async function depensesAnterieures(jobId: string): Promise<Partial<Record<RoleChaine, number>>> {
  const sortie: Partial<Record<RoleChaine, number>> = {};
  for (const l of await lireDepensesParRoleDuJob(prisma, jobId)) {
    if ((ROLES_VOIE_API as ReadonlyArray<string>).includes(l.role)) {
      sortie[l.role as RoleChaine] = l.usd;
    }
  }
  return sortie;
}

async function journaliser(jobId: string, e: EvenementJournal): Promise<void> {
  // Nombres et codes seulement, jamais de texte de contenu.
  await logStep(jobId, "validation", `chaîne : ${e.etat}`, {
    cout_usd: e.coutUsd,
    par_role: e.parRole,
    ...(e.detail !== undefined ? { detail: e.detail } : {}),
  });
  if (e.etat === "abandonne" && !(await ecraseraitUneRelance(jobId))) {
    await prisma.contenuBrief.updateMany({ where: { jobId }, data: { statut: "abandonne" } });
  }
}

/** Refus du blog Claude qui MÉTENT le contenu en attente (plafonds, suspension, coupure), jamais un abandon. */
const REFUS_QUI_REPORTENT: ReadonlySet<string> = new Set([
  "eteint",
  "suspendu",
  "plafond_jour",
  "plafond_mois",
  "reserve_qualiopi",
  "juge_limite",
  "base_indisponible",
  "credit_refuse",
  "plafond_pilotage_jour",
  "plafond_pilotage_mois",
]);

/**
 * Plafond du jour ou du mois, suspension, coupure : le contenu est REPORTÉ (l'orchestrateur traite
 * `ChaineEteinteError` ainsi), jamais abandonné : le sujet du plan ne doit pas être brûlé par un
 * plafond. Une panne passagère du fournisseur (`panneDuFournisseur`) suit la même règle. `modele_interdit`, `config_invalide`, `plafond_job` et `plafond_appel` restent des erreurs franches.
 */
export function appelQuiReporte(appel: AppelModele): AppelModele {
  return async (requete) => {
    try {
      return await appel(requete);
    } catch (e) {
      if (e instanceof BlogClaudeRefusError && REFUS_QUI_REPORTENT.has(e.code)) {
        throw new ChaineEteinteError(`Blog Claude : ${e.code}`);
      }
      // Plafond du job entier : un abandon motivé (plafond atteint), pas une erreur inattendue.
      if (
        e instanceof BlogClaudeRefusError &&
        (e.code === "plafond_job" || e.code === "plafond_appel")
      ) {
        throw new PlafondAtteintError(e.message, requete.role);
      }
      const panne = panneDuFournisseur(e);
      if (panne !== null) {
        throw new ChaineEteinteError(`fournisseur momentanément indisponible : ${panne}`);
      }
      throw e;
    }
  };
}

/**
 * Lot 6 : la carte des requêtes est lue UNE fois. Illisible ou vide, la chaîne REPORTE le contenu
 * (`ChaineEteinteError`, coût 0, titre non écarté) : un « couvert partout » ferait abandonner tous
 * les titres sans alerte. Un `console.warn` JSON laisse la trace.
 */
export async function lireCarteOuReporter(
  charger: () => Promise<CarteRequetes>,
  contexte: { readonly jobId: string; readonly contentType: string },
): Promise<CarteRequetes> {
  const { carte, cause } = await lireCarteSansAlerte(charger);
  if (carte === null) {
    alerterCarteIndisponible(contexte, cause);
    throw new ChaineEteinteError(MESSAGE_CARTE_INDISPONIBLE);
  }
  return carte;
}

/** Lecture sans alerte : `carte` vaut null (et `cause` dit pourquoi) si elle est vide ou illisible. */
async function lireCarteSansAlerte(
  charger: () => Promise<CarteRequetes>,
): Promise<{ readonly carte: CarteRequetes | null; readonly cause: string }> {
  try {
    const c = await charger();
    return c.carte.size > 0 ? { carte: c, cause: "" } : { carte: null, cause: "carte vide" };
  } catch (e) {
    return { carte: null, cause: e instanceof Error ? e.message : "carte illisible" };
  }
}

function alerterCarteIndisponible(
  contexte: { readonly jobId: string; readonly contentType: string },
  cause: string,
): void {
  console.warn(
    JSON.stringify({
      evt: "chaine.carte_requetes_indisponible",
      jobId: contexte.jobId,
      contentType: contexte.contentType,
      cause,
    }),
  );
  // Alerte Telegram : sans elle, la carte vide reporte le job chaque jour sans que personne le sache.
  // Fire-and-forget : une alerte ne fait jamais échouer le job.
  void sendTelegram({
    tag: "MONITORING",
    body:
      `[chaine.carte_requetes_indisponible] carte des requêtes indisponible (${cause}). ` +
      `Job ${contexte.jobId} (${contexte.contentType}) reporté ; après ${NB_REPORTS_CARTE_MAX} reports ` +
      `consécutifs il passe en relecture humaine.`,
  }).catch(() => undefined);
}

/** Réglage de console, éteint par défaut ; illisible = éteint. */
async function publicationAutoChaineAllumee(): Promise<boolean> {
  try {
    return publicationAutoChaineActive(await readContentGenConfigDirect<unknown>("policies", {}));
  } catch {
    return false;
  }
}

/** Reports consécutifs « carte indisponible » tolérés avant de passer le job en `needs_review`. */
export const NB_REPORTS_CARTE_MAX = 3;

export const MESSAGE_CARTE_INDISPONIBLE = "carte des requêtes indisponible";

/** Les routes vivantes se lisent dans les sources : absentes (image sans `src/app`), pas de contrôle plutôt qu'une liste vide. */
function sourcesRoutesPresentes(): boolean {
  return existsSync(join(process.cwd(), "src/app/[locale]"));
}

/** Ports réels pour un job de génération du plan 365 (voie API). */
export async function creerPortsChaine(jobId: string, contentType: string): Promise<PortsChaine> {
  // Lecture PARESSEUSE : une carte vide ou illisible ne bloque que l'étape brief (seule à lire la
  // carte). La voie dépôt (relecture) et les reprises à brief déjà payé n'en dépendent pas : l'erreur
  // n'est levée qu'au premier appel de `urlCouvrante` / `pageProprietaire` / `pagesReelles`.
  const lecture = await lireCarteSansAlerte(chargerCarteRequetes);
  const carteLue: CarteRequetes | null = lecture.carte;
  let alerteEnvoyee = false;
  const carteOuLever = (): CarteRequetes => {
    if (carteLue === null) {
      // L'alerte ne part que la PREMIÈRE fois que la carte sert vraiment (étape brief).
      if (!alerteEnvoyee) {
        alerteEnvoyee = true;
        alerterCarteIndisponible({ jobId, contentType }, lecture.cause);
      }
      throw new ChaineEteinteError(MESSAGE_CARTE_INDISPONIBLE);
    }
    return carteLue;
  };
  const urlSite = urlSiteChaine();
  const hotesSite = hotesSiteChaine();
  // Contrôle d'existence : seulement interrupteur allumé ET sources présentes ; résultats mis en cache par chemin.
  const dejaVus = new Map<string, boolean>();
  const existe: ((chemin: string) => boolean) | undefined =
    pagesReellesActif() && sourcesRoutesPresentes()
      ? (chemin) => {
          let v = dejaVus.get(chemin);
          if (v === undefined) {
            v = pageExiste(chemin) === true;
            dejaVus.set(chemin, v);
          }
          return v;
        }
      : undefined;
  return {
    appel: appelQuiReporte(creerAppelModeleChaine(jobId, contentType)),
    // Interrupteur relu à chaque contenu (valeur exactement « true »).
    consignes: { conviction: guideConvictionActif(), registre: "direct" },
    exemplesRecents: (secteur) => lireExemplesRecentsSecteur(secteur, jobId),
    connaissances: lireConnaissancesInternes,
    maintenant: () => new Date(),
    urlSite,
    urlCouvrante: (requete) => carteOuLever().proprietaire(requete),
    pageProprietaire: (requete) => carteOuLever().proprietaire(requete),
    hotesSite,
    pagesReelles: (titre) =>
      pagesProchesDuTitre(carteOuLever().carte, titre, undefined, existe, hotesSite),
    testerLien: (url) => testerLienExterne(url),
    reparerAvantPorte: (entree) => reparerFormeAvantPorte(entree, contentType),
    appelerPorte: (entree) => appelerPorteReelle(jobId, contentType, entree),
    enregistrerRefus: (l) => enregistrerRefus(jobId, l),
    journaliser: (e) => journaliser(jobId, e),
    depensesAnterieures: () => depensesAnterieures(jobId),
    // Sur la voie API, le worker continue avec la sortie et pose lui-même `needs_review` et la
    // fiche de relecture : ce port ne confirme que le brief (idempotent), ne dépose rien.
    deposerEnRelecture: async (contenu) => {
      await prisma.contenuBrief.updateMany({
        where: { jobId, statut: "brouillon" },
        data: { statut: "valide" },
      });
      // C44 : un défaut de FOND non corrigé impose la relecture humaine : la fiche est posée tout de
      // suite, en attente, avec sa note. Le worker la retrouve ensuite (conflit d'unicité toléré).
      // Réglage « titres 2027 sans relecture » allumé et rien à signaler : le worker crée la fiche.
      const sansFiche = contenu.sansReserve === true && (await publicationAutoChaineAllumee());
      if (contenu.relectureObligatoire && !sansFiche) {
        const note =
          contenu.motifRelecture === "avis_a_nuancer"
            ? NOTE_RELECTURE_AVIS
            : NOTE_RELECTURE_OBLIGATOIRE;
        await prisma.reviewQueue.upsert({
          where: { jobId },
          create: { jobId, status: "pending", reviewNotes: note },
          update: { reviewNotes: note },
        });
      }
    },
    relireBrief: () => relireBrief(jobId),
    relireFaits: () => relireFaits(jobId),
    executionAbandonnee,
    memoriserBrief: (_id, brief) => memoriserBrief(jobId, brief),
    memoriserFaits: (_id, faits) => memoriserFaits(jobId, faits),
    memoriserArticle: (_id, article, reecritures, avis, autreMotif, preuves) =>
      memoriserArticle(jobId, article, reecritures, avis, autreMotif, preuves),
    memoriserVerdict: (_id, sortie) => memoriserVerdict(jobId, sortie),
    relireReprise: () => relireReprise(jobId),
    memoriserCorrectionAppelee: () => memoriserCorrectionAppelee(jobId),
    relireCorrectionAppelee: () => relireCorrectionAppelee(jobId),
    memoriserDepotSecours: (_id, contenu) => memoriserDepotSecours(jobId, contenu),
    relireDepotSecours: () => relireDepotSecours(jobId),
    verifierAvantEcriture: () => verifierAvantEcriture(),
  };
}
