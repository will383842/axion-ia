import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Le logo officiel, en chemins vectoriels, lu UNE fois dans le SVG de `public/images/` (mémoïsé).
 * Pas de repli sur une image : si le fichier manque, la carte se rend sans logo plutôt que de planter.
 */
export interface CheminLogo {
  d: string;
  fill: string;
}
export interface LogoVectoriel {
  viewBox: [number, number, number, number];
  chemins: CheminLogo[];
}

const FICHIERS = {
  /** Fond sombre (recto) : tous les chemins blancs. */
  blanc: "axion-ia-logo-vectoriel-blanc-fond-sombre.svg",
  /** Fond clair (verso). */
  couleur: "axion-ia-logo-vectoriel-couleur.svg",
} as const;

const memo = new Map<string, LogoVectoriel | null>();

export function lireLogo(variante: keyof typeof FICHIERS): LogoVectoriel | null {
  if (memo.has(variante)) return memo.get(variante) ?? null;
  let logo: LogoVectoriel | null = null;
  try {
    const svg = readFileSync(join(process.cwd(), "public", "images", FICHIERS[variante]), "utf8");
    const vb = /viewBox="([\d.\s-]+)"/.exec(svg)?.[1]?.trim().split(/\s+/).map(Number);
    const chemins: CheminLogo[] = [];
    for (const m of svg.matchAll(/<path\b[^>]*>/g)) {
      const d = /\bd="([^"]+)"/.exec(m[0])?.[1];
      const fill = /\bfill="([^"]+)"/.exec(m[0])?.[1];
      if (d && fill) chemins.push({ d, fill });
    }
    if (vb && vb.length === 4 && vb.every(Number.isFinite) && chemins.length > 0)
      logo = { viewBox: vb as [number, number, number, number], chemins };
  } catch {
    logo = null;
  }
  memo.set(variante, logo);
  return logo;
}
