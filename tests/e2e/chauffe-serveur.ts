/**
 * Préchauffage du serveur de test (CI seulement), accélération CI, lot L2 (2026-12-13).
 *
 * POURQUOI : sur un serveur froid, les pages rendues à la demande (fiches `/fr/formations/<slug>`,
 * `/fr/catalogue`, `/fr/audit`) dépassent le `networkidle` de 45 s des audits `qualiopi/public-routes`.
 * Cela interdisait de passer Gate B de 2 à 3 tranches : la tranche 3 recevait ces audits SANS les specs
 * `flows/` qui, dans la suite entière, chauffaient ces pages avant eux. Ce globalSetup les charge
 * AVANT le premier test, dans CHAQUE tranche, avec les images optimisées (`/_next/image`) de /fr/formations.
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
import { chromium, type FullConfig } from "@playwright/test";

import { baseSemeeAttendue, loginAsAdmin } from "./fixtures/admin-auth";

const ICI = dirname(fileURLToPath(import.meta.url));
const BUDGET_TOTAL_MS = 240_000;
const DELAI_URL_MS = 90_000;
const CONCURRENCE = 4;
const MAX_URLS = 200;

const PAGES_DE_BASE = ["/fr", "/fr/formations", "/fr/catalogue", "/fr/audit"];

const MAX_IMAGES = 40;

/** `delaiMax` : plafond de cette requête (le reste du budget total, jamais moins de 1 ms). */
async function charger(
  base: string,
  chemin: string,
  delaiMax: number = DELAI_URL_MS,
): Promise<string | null> {
  try {
    const reponse = await fetch(new URL(chemin, base), {
      signal: AbortSignal.timeout(delaiMax),
      redirect: "follow",
      // `/_next/image` négocie le format selon `Accept` : on demande ce que demande Chromium.
      ...(chemin.startsWith("/_next/image?")
        ? { headers: { accept: "image/avif,image/webp,image/*" } }
        : {}),
    });
    return await reponse.text();
  } catch {
    return null;
  }
}

async function attendreLeServeur(base: string, fin: number): Promise<boolean> {
  while (Date.now() < fin) {
    const texte = await charger(base, "/fr", Math.max(1, Math.min(DELAI_URL_MS, fin - Date.now())));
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

/**
 * UNE connexion par compte d'administration, ici, avant les workers : la 2FA est active sur les
 * comptes de test et un code TOTP ne se rejoue pas. `loginAsAdmin` publie la session partagée,
 * que les workers rejouent ensuite. Conditionnel : base semée par le pipeline (CI) seulement.
 * Un échec est journalisé, jamais fatal : les tests retombent sur la connexion par le formulaire.
 */
async function connecterLesAdministrateurs(base: string, fin: number): Promise<void> {
  if (!baseSemeeAttendue() || Date.now() >= fin) return;
  const navigateur = await chromium.launch();
  try {
    const contexte = await navigateur.newContext({ baseURL: base });
    const page = await contexte.newPage();
    await loginAsAdmin(page);
    console.log("[chauffe-serveur] session administrateur partagée posée.");
  } catch (erreur) {
    console.log(
      `[chauffe-serveur] connexion administrateur ignorée : ${erreur instanceof Error ? erreur.message.split("\n")[0] : String(erreur)}`,
    );
  } finally {
    await navigateur.close().catch(() => undefined);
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
    await connecterLesAdministrateurs(base, fin);
    const urls = new Set<string>(PAGES_DE_BASE);
    for (const r of routesQuiCommencentPar(["/fr/formations", "/fr/catalogue", "/fr/audit"]))
      urls.add(r);
    // Les fiches `[slug]` : liens trouvés sur la page des formations.
    const html =
      Date.now() >= fin
        ? ""
        : ((await charger(
            base,
            "/fr/formations",
            Math.max(1, Math.min(DELAI_URL_MS, fin - Date.now())),
          )) ?? "");
    for (const m of html.matchAll(/href="(\/fr\/formations\/[a-z0-9-]+)"/g)) {
      if (m[1]) urls.add(m[1]);
    }
    // Images optimisées de la page (`src` et `srcset`), pour ne pas payer leur 1re génération en test.
    const images = new Set<string>();
    for (const m of html.matchAll(/(?:src|srcset)="([^"]*\/_next\/image\?[^"]*)"/gi)) {
      for (const morceau of (m[1] ?? "").split(",")) {
        const url = morceau.trim().split(/\s+/)[0]?.replaceAll("&amp;", "&");
        if (url?.startsWith("/_next/image?")) images.add(url);
      }
    }
    const liste = [...[...urls].slice(0, MAX_URLS), ...[...images].slice(0, MAX_IMAGES)];
    let suivante = 0;
    const ouvrier = async (): Promise<void> => {
      while (Date.now() < fin) {
        const i = suivante++;
        const chemin = liste[i];
        if (chemin === undefined) return;
        await charger(base, chemin, Math.max(1, Math.min(DELAI_URL_MS, fin - Date.now())));
      }
    };
    await Promise.all(Array.from({ length: CONCURRENCE }, ouvrier));
    console.log(
      `[chauffe-serveur] ${liste.length} pages et images chargées en ${Math.round((Date.now() - debut) / 1000)} s.`,
    );
  } catch (erreur) {
    console.log(
      `[chauffe-serveur] ignoré : ${erreur instanceof Error ? erreur.message : String(erreur)}`,
    );
  }
}
