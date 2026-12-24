/**
 * Retraits du plan du site décidés par K10-auto : lecture et filtre. Lu par `app/sitemap.ts`.
 *
 * ÉTEINT PAR DÉFAUT : sans `SEO_CORRECTIONS_AUTO_ENABLED="true"` (site), rien n'est lu et le plan est
 * inchangé. Éteindre l'interrupteur remet donc TOUTES les adresses au plan (retour arrière global).
 * Aucune page n'est supprimée ni modifiée : seule sa déclaration au plan disparaît.
 */
export const CLE_PLAN_RETRAITS = "seo:plan-retraits";

export interface RetraitPlan {
  readonly chemin: string;
  readonly cible: string;
  readonly le: string;
  /** Motif du retrait : `introuvable_404`, `redirection` ou `noindex`. */
  readonly motif?: string;
  /** Sous-plan concerné (à revalider). */
  readonly plan?: string;
  /** Dernier recontrôle qui a retrouvé l'adresse cassée. */
  readonly confirmeLe?: string;
  /** Jour (UTC) de la première lecture saine depuis le dernier échec. */
  readonly saineLe?: string;
}

/** Au-delà, un retrait non reconfirmé (tâche éteinte, worker arrêté) est ignoré : l'adresse revient. */
export const CONFIRMATION_MAX_MS = 3 * 24 * 3600 * 1000;

export function retraitsConfirmes(retraits: RetraitPlan[], maintenant: Date): RetraitPlan[] {
  return retraits.filter(
    (r) => maintenant.getTime() - Date.parse(r.confirmeLe ?? r.le) <= CONFIRMATION_MAX_MS,
  );
}

export function correctionsAutoActives(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["SEO_CORRECTIONS_AUTO_ENABLED"] === "true";
}

export function lireRetraits(valeur: unknown): RetraitPlan[] {
  const brut = (valeur as { retraits?: unknown } | null | undefined)?.retraits;
  if (!Array.isArray(brut)) return [];
  return brut.filter(
    (r): r is RetraitPlan =>
      typeof r === "object" && r !== null && typeof (r as RetraitPlan).chemin === "string",
  );
}

export function filtrerEntreesRetirees<T extends { readonly url: string }>(
  entrees: T[],
  retires: ReadonlySet<string>,
): T[] {
  if (retires.size === 0) return entrees;
  return entrees.filter((e) => {
    try {
      return !retires.has(new URL(e.url).pathname);
    } catch {
      return true;
    }
  });
}

/** Ensemble des chemins retirés ; vide si éteint, au build, ou si la base ne répond pas. */
export async function cheminsRetiresDuPlan(
  env: Readonly<Record<string, string | undefined>> = process.env,
): Promise<ReadonlySet<string>> {
  if (!correctionsAutoActives(env) || env["DATABASE_URL"]?.includes("stub.invalid"))
    return new Set();
  try {
    const { prisma } = await import("@/lib/prisma");
    const ligne = await prisma.contentGenConfig.findUnique({ where: { key: CLE_PLAN_RETRAITS } });
    return new Set(retraitsConfirmes(lireRetraits(ligne?.value), new Date()).map((r) => r.chemin));
  } catch {
    return new Set();
  }
}
