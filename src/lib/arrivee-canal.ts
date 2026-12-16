/**
 * C7a — canal d'arrivée : SERVEUR seulement (la classification vient de la page Sources du site ;
 * `arrivee.ts`, lui, est lu aussi par la bannière via `utm.ts` et doit rester minuscule).
 */
import { classerOrigine } from "@/server/seo-pilotage/sources-site/referents";

import { hoteSeul, normaliserCheminArrivee, type Arrivee } from "./arrivee";

/** Canal d'un hôte référent, par `classerOrigine` (la même classification que les Sources du site). */
export function canalDepuisReferent(hote: string | null, hoteDuSite: string): string {
  if (!hote) return "direct";
  const nu = hote.replace(/^www\./, "");
  if (nu === hoteDuSite.replace(/^www\./, "")) return "direct";
  const source = /(^|\.)google\./.test(hote)
    ? "google"
    : /(^|\.)bing\.com$/.test(hote)
      ? "bing"
      : "";
  const c = classerOrigine(source, hote);
  return c ? c.origine : "autre";
}

/** `{pa, ca, le}` depuis le corps envoyé par la bannière, ou `null` si `pa` est hors forme. */
export function construireArrivee(
  corps: { pa?: unknown; rh?: unknown },
  hoteDuSite: string,
  maintenant: Date = new Date(),
): Arrivee | null {
  const pa = normaliserCheminArrivee(corps.pa);
  if (!pa) return null;
  const ca = canalDepuisReferent(hoteSeul(corps.rh), hoteDuSite);
  return { pa, ca, le: maintenant.toISOString().slice(0, 10) };
}
