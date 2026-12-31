"use server";

// Score IA TPE-PME — ajout VOLONTAIRE des réponses à l'Observatoire.
// Plan V2-10 §4. Ce qui est écrit : les 15 réponses, la source, la version du texte de
// consentement, l'empreinte du code de retrait, la date TRONQUÉE AU JOUR. Jamais :
// IP, empreinte d'IP, e-mail, agent navigateur, score, référent, identifiant (visitorId null).
// Double verrou : sans `consentement === true` ET version en vigueur, rien n'est écrit.

import * as Sentry from "@sentry/nextjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  CompanySize,
  RespondentRole,
  MaturityLevel,
  CompetitorsUseAi,
  HasStrategy,
  AnnualBudget,
  TimeSavedPerDay,
  RgpdConcern,
  TeamTrained,
  InvestmentIntent,
  Locale,
} from "../../../../prisma/generated/client";
import { checkRateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/client-ip";
import { hashIp } from "@/lib/security/ip-hash";
import { verifyTurnstile } from "@/lib/turnstile";
import {
  USE_CASE_VALUES,
  TOOL_VALUES,
  BARRIERS_MAX_SELECTIONS,
} from "@/content/observatoire/questions";
import {
  BARRIER_VALUES_SCORE,
  REGION_SLUGS_SCORE,
  SECTOR_SLUGS_SCORE,
} from "@/lib/score-ia-pme/libelles";
import {
  CONSENT_VERSION,
  QUESTIONNAIRE_VERSION,
  RATE_LIMIT_PREFIX,
  SOURCE_SCORE,
  SOURCE_SCORE_NON_VERIFIEE,
} from "@/lib/score-ia-pme/constantes";
import { MESSAGE_NON_GARDE, retenirEnvoiPiege } from "@/server/securite/envois-pieges";

export type AjoutObservatoireState = { ok: true } | { ok: false; error: string };

const MIN_FILL_MS = 3000;

const sectorSchema = z.string().refine((s) => SECTOR_SLUGS_SCORE.includes(s), "secteur invalide");
const regionSchema = z.string().refine((s) => REGION_SLUGS_SCORE.includes(s), "région invalide");

/** « none » est exclusif : seul, ou absent. */
const choixExclusif = <T extends readonly [string, ...string[]]>(valeurs: T, max: number) =>
  z
    .array(z.enum(valeurs))
    .min(1)
    .max(max)
    .refine((a) => !a.includes("none") || a.length === 1, "« none » est exclusif")
    .refine((a) => new Set(a).size === a.length, "doublon");

const inputSchema = z
  .object({
    companySize: z.nativeEnum(CompanySize),
    sector: sectorSchema,
    region: regionSchema,
    respondentRole: z.nativeEnum(RespondentRole),
    maturityLevel: z.nativeEnum(MaturityLevel),
    competitorsUseAi: z.nativeEnum(CompetitorsUseAi),
    hasStrategy: z.nativeEnum(HasStrategy),
    useCases: choixExclusif(USE_CASE_VALUES, USE_CASE_VALUES.length),
    tools: choixExclusif(TOOL_VALUES, TOOL_VALUES.length),
    annualBudget: z.nativeEnum(AnnualBudget),
    // « none » (Aucun frein particulier) : exclusif, accepté par le Score seulement.
    barriers: choixExclusif(BARRIER_VALUES_SCORE, BARRIERS_MAX_SELECTIONS),
    timeSavedPerDay: z.nativeEnum(TimeSavedPerDay),
    rgpdConcern: z.nativeEnum(RgpdConcern),
    teamTrained: z.nativeEnum(TeamTrained),
    investmentIntent: z.nativeEnum(InvestmentIntent),
    locale: z.nativeEnum(Locale).optional(),
    // Consentement : double verrou serveur.
    consentement: z.literal(true),
    consentVersion: z.literal(CONSENT_VERSION),
    // SHA-256 (hex) du code de retrait, calculé dans le navigateur.
    codeRetraitHash: z.string().regex(/^[0-9a-f]{64}$/),
    /** Facultatif : sans jeton vérifié, la réponse est enregistrée et marquée. */
    turnstileToken: z.string().max(4096).optional(),
    // Anti-spam (non persistés)
    website: z.string().optional(),
    startedAt: z.number().optional(),
  })
  .strict();

/** Date tronquée au jour (00:00:00.000 UTC) : évite le recoupement avec les journaux d'accès. */
function auJour(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

export async function ajouterALObservatoire(input: unknown): Promise<AjoutObservatoireState> {
  try {
    const parsed = inputSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "Réponses invalides." };
    const data = parsed.data;

    // Champ invisible ou délai trop court : rien dans les chiffres, l'envoi est gardé à part.
    const retenu = { anonyme: true, codeRetraitHash: data.codeRetraitHash };
    if (data.website && data.website.trim().length > 0) {
      // Gardé et marqué « à vérifier », jamais jeté.
      return (await retenirEnvoiPiege("score-observatoire", data.website, data, retenu))
        ? { ok: true }
        : { ok: false, error: MESSAGE_NON_GARDE };
    }
    if (typeof data.startedAt === "number" && Date.now() - data.startedAt < MIN_FILL_MS) {
      return (await retenirEnvoiPiege("score-observatoire", undefined, data, {
        ...retenu,
        motif: "delai",
      }))
        ? { ok: true }
        : { ok: false, error: MESSAGE_NON_GARDE };
    }

    // Limite de débit par EMPREINTE d'IP (jamais l'IP en clair dans la clé Redis).
    const ip = await getClientIp();
    // Sans IP lisible, tout le monde partage le seau « inconnu » : sa limite est plus large
    // (filet global, pas une limite par personne), comme au Baromètre.
    const empreinte = hashIp(ip);
    const connexion = empreinte ?? "inconnu";
    const trop = { ok: false as const, error: "Trop de tentatives. Merci de réessayer plus tard." };

    // Anti-martèlement, avant la vérification : large.
    const essais = await checkRateLimit(`${RATE_LIMIT_PREFIX}:essai:${connexion}`, {
      limit: empreinte ? 30 : 120,
      windowSec: 600,
    });
    if (!essais.allowed) return trop;

    // Turnstile, souple : une vraie personne n'est jamais bloquée. Sans vérification, la réponse
    // est enregistrée, marquée et écartée des chiffres publiés.
    const verifie = await verifyTurnstile(data.turnstileToken, ip).catch(() => false);

    // Limite d'ENVOIS : plus large si vérifié, pour ne pas gêner les collègues.
    const envois = await checkRateLimit(
      verifie
        ? `${RATE_LIMIT_PREFIX}:${connexion}`
        : `${RATE_LIMIT_PREFIX}:non-verifie:${connexion}`,
      { limit: empreinte ? (verifie ? 12 : 5) : 60, windowSec: 600 },
    );
    if (!envois.allowed) return trop;

    const jour = auJour(new Date());
    const rawAnswers = {
      companySize: data.companySize,
      sector: data.sector,
      region: data.region,
      respondentRole: data.respondentRole,
      maturityLevel: data.maturityLevel,
      competitorsUseAi: data.competitorsUseAi,
      hasStrategy: data.hasStrategy,
      useCases: data.useCases,
      tools: data.tools,
      annualBudget: data.annualBudget,
      barriers: data.barriers,
      timeSavedPerDay: data.timeSavedPerDay,
      rgpdConcern: data.rgpdConcern,
      teamTrained: data.teamTrained,
      investmentIntent: data.investmentIntent,
      _questionnaire: QUESTIONNAIRE_VERSION,
    };

    await prisma.barometerResponse.create({
      data: {
        locale: data.locale ?? Locale.fr,
        visitorId: null,
        companySize: data.companySize,
        sector: data.sector,
        region: data.region,
        respondentRole: data.respondentRole,
        maturityLevel: data.maturityLevel,
        competitorsUseAi: data.competitorsUseAi,
        hasStrategy: data.hasStrategy,
        annualBudget: data.annualBudget,
        timeSavedPerDay: data.timeSavedPerDay,
        rgpdConcern: data.rgpdConcern,
        teamTrained: data.teamTrained,
        satisfaction: null,
        investmentIntent: data.investmentIntent,
        useCases: data.useCases,
        tools: data.tools,
        barriers: data.barriers,
        rawAnswers,
        submittedAt: jour,
        createdAt: jour,
        source: verifie ? SOURCE_SCORE : SOURCE_SCORE_NON_VERIFIEE,
        consentVersion: CONSENT_VERSION,
        codeRetraitHash: data.codeRetraitHash,
      },
    });
    return { ok: true };
  } catch (e) {
    // Aucun `extra` ni contexte de requête : les réponses ne vont jamais dans Sentry.
    Sentry.captureException(e, { tags: { area: "score-ia-pme", action: "ajouter" } });
    return { ok: false, error: "Une erreur est survenue. Rien n'a été enregistré." };
  }
}
