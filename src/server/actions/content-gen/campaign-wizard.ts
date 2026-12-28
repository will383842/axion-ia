/**
 * Content Generator — Campaign wizard server action (Sprint v7 Phase 3 commit 1).
 *
 * Crée une CoverageCampaign à partir des 4 steps wizard /content-gen/campaigns/new :
 *   Step 1 : Verticale (5 services Axion-IA)
 *   Step 2 : Nom + volume (dailyArticles, totalTargetCount) + scope villes
 *   Step 3 : Mix contenu (9 sliders ContentType actuels — pas encore les 19
 *            de Phase 8 qui ajoute long_tail / case_study_local / etc.)
 *   Step 4 : Récap + Brouillon (status=draft) ou Lancer (status=running)
 *
 * Auth + rate-limit + audit log + Sentry + revalidatePath conformes §6.2 et §9.2.
 */

"use server";

import * as Sentry from "@sentry/nextjs";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { logActivity } from "@/server/content-gen/shared/activity-log";
import { campagneDejaCreee } from "@/features/console-contenus/campagnes/garde-envoi";
import { lireContexteNouvelle } from "@/features/console-contenus/campagnes/lire-nouvelle";
import {
  chiffresDepense,
  controlerActivation,
} from "@/server/content-gen/campaigns/controle-lancement-pur";
import {
  ecrireTitres,
  poidsBlogFromTitreSeul,
} from "@/server/content-gen/campaigns/titres-campagne";
import { avecVerrouLancement } from "@/server/content-gen/campaigns/lancement";
import {
  evaluerDepense,
  journalConfirmation,
  jugerConfirmation,
  messageConfirmation,
  totalEnHausse,
  type AvertissementDepense,
} from "@/server/content-gen/campaigns/confirmation-depense";

import { requireAdminWriteRateLimited } from "./_auth";

// ─── Helpers ────────────────────────────────────────────────────────────────

function adminBase(): string {
  return `/fr/${process.env.ADMIN_URL_PREFIX ?? "admin"}/content-gen/coverage`;
}

// ─── Constantes ContentType — Sprint v7 Phase 8 (21 sliders 6 sections) ────
// Source de vérité : `./campaign-wizard-constants.ts` (sans "use server" pour
// importable côté tests vitest sans chaîne next-auth → next/server).

// Note : les constantes (WIZARD_CONTENT_TYPES, WIZARD_SECTIONS, WizardContentType)
// doivent être importées DIRECTEMENT depuis "./campaign-wizard-constants" — un
// fichier "use server" ne peut exporter que des fonctions async (contrainte Next 16).
import {
  WIZARD_CONTENT_TYPES,
  WIZARD_SERVICE_SECTORS,
  WIZARD_SEARCH_INTENTS,
} from "./campaign-wizard-constants";
import { CLIENT_SECTOR_SLUGS } from "@/content/sectors";

// ─── Zod schema (validation Step 4 submit) ──────────────────────────────────

const SERVICE_SECTOR_VALUES = WIZARD_SERVICE_SECTORS.map((s) => s.value) as unknown as [
  string,
  ...string[],
];
const SEARCH_INTENT_VALUES = WIZARD_SEARCH_INTENTS.map((s) => s.value) as unknown as [
  string,
  ...string[],
];
const CLIENT_SECTOR_VALUES = [...CLIENT_SECTOR_SLUGS] as unknown as [string, ...string[]];
// Clé audienceMix « SIZE:ORG » (axe 5). SIZE ∈ enum CompanySize, ORG ∈ enum
// OrganisationType (schema.prisma) — validés strictement : un ORG hors enum
// ferait échouer l'insert du job en silence (cast non vérifié côté orchestrateur).
const COMPANY_SIZE_VALUES = ["TPE", "PME", "ETI", "GRANDE_ENTREPRISE"] as const;
const ORGANISATION_TYPE_VALUES = [
  "entreprise_privee",
  "ecole",
  "universite",
  "mairie",
  "collectivite",
  "hopital",
  "association",
  "comite_entreprise",
  "opco",
  "carsat",
  "etablissement_public",
  "autre",
] as const;
const COMPANY_SIZE_SET: ReadonlySet<string> = new Set(COMPANY_SIZE_VALUES);
const ORG_TYPE_SET: ReadonlySet<string> = new Set(ORGANISATION_TYPE_VALUES);
function isValidAudienceKey(key: string): boolean {
  const [size, org, extra] = key.split(":");
  return (
    extra === undefined && !!size && !!org && COMPANY_SIZE_SET.has(size) && ORG_TYPE_SET.has(org)
  );
}

