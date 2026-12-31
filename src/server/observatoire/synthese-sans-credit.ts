/**
 * Synthèse de l'observatoire quand le compte du fournisseur n'a plus de crédit : on retient la
 * panne (table `settings`, aucune migration) pour n'essayer qu'une fois par jour et ne la signaler
 * qu'une fois.
 *
 * ⚠️ Atteint par le WORKER (tsx, hors Next) : aucun `server-only` ici.
 *
 * Fail-soft : base illisible = comportement d'avant (on essaie, on signale).
 */

import { prisma } from "@/lib/prisma";

const CLE = "observatoire.synthese.sans-credit";
/** Sans échec constaté depuis ce délai, la panne est tenue pour finie : la suivante se resignale. */
const OUBLI_MS = 3 * 24 * 60 * 60 * 1000;

interface Panne {
  readonly depuis: string;
  readonly dernierEssai: string;
}

async function lire(): Promise<Panne | null> {
  try {
    const ligne = await prisma.setting.findUnique({ where: { key: CLE }, select: { value: true } });
    const v = ligne?.value as Partial<Panne> | null | undefined;
    if (typeof v?.depuis !== "string" || typeof v.dernierEssai !== "string") return null;
    return Date.now() - Date.parse(v.dernierEssai) < OUBLI_MS
      ? { depuis: v.depuis, dernierEssai: v.dernierEssai }
      : null;
  } catch {
    return null;
  }
}

async function ecrire(value: Panne | Record<string, never>): Promise<void> {
  try {
    await prisma.setting.upsert({
      where: { key: CLE },
      create: {
        key: CLE,
        value: { ...value },
        description: "Observatoire : synthèse en attente de crédit chez le fournisseur.",
      },
      update: { value: { ...value } },
    });
  } catch {
    console.warn("[observatoire] état « sans crédit » non enregistré");
  }
}

/** `essaiDuJour` : une tentative a déjà échoué aujourd'hui (jour UTC). */
export async function lirePanneCredit(): Promise<{ essaiDuJour: boolean } | null> {
  const p = await lire();
  if (!p) return null;
  return { essaiDuJour: p.dernierEssai.slice(0, 10) === new Date().toISOString().slice(0, 10) };
}

/** Note l'échec ; `true` s'il s'agit du premier constat de la panne (à signaler). */
export async function noterPanneCredit(): Promise<boolean> {
  const avant = await lire();
  const maintenant = new Date().toISOString();
  await ecrire({ depuis: avant?.depuis ?? maintenant, dernierEssai: maintenant });
  return avant === null;
}

export async function effacerPanneCredit(): Promise<void> {
  if (await lire()) await ecrire({});
}
