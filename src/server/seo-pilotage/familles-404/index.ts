/**
 * Adresses « Introuvable (404) » regroupées par famille et par gabarit (P-technique-6). ÉTEINT par
 * défaut : `SEO_404_FAMILLES_ENABLED="true"` exact (lu par le site).
 *
 * Lecture seule, aucune migration, aucun appel réseau :
 * - les adresses viennent de l'export CSV « Pages » déposé à la main (`import-gsc/`), déjà rangées
 *   dans l'inventaire ; seul le DERNIER jour d'export est compté ;
 * - les 404 servis à Googlebot viennent de l'instantané Cloudflare existant
 *   (`exploration_dossiers`), s'il a été mesuré.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { DOSSIER_ADMIN, dossierDe } from "../exploration/dossiers";
import { CLE_EXPLORATION_DOSSIERS } from "../exploration/tache-dossiers";
import { estTableAbsente } from "../interrupteur";

export const MOTIF_404 = "introuvable_404";
export const ADRESSES_LUES_MAX = 5_000;
const EXEMPLES_MAX = 3;

export const familles404Actif = (
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean => env["SEO_404_FAMILLES_ENABLED"] === "true";

const LANGUES = new Set(["fr", "en"]);

/**
 * Forme d'une adresse : la langue et le premier dossier sont gardés, le reste devient `*`.
 * Le préfixe de la console admin est masqué (voir `exploration/dossiers.ts`).
 */
export function gabaritDe(chemin: string, segmentAdmin: string): string {
  if (dossierDe(chemin, segmentAdmin) === DOSSIER_ADMIN) return DOSSIER_ADMIN;
  const [propre = "", ...requete] = chemin.split("?");
  const segs = propre.split("/").filter((s) => s !== "");
  const gardes = LANGUES.has(segs[0] ?? "") ? 2 : 1;
  const forme = `/${segs.map((s, i) => (i < gardes ? s : "*")).join("/")}`;
  return requete.length > 0 ? `${forme}?…` : forme;
}

export interface Groupe404 {
  readonly famille: string;
  readonly gabarit: string;
  readonly prefixe: string;
  readonly nombre: number;
  readonly exemples: readonly string[];
}

export function regrouper(
  adresses: ReadonlyArray<{ readonly chemin: string; readonly famille: string }>,
  segmentAdmin: string,
): Groupe404[] {
  const m = new Map<string, Groupe404 & { nombre: number; exemples: string[] }>();
  for (const a of adresses) {
    const gabarit = gabaritDe(a.chemin, segmentAdmin);
    const cle = `${a.famille}|${gabarit}`;
    const g = m.get(cle) ?? {
      famille: a.famille,
      gabarit,
      prefixe: dossierDe(a.chemin, segmentAdmin),
      nombre: 0,
      exemples: [],
    };
    g.nombre += 1;
    if (gabarit !== DOSSIER_ADMIN && g.exemples.length < EXEMPLES_MAX) g.exemples.push(a.chemin);
    m.set(cle, g);
  }
  return [...m.values()].sort((a, b) => b.nombre - a.nombre || a.gabarit.localeCompare(b.gabarit));
}

export interface Googlebot404 {
  readonly mesureLe: string;
  readonly dossiers: ReadonlyArray<{ dossier: string; c404: number; passages: number }>;
}

export type Familles404 =
  | { readonly etat: "indisponible" }
  | {
      readonly etat: "ok";
      /** `YYYY-MM-DD` du dernier export 404 déposé ; `null` : aucun. */
      readonly exportLe: string | null;
      readonly total: number;
      /** Vrai si la lecture a atteint la borne : les comptes sont alors partiels. */
      readonly tronque: boolean;
      readonly groupes: readonly Groupe404[];
      /** `null` : l'exploration par dossier n'a jamais été mesurée. */
      readonly googlebot: Googlebot404 | null;
    };

function lireGooglebot(valeur: unknown): Googlebot404 | null {
  const v = valeur as { mesureLe?: unknown; dossiers?: unknown } | null | undefined;
  if (!v || typeof v.mesureLe !== "string" || !Array.isArray(v.dossiers)) return null;
  const dossiers = (v.dossiers as Array<Record<string, unknown> | null>)
    .flatMap((d) =>
      typeof d?.["dossier"] === "string" && typeof d["c404"] === "number" && d["c404"] > 0
        ? [{ dossier: d["dossier"], c404: d["c404"], passages: Number(d["passages"]) || 0 }]
        : [],
    )
    .sort((a, b) => b.c404 - a.c404 || a.dossier.localeCompare(b.dossier));
  return { mesureLe: v.mesureLe, dossiers };
}

export async function lireFamilles404(
  prisma: Pick<PrismaClient, "seoUrlConnue" | "contentGenConfig">,
  segmentAdmin: string = process.env["ADMIN_URL_PREFIX"] ?? "",
): Promise<Familles404> {
  try {
    const dernier = await prisma.seoUrlConnue.findFirst({
      where: { motifCsv: MOTIF_404, csvLe: { not: null } },
      orderBy: { csvLe: "desc" },
      select: { csvLe: true },
    });
    const csvLe = dernier?.csvLe ?? null;
    const lignes = csvLe
      ? await prisma.seoUrlConnue.findMany({
          where: { motifCsv: MOTIF_404, csvLe },
          select: { chemin: true, famille: true },
          orderBy: { chemin: "asc" },
          take: ADRESSES_LUES_MAX,
        })
      : [];
    const config = await prisma.contentGenConfig.findUnique({
      where: { key: CLE_EXPLORATION_DOSSIERS },
    });
    return {
      etat: "ok",
      exportLe: csvLe ? csvLe.toISOString().slice(0, 10) : null,
      total: lignes.length,
      tronque: lignes.length >= ADRESSES_LUES_MAX,
      groupes: regrouper(lignes, segmentAdmin),
      googlebot: lireGooglebot(config?.value),
    };
  } catch (e) {
    if (estTableAbsente(e)) return { etat: "indisponible" };
    throw e;
  }
}
