/**
 * Redirections DÉCLARÉES (R8) : mise en forme, en lecture seule, de ce que le site annonce rediriger.
 *
 * Sources lisibles sans réseau : les règles de `next.config.ts > redirects()` (passées par
 * l'appelant : ce module n'importe jamais la configuration), la carte `legacy-redirects` (celle du
 * proxy) et les anciens visuels. Seules les sources à chemin exact sont sondées ; un motif à
 * paramètres (`:locale`, `(fr|en)`, `*`) est compté « non sondé », jamais deviné.
 */
import { listerRedirectionsLegacy } from "@/lib/legacy-redirects";

export interface Declaration {
  readonly source: string;
  readonly destination: string;
  /** Statut déclaré (301 et 308 sont des redirections permanentes ; 302 et 307 temporaires). */
  readonly statut: 301 | 302 | 307 | 308;
  readonly origine: string;
}

export interface RegleDeclaree {
  readonly source: string;
  readonly destination: string;
  readonly statusCode?: number;
  readonly permanent?: boolean;
  readonly has?: unknown;
  readonly missing?: unknown;
}

export interface Declarations {
  readonly sondables: ReadonlyArray<Declaration>;
  /** Règles à motif, à condition (`has`/`missing`) ou vers l'extérieur : non sondées. */
  readonly nonSondees: number;
}

const MOTIF = /[:(*)]/;

function statutDe(r: RegleDeclaree): Declaration["statut"] | null {
  const s = r.statusCode ?? (r.permanent ? 308 : 307);
  return s === 301 || s === 302 || s === 307 || s === 308 ? s : null;
}

export function depuisRegles(regles: ReadonlyArray<RegleDeclaree>, origine: string): Declarations {
  const sondables: Declaration[] = [];
  let nonSondees = 0;
  for (const r of regles) {
    const statut = statutDe(r);
    if (
      statut === null ||
      r.has !== undefined ||
      r.missing !== undefined ||
      MOTIF.test(r.source) ||
      !r.source.startsWith("/") ||
      !r.destination.startsWith("/")
    ) {
      nonSondees += 1;
      continue;
    }
    sondables.push({ source: r.source, destination: r.destination, statut, origine });
  }
  return { sondables, nonSondees };
}

/** Carte du proxy : `/x` → `/fr/<cible>` en UN saut permanent. */
export function declarationsLegacy(): Declarations {
  const sondables = listerRedirectionsLegacy().map(([source, cible]): Declaration => ({
    source,
    destination: `/fr${cible}`,
    statut: 301,
    origine: "legacy",
  }));
  return { sondables, nonSondees: 0 };
}

export function fusionner(...lots: ReadonlyArray<Declarations>): Declarations {
  const vues = new Set<string>();
  const sondables: Declaration[] = [];
  for (const l of lots)
    for (const d of l.sondables) {
      if (vues.has(d.source)) continue;
      vues.add(d.source);
      sondables.push(d);
    }
  return { sondables, nonSondees: lots.reduce((n, l) => n + l.nonSondees, 0) };
}