/** Record pondéré à vocabulaire fermé : ≥ 1 pondération > 0 (proportions). */
function weightedEnumRecord(values: [string, ...string[]]) {
  return z
    .record(z.enum(values), z.number().int().min(0).max(1000))
    .refine((w) => Object.values(w).reduce((s, v) => s + (v ?? 0), 0) > 0, {
      message: "au moins une pondération > 0",
    });
}

const WizardInputSchema = z
  .object({
    serviceSector: z.enum([
      "interventions_formations",
      "audits",
      "implementations",
      "un_a_un",
      "sites_web_augmentes",
    ]),
    name: z.string().min(2).max(120),
    dailyArticles: z.number().int().min(1).max(1000),
    // Cible totale de la campagne. Absente : `dailyArticles × 30` (comportement historique).
    totalTargetCount: z.number().int().min(1).max(10_000).optional(),
    // Coût estimé affiché au récapitulatif (facultatif ; enregistré tel quel sur la campagne).
    estimatedCostUsd: z.number().min(0).max(100_000).optional(),
    targetPerCity: z.number().int().min(1).max(200),
    villeScopeMode: z.enum(["global_queue", "custom_subset"]),
    customVilleSlugs: z.array(z.string().min(1).max(120)).max(2200),
    startDate: z.string().datetime().optional(),
    endDate: z.string().datetime().optional(),
    mixMode: z.enum(["percentage", "manual"]),
    contentTypeWeights: z
      .record(z.enum(WIZARD_CONTENT_TYPES), z.number().int().min(0).max(1000))
      .refine((w) => Object.values(w).reduce((s, v) => s + v, 0) > 0, {
        message: "Au moins un slider doit être > 0",
      }),
    // ── Axes multi-axes (tous optionnels → rétro-compat) ─────────────────────
    // Axe 2 — % activité (sinon singleton serviceSector). Proportions (sampleWeighted
    // normalise par la somme), pas besoin de = 100.
    serviceSectorWeights: weightedEnumRecord(SERVICE_SECTOR_VALUES).optional(),
    // Axe 3 — % secteur client (santé/BTP/juridique…). Réveille la pain-matrix.
    targetSecteurWeights: weightedEnumRecord(CLIENT_SECTOR_VALUES).optional(),
    // Axe 4 — % intention de recherche (sinon fallback global console).
    searchIntentMix: weightedEnumRecord(SEARCH_INTENT_VALUES).optional(),
    // Axe 5 — % audience « SIZE:ORG » (sinon { default: 100 }).
    audienceMix: z
      .record(z.string(), z.number().int().min(0).max(1000))
      .refine((w) => Object.keys(w).every(isValidAudienceKey), {
        message: "clé audienceMix invalide (attendu « SIZE:ORG » avec SIZE/ORG des enums)",
      })
      .refine((w) => Object.values(w).reduce((s, v) => s + (v ?? 0), 0) > 0, {
        message: "au moins une audience > 0",
      })
      .optional(),
    // Axe 6 — ville & alentours.
    villeSurroundingMode: z.enum(["none", "radius", "same_departement"]).default("none"),
    villeSurroundingRadiusKm: z.number().int().min(5).max(200).optional(),
    // Axe 8 — durée fixe ou illimitée.
    durationMode: z.enum(["fixed", "unlimited"]).default("fixed"),
    action: z.enum(["draft", "launch"]),
    // Campagne à titres : rangée avec la campagne, en BROUILLON seulement (le lancement passe par
    // l'écran « Lancer », qui contrôle la liste).
    listeTitres: z
      .object({
        offre: z.string().max(60).nullable(),
        titres: z.array(z.string().min(1).max(200)).min(1).max(200),
      })
      .strict()
      .optional(),
    // Case « Je confirme cette dépense » et montants montrés (lancement seulement).
    confirmationDepense: z
      .object({ confirmee: z.boolean(), montants: z.string().max(200) })
      .strict()
      .optional(),
  })
  .strict()
  .superRefine((input, ctx) => {
    if (input.villeScopeMode === "custom_subset" && input.customVilleSlugs.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["customVilleSlugs"],
        message: "custom_subset requiert au moins 1 ville sélectionnée",
      });
    }
    if (
      input.listeTitres &&
      (input.action !== "draft" ||
        input.durationMode !== "fixed" ||
        !poidsBlogFromTitreSeul(input) ||
        input.totalTargetCount !== input.listeTitres.titres.length)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["listeTitres"],
        message:
          "une liste de titres exige un brouillon blog_from_title, à durée fixe, d'autant d'articles que de titres",
      });
    }
    if (input.mixMode === "percentage") {
      const sum = Object.values(input.contentTypeWeights).reduce((s, v) => s + v, 0);
      if (Math.abs(sum - 100) > 1) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["contentTypeWeights"],
          message: `mode percentage : somme sliders doit = 100 (actuel : ${sum})`,
        });
      }
    }
  });

