/**
 * Tâche `ingestion-gsc-types` (lot 24) : importe le dernier jour final pour les types de recherche
 * autres que `web` (image, video, discover, googleNews, webMultimodal = Google Lens, news = onglet Actualités), dans les MÊMES tables que le web, avec
 * `typeRecherche` pour clé. Les lecteurs du pilotage (opportunités, mesure, rapport, écran) ne lisent
 * que `web` : ces lignes ne changent aucun de leurs chiffres.
 *
 * - image et video : date×page et date×page×requête ;
 * - discover, googleNews, webMultimodal et news : date×page seulement (jamais la dimension `query`).
 *
 * ÉTEINTE PAR DÉFAUT : sans `GSC_TYPES_ENABLED="true"` exact, la tâche saute avant tout appel.
 * Un type refusé par l'API (400) est « indisponible » pour lui seul ; un quota ou un refus d'accès
 * arrête le passage. Des nombres et des codes seulement dans les journaux.
 */
import {
  gscDernierJourFinal,
  type GscTypeRecherche,
} from "../adaptateur/axion-server-content-gen-seo-gsc-client";
import { ingererJour, type DepsIngestion } from "./jour";

export const TYPES_SUPPLEMENTAIRES = [
  "image",
  "video",
  "discover",
  "googleNews",
  "webMultimodal",
  "news",
] as const satisfies ReadonlyArray<GscTypeRecherche>;

export interface DepsTypes extends DepsIngestion {
  readonly env?: Readonly<Record<string, string | undefined>>;
}

export type EtatType = "ok" | "indisponible";

export type IssueTypes =
  | { readonly issue: "saute"; readonly motif: string }
  | {
      readonly issue: "fait";
      readonly jour: string;
      readonly types: ReadonlyArray<{ readonly type: GscTypeRecherche; readonly etat: EtatType }>;
    };

export function typesActifs(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["GSC_TYPES_ENABLED"] === "true";
}

export async function tacheIngestionTypes(deps: DepsTypes): Promise<IssueTypes> {
  if (!typesActifs(deps.env)) return { issue: "saute", motif: "eteinte" };
  const d = await gscDernierJourFinal({
    ...(deps.maintenant ? { maintenant: deps.maintenant } : {}),
  });
  if (d.etat !== "ok") return { issue: "saute", motif: d.etat };
  if (!d.jour) return { issue: "saute", motif: "aucune_donnee" };
  const types: Array<{ type: GscTypeRecherche; etat: EtatType }> = [];
  for (const type of TYPES_SUPPLEMENTAIRES) {
    const r = await ingererJour(d.jour, { ...deps, type });
    if (r.issue === "echec") {
      // Quota ou accès refusé : général, pas propre à ce type. On arrête sans martelage.
      if (r.code === "quota" || r.code === "refus" || r.code === "identifiants_absents") {
        return { issue: "saute", motif: r.code };
      }
      types.push({ type, etat: "indisponible" });
    } else if (r.issue === "abandonne") {
      types.push({ type, etat: "indisponible" });
    } else {
      types.push({ type, etat: "ok" });
    }
  }
  return { issue: "fait", jour: d.jour, types };
}
