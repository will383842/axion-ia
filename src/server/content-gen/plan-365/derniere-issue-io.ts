/**
 * Plan 365 — dernière issue du tick, mémorisée dans la table de réglages du générateur
 * (`ContentGenConfig`, aucune migration) et lue par l'écran. Nombres, codes et identifiants de
 * sujet seulement : jamais de texte de contenu.
 */

import { prisma } from "@/lib/prisma";
import type { IssueTickDetaillee, IssueTickPlan365 } from "./plan-365";

export const CLE_DERNIERE_ISSUE_PLAN_365 = "plan365_derniere_issue";

export interface DerniereIssuePlan365 {
  readonly issue: IssueTickPlan365;
  readonly id: string | null;
  readonly detail: string | null;
  /** Jour de Paris du tick. */
  readonly jour: string;
  /** Instant du tick (ISO 8601, UTC). */
  readonly heure: string;
}

export async function enregistrerDerniereIssuePlan365(
  r: IssueTickDetaillee,
  jour: string,
  maintenant: Date,
): Promise<void> {
  const value: DerniereIssuePlan365 = {
    issue: r.issue,
    id: r.id ?? null,
    detail: r.detail ? r.detail.slice(0, 300) : null,
    jour,
    heure: maintenant.toISOString(),
  };
  await prisma.contentGenConfig.upsert({
    where: { key: CLE_DERNIERE_ISSUE_PLAN_365 },
    create: { key: CLE_DERNIERE_ISSUE_PLAN_365, value: value as never, updatedBy: "plan-365" },
    update: { value: value as never, updatedBy: "plan-365" },
  });
}

/** Lecture pour l'écran ; `null` si aucun tick n'a encore rendu d'issue, ou valeur illisible. */
export async function lireDerniereIssuePlan365(): Promise<DerniereIssuePlan365 | null> {
  const l = await prisma.contentGenConfig.findUnique({
    where: { key: CLE_DERNIERE_ISSUE_PLAN_365 },
    select: { value: true },
  });
  const v = l?.value;
  if (typeof v !== "object" || v === null || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  if (
    typeof o["issue"] !== "string" ||
    typeof o["jour"] !== "string" ||
    typeof o["heure"] !== "string"
  ) {
    return null;
  }
  return {
    issue: o["issue"] as IssueTickPlan365,
    id: typeof o["id"] === "string" ? o["id"] : null,
    detail: typeof o["detail"] === "string" ? o["detail"] : null,
    jour: o["jour"],
    heure: o["heure"],
  };
}