export type CampaignWizardInput = z.infer<typeof WizardInputSchema>;

export type CampaignWizardResult =
  | {
      readonly ok: true;
      readonly campaignId: string;
      readonly status: "draft" | "running" | "scheduled";
    }
  | {
      readonly ok: false;
      readonly message: string;
      /** Dépense à confirmer avant de recommencer. */
      readonly confirmation?: AvertissementDepense | null;
    };

/** Types qui n'ont de sens qu'ancrés sur une ville précise. */
const TYPES_PUREMENT_LOCAUX: ReadonlySet<string> = new Set(["case_study_local", "faq_geo"]);

/** Vrai si tous les types pondérés (> 0) sont purement locaux. */
function estCampagnePurementLocale(weights: Record<string, number | undefined>): boolean {
  const actifs = Object.entries(weights).filter(([, w]) => (w ?? 0) > 0);
  return actifs.length > 0 && actifs.every(([t]) => TYPES_PUREMENT_LOCAUX.has(t));
}

// ─── Action ─────────────────────────────────────────────────────────────────

export async function createCampaignFromWizard(rawInput: unknown): Promise<CampaignWizardResult> {
  const session = await requireAdminWriteRateLimited("campaign-wizard-create", {
    limit: 10,
    windowSec: 60,
  });
  const input = WizardInputSchema.parse(rawInput);

  // Refus métier : renvoyé (jamais levé) pour que le message arrive jusqu'à l'écran.
  const maintenant = new Date();
  const debut = input.startDate ? new Date(input.startDate) : null;
  if (input.endDate) {
    const fin = new Date(input.endDate);
    if (debut && fin.getTime() <= debut.getTime()) {
      return { ok: false, message: "La date de fin doit être après la date de début." };
    }
    if (fin.getTime() <= maintenant.getTime()) {
      return { ok: false, message: "La date de fin est déjà passée." };
    }
  }
  // Types purement locaux : sans ville choisie, l'orchestrateur ne produit que
  // des articles nationaux, que ces types ne savent pas rédiger. Refus net.
  // Hors « villes choisies », des villes restées dans le formulaire ne sont pas utilisées.
  const sansVille = input.villeScopeMode !== "custom_subset" || input.customVilleSlugs.length === 0;
  if (sansVille && estCampagnePurementLocale(input.contentTypeWeights)) {
    return {
      ok: false,
      message:
        "Ce contenu local a besoin d'au moins une ville : choisissez une ou plusieurs villes (étape 3).",
    };
  }
  // « Lancer » avec une date de début future : la campagne est programmée, pas démarrée.
  const programmee =
    input.action === "launch" && debut !== null && debut.getTime() > maintenant.getTime();
  const statutCree = input.action === "draft" ? "draft" : programmee ? "scheduled" : "running";

  // Campagne créée par cet appel, et journal déjà écrit ou non (sert si la transaction échoue).
  let creee: { id: string; status: string } | undefined;
  let journalEcrit = false;
  const journaliser = async (id: string, status: string): Promise<void> => {
    await logActivity({
      session,
      action:
        input.action === "launch" ? "content-gen.campaign.launch" : "content-gen.campaign.draft",
      targetType: "CoverageCampaign",
      targetId: id,
      changes: {
        name: input.name,
        serviceSector: input.serviceSector,
        dailyArticles: input.dailyArticles,
        villeScopeMode: input.villeScopeMode,
        customSubsetSize: input.customVilleSlugs.length,
        mixMode: input.mixMode,
        // Axes multi-axes activés (traçabilité).
        serviceSectorMixKeys: input.serviceSectorWeights
          ? Object.keys(input.serviceSectorWeights).length
          : 0,
        targetSecteurMixKeys: input.targetSecteurWeights
          ? Object.keys(input.targetSecteurWeights).length
          : 0,
        searchIntentMixKeys: input.searchIntentMix ? Object.keys(input.searchIntentMix).length : 0,
        audienceMixKeys: input.audienceMix ? Object.keys(input.audienceMix).length : 0,
        villeSurroundingMode: input.villeSurroundingMode,
        durationMode: input.durationMode,
        ...(input.listeTitres ? { nbTitres: input.listeTitres.titres.length } : {}),
        status,
        ...journalConfirmation(confirme),
      },
    });
    journalEcrit = true;
  };
  const reponse = (id: string, status: string): CampaignWizardResult => ({
    ok: true,
    campaignId: id,
    status: status === "running" ? "running" : status === "scheduled" ? "scheduled" : "draft",
  });

  let confirme: AvertissementDepense | null = null;
  const creer = async (): Promise<CampaignWizardResult> => {
    const totalTargetCount = input.totalTargetCount ?? input.dailyArticles * 30;
    // Axe 5 — audience pilotée par la campagne si fournie, sinon défaut historique.
    const audienceMix =
      input.audienceMix && Object.keys(input.audienceMix).length > 0
        ? input.audienceMix
        : { default: 100 };
    const typeDistribution = input.contentTypeWeights as Record<string, number>;

    const creation = {
      data: {
        name: input.name,
        status: statutCree,
        scope: "ville",
        // Activité « primaire » = fallback rétro-compat + catégorisation. L'axe 2
        // (serviceSectorWeights) prime à l'échantillonnage par job s'il est fourni.
        serviceSector: input.serviceSector,
        totalTargetCount,
        typeDistribution: typeDistribution as never,
        audienceMix: audienceMix as never,
        dailyArticles: input.dailyArticles,
        ...(input.estimatedCostUsd !== undefined
          ? { estimatedCostUsd: input.estimatedCostUsd }
          : {}),
        villeScopeMode: input.villeScopeMode,
        customVilleSlugs: input.customVilleSlugs,
        mixMode: input.mixMode,
        contentTypeWeights: input.contentTypeWeights as never,
        // ── Axes multi-axes (conditionnels : NULL = comportement historique) ──
        ...(input.serviceSectorWeights
          ? { serviceSectorWeights: input.serviceSectorWeights as never }
          : {}),
        ...(input.targetSecteurWeights
          ? { targetSecteurWeights: input.targetSecteurWeights as never }
          : {}),
        ...(input.searchIntentMix ? { searchIntentMix: input.searchIntentMix as never } : {}),
        villeSurroundingMode: input.villeSurroundingMode,
        ...(input.villeSurroundingRadiusKm
          ? { villeSurroundingRadiusKm: input.villeSurroundingRadiusKm }
          : {}),
        durationMode: input.durationMode,
        ...(input.startDate ? { startDate: new Date(input.startDate) } : {}),
        ...(input.endDate ? { endDate: new Date(input.endDate) } : {}),
        createdBy: session.userId,
        ...(statutCree === "running" ? { startedAt: maintenant } : {}),
      },
      select: { id: true, status: true },
    } as const;
    // Campagne et liste de titres ensemble ou pas du tout : sans sa clé, une campagne à titres se
    // lancerait comme une `blog_from_title` ordinaire (dépense sur des sujets non choisis).
    const liste = input.listeTitres;
    const campaign = liste
      ? await prisma.$transaction(async (tx) => {
          const c = await tx.coverageCampaign.create(creation);
          await ecrireTitres(tx, c.id, liste, session.userId);
          return c;
        })
      : await prisma.coverageCampaign.create(creation);

    creee = campaign;

    revalidatePath(adminBase());
    revalidatePath(`${adminBase()}/${campaign.id}`);
    await journaliser(campaign.id, campaign.status);
    return reponse(campaign.id, campaign.status);
  };

  try {
    // Brouillon : SANS verrou (le formulaire court l'appelle déjà sous ce verrou).
    if (input.action === "draft") return await creer();
    return await avecVerrouLancement(async (tx) => {
      if (await campagneDejaCreee(tx, [input], maintenant)) {
        return {
          ok: false as const,
          message:
            "Une campagne du même nom et de la même date de début vient d'être créée : rien n'a été recréé. Vérifiez la liste des campagnes.",
        };
      }
      const aControler = {
        status: "draft",
        dailyArticles: input.dailyArticles,
        totalTargetCount: input.totalTargetCount ?? input.dailyArticles * 30,
        generatedCount: 0,
        nonEcrits: 0,
        durationMode: input.durationMode,
      };
      const contexte = await lireContexteNouvelle(maintenant, tx);
      const controle = controlerActivation(aControler, contexte);
      if (!controle.ok) {
        return {
          ok: false as const,
          message: `Campagne non lancée : ${controle.message} Vous pouvez cliquer « Enregistrer en brouillon ».`,
        };
      }
      // Un total plus élevé que celui affiché est redemandé, avertissement ou non.
      const chiffres = chiffresDepense(aControler, contexte, controle.autres, controle.rythme);
      const avertissement = totalEnHausse(input.confirmationDepense, chiffres.maxUsd)
        ? evaluerDepense({ ...chiffres, totalEnHausse: true })
        : controle.avertissement;
      const verdict = jugerConfirmation(avertissement, input.confirmationDepense);
      if (verdict !== "ok") {
        return {
          ok: false as const,
          message: messageConfirmation(verdict),
          confirmation: avertissement,
        };
      }
      confirme = avertissement;
      return creer();
    });
  } catch (e) {
    Sentry.captureException(e, {
      tags: { area: "content-gen", action: "createCampaignFromWizard" },
    });
    // La création passe hors transaction : si la campagne existe, c'est un succès.
    if (creee) {
      const reelle = await prisma.coverageCampaign.findUnique({
        where: { id: creee.id },
        select: { id: true, status: true },
      });
      if (reelle) {
        if (!journalEcrit) await journaliser(reelle.id, reelle.status);
        return reponse(reelle.id, reelle.status);
      }
    }
    throw e;
  }
}
