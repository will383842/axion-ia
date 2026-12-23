/**
 * Exploration par dossier (lot 26). Module PUR.
 *
 * Le dossier est le premier segment du chemin, après la langue (`/fr/blog/x` → `/fr/blog`). Le
 * préfixe de la console admin est un secret d'exploitation : il est remplacé tout de suite par
 * `/(console-admin)` et ne sort jamais d'ici. La requête (`?…`) est jetée avant tout agrégat.
 */
import type { CategorieGaspillage } from "./gaspillage";

export const DOSSIER_ADMIN = "/(console-admin)";
export const DOSSIER_AUTRES = "/(autres)";
export const MAX_DOSSIERS = 200;

const LANGUES = new Set(["fr", "en"]);

export function dossierDe(chemin: string, segmentAdmin: string): string {
  const propre = (chemin.split(/[?#]/)[0] ?? "").replace(/\/+/g, "/");
  const segs = propre.split("/").filter((s) => s !== "");
  if (segs.length === 0) return "/";
  const [a, b] = segs;
  if (a === "_next" && b === "data") return "/_next/data";
  const apresLangue = LANGUES.has(a ?? "") ? b : a;
  if (segmentAdmin !== "" && apresLangue === segmentAdmin) return DOSSIER_ADMIN;
  if (LANGUES.has(a ?? "")) return b ? `/${a}/${b}` : `/${a}`;
  return `/${a}`;
}

/** Type de fichier court, depuis le nom du type de contenu rendu par Cloudflare. */
export function typeFichier(brut: string): string {
  const t = (brut ?? "").toLowerCase().split(";")[0]?.trim() ?? "";
  if (t === "") return "inconnu";
  const fin = t.includes("/") ? (t.split("/").pop() ?? t) : t;
  return fin.replace(/[^a-z0-9.+-]/g, "").slice(0, 20) || "inconnu";
}

export interface LigneDossier {
  readonly dossier: string;
  readonly code: number;
  readonly nombre: number;
  readonly type: string;
  /** Temps d'origine moyen en ms de la ligne, `null` si Cloudflare ne le rend pas. */
  readonly ms: number | null;
  readonly gaspille: CategorieGaspillage | null;
}

export interface StatDossier {
  readonly dossier: string;
  readonly passages: number;
  readonly c2xx: number;
  readonly c3xx: number;
  readonly c404: number;
  readonly c5xx: number;
  readonly autres: number;
  readonly msMoyen: number | null;
  readonly types: Readonly<Record<string, number>>;
  readonly gaspilles: number;
  readonly gaspillesParCategorie: Readonly<Record<string, number>>;
  readonly part: number;
}

export function agregerParDossier(lignes: readonly LigneDossier[]): StatDossier[] {
  const m = new Map<
    string,
    {
      passages: number;
      c2xx: number;
      c3xx: number;
      c404: number;
      c5xx: number;
      autres: number;
      msSomme: number;
      msPoids: number;
      types: Record<string, number>;
      gaspilles: number;
      cat: Record<string, number>;
    }
  >();
  for (const l of lignes) {
    if (l.nombre <= 0) continue;
    const s = m.get(l.dossier) ?? {
      passages: 0,
      c2xx: 0,
      c3xx: 0,
      c404: 0,
      c5xx: 0,
      autres: 0,
      msSomme: 0,
      msPoids: 0,
      types: {},
      gaspilles: 0,
      cat: {},
    };
    s.passages += l.nombre;
    if (l.code >= 200 && l.code < 300) s.c2xx += l.nombre;
    else if (l.code >= 300 && l.code < 400) s.c3xx += l.nombre;
    else if (l.code === 404) s.c404 += l.nombre;
    else if (l.code >= 500) s.c5xx += l.nombre;
    else s.autres += l.nombre;
    if (l.ms !== null && Number.isFinite(l.ms)) {
      s.msSomme += l.ms * l.nombre;
      s.msPoids += l.nombre;
    }
    s.types[l.type] = (s.types[l.type] ?? 0) + l.nombre;
    if (l.gaspille) {
      s.gaspilles += l.nombre;
      s.cat[l.gaspille] = (s.cat[l.gaspille] ?? 0) + l.nombre;
    }
    m.set(l.dossier, s);
  }
  const tout = [...m.entries()]
    .map(([dossier, s]) => ({
      dossier,
      passages: s.passages,
      c2xx: s.c2xx,
      c3xx: s.c3xx,
      c404: s.c404,
      c5xx: s.c5xx,
      autres: s.autres,
      msMoyen: s.msPoids > 0 ? Math.round(s.msSomme / s.msPoids) : null,
      types: s.types,
      gaspilles: s.gaspilles,
      gaspillesParCategorie: s.cat,
      part: s.passages > 0 ? s.gaspilles / s.passages : 0,
    }))
    .sort((a, b) => b.passages - a.passages || a.dossier.localeCompare(b.dossier));
  return tout.slice(0, MAX_DOSSIERS);
}
