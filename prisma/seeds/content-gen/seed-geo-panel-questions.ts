/**
 * Panel GEO (P11) : pose la liste VALIDÉE par Will le 29/11/2026 dans `ContentGenConfig`
 * (clé `geo_panel_questions`). CRÉATION SEULEMENT : si la clé existe déjà, rien n'est écrit,
 * ni écrasé ni supprimé (la liste a pu être éditée dans la console).
 * La liste vient de `LISTE_PROPOSEE` (import, pas de recopie) ; l'activation reste à `geo_panel`.
 */
import type { PrismaClient } from "../../generated/client";
import {
  LISTE_PROPOSEE,
  type ListeQuestionsPanel,
} from "../../../src/server/content-gen/seo/panel-geo/panel-questions";
import { CLE_CONFIG_PILOTAGE } from "../../../src/server/seo-pilotage/interrupteur";

export const CLE_QUESTIONS_PANEL = "geo_panel_questions";
export const VERSION_QUESTIONS_VALIDEES = "2026-11-29";

/** Valeur à écrire : les questions de la liste proposée, marquées validées. */
export function construireListeValidee(): ListeQuestionsPanel {
  return {
    version: VERSION_QUESTIONS_VALIDEES,
    validee: true,
    questions: LISTE_PROPOSEE.questions.map((q) => ({ id: q.id, texte: q.texte })),
  };
}

export const CLE_PANEL = "geo_panel";

async function creerSiAbsente(
  prisma: Pick<PrismaClient, "contentGenConfig">,
  key: string,
  value: unknown,
  description: string,
): Promise<boolean> {
  const existante = await prisma.contentGenConfig.findUnique({
    where: { key },
    select: { key: true },
  });
  if (existante) return false;
  await prisma.contentGenConfig.create({ data: { key, value: value as never, description } });
  return true;
}

/** Crée la clé des questions si absente. Renvoie `true` si créée, `false` si une valeur existait déjà. */
export function seedGeoPanelQuestions(prisma: Pick<PrismaClient, "contentGenConfig">) {
  return creerSiAbsente(
    prisma,
    CLE_QUESTIONS_PANEL,
    construireListeValidee(),
    "Panel GEO : 30 questions validées par Will le 29/11/2026",
  );
}

/**
 * Allume le panel (`geo_panel` = { actif: true }, seul champ lu par panel.ts) SEULEMENT si la clé
 * est absente : si Will l'a éteinte (actif: false), on ne la rallume jamais.
 */
export function seedGeoPanelActif(prisma: Pick<PrismaClient, "contentGenConfig">) {
  return creerSiAbsente(
    prisma,
    CLE_PANEL,
    { actif: true },
    "Panel GEO : actif (accord de Will, 29/11/2026)",
  );
}

/**
 * Pose `pilotage_seo` = { mode: "proposition" } SEULEMENT si la clé est absente : un mode choisi
 * ensuite (observation, auto_borne) n'est jamais écrasé.
 */
export function seedPilotageSeoMode(prisma: Pick<PrismaClient, "contentGenConfig">) {
  return creerSiAbsente(
    prisma,
    CLE_CONFIG_PILOTAGE,
    { mode: "proposition" },
    "Pilotage SEO : mode proposition (accord de Will, 29/11/2026)",
  );
}
