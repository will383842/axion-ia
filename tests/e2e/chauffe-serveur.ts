/**
 * Préchauffage du serveur de test (CI seulement), accélération CI, lot L2 (2026-12-13).
 *
 * POURQUOI : sur un serveur froid, les pages rendues à la demande (fiches `/fr/formations/<slug>`,
 * `/fr/catalogue`, `/fr/audit`) dépassent le `networkidle` de 45 s des audits `qualiopi/public-routes`.
 * Cela interdisait de passer Gate B de 2 à 3 tranches : la tranche 3 recevait ces audits SANS les specs
 * `flows/` qui, dans la suite entière, chauffaient ces pages avant eux. Ce globalSetup les charge
 * AVANT le premier test, dans CHAQUE tranche.
 *
 * Ordre Playwright : le `webServer` démarre AVANT le globalSetup ; on attend quand même que
 * `baseURL` réponde (jusqu'à 180 s) par prudence.
 *
 * GARANTIE : ne fait JAMAIS échouer la suite. Toute erreur est avalée et journalisée ; un chargement
 * trop long est abandonné (90 s par URL, 240 s au total).
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { FullConfig } from "@playwright/test";

const ICI = dirname(fileURLToPath(import.meta.url));
const BUDGET_TOTAL_MS = 240_000;
const DELAI_URL_MS = 90_000;
const CONCURRENCE = 4;
const MAX_URLS = 200;

const PAGES_DE_BASE = ["/fr", "/fr/formations", "/fr/catalogue", "/fr/audit"];

async function charger(base: string, chemin: string): Promise<string | null> {
  try {
    const reponse = await fetch(new URL(chemin, base), {
      signal: AbortSignal.timeout(DELAI_URL_MS),
      redirect: "follow",
    });
    return await reponse.text();
  } catch {
    return null;
  }
}

async function attendreLeServeur(base: string, fin: number): Promise<boolean> {
  while (Date.now() < fin) {
    const texte = await charger(base, "/fr");
    if (texte !== null) return true;
    await new Promise((resolve) => setTimeout(resolve, 2_000));
  }
  return false;
}

function routesQuiCommencentPar(prefixes: string[]): string[] {
  try {
    const toutes = JSON.parse(
      readFileSync(join(ICI, "qualiopi", "_harness", "routes-publiques.json"), "utf8"),
    ) as string[];
    return toutes.filter((r) => prefixes.some((p) => r === p || r.startsWith(`${p}/`)));
  } catch {
    return [];
  }
}

export default async function chauffeServeur(config: FullConfig): Promise<void> {
  const debut = Date.now();
  const fin = debut + BUDGET_TOTAL_MS;
  try {
    const base = config.projects[0]?.use.baseURL ?? "http://localhost:3000";
    if (!(await attendreLeServeur(base, fin))) {
      console.log("[chauffe-serveur] le serveur ne répond pas : préchauffage abandonné.");
      return;
    }
    const urls = new Set<string>(PAGES_DE_BASE);
    for (const r of routesQuiCommencentPar(["/fr/formations", "/fr/catalogue", "/fr/audit"]))
      urls.add(r);
    // Les fiches `[slug]` : liens trouvés sur la page des formations.
    const html = (await charger(base, "/fr/formations")) ?? "";
    for (const m of html.matchAll(/href="(\/fr\/formations\/[a-z0-9-]+)"/g)) {
      if (m[1]) urls.add(m[1]);
    }
    const liste = [...urls].slice(0, MAX_URLS);
    let suivante = 0;
    const ouvrier = async (): Promise<void> => {
      while (Date.now() < fin) {
        const i = suivante++;
        const chemin = liste[i];
        if (chemin === undefined) return;
        await charger(base, chemin);
      }
    };
    await Promise.all(Array.from({ length: CONCURRENCE }, ouvrier));
    console.log(
      `[chauffe-serveur] ${liste.length} pages chargées en ${Math.round((Date.now() - debut) / 1000)} s.`,
    );
  } catch (erreur) {
    console.log(
      `[chauffe-serveur] ignoré : ${erreur instanceof Error ? erreur.message : String(erreur)}`,
    );
  }
}
