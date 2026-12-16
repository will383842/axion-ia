/**
 * Lot 25 — robots.txt ne bloque aucune page indexable.
 *
 * Énumère les routes publiques depuis `src/app/[locale]/*` et `src/app/tour-france-ia`, retire celles
 * qui se déclarent `noindex` (page ou mise en page parente) ou qui sont fermées à dessein (liste
 * EXCLUS, motivée), puis vérifie que Googlebot peut lire toutes les autres. Un témoin qui ferme une
 * route doit faire rougir le contrôle.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/seo", () => ({ SITE_URL: "https://axion-ia.com" }));

import robots from "@/app/robots";
import {
  AGENTS_A_NE_PAS_BLOQUER,
  agentsBloques,
  analyserRobots,
  estAutorise,
  serialiserRobots,
} from "@/server/seo-pilotage/hote/robots-txt";

const RACINE = join(process.cwd(), "src", "app");

/** Fermées À DESSEIN dans robots.ts (surface privée ou action) : chaque entrée dit pourquoi. */
const EXCLUS: Readonly<Record<string, string>> = {
  "/fr/design": "page de design system, privée (Disallow /fr/design)",
  "/fr/components": "page de composants, privée (Disallow /fr/components)",
  "/fr/mes-donnees": "espace de la personne authentifiée (Disallow /fr/mes-donnees/)",
};
const PREFIXES_EXCLUS: ReadonlyArray<string> = ["/fr/mes-donnees/"];

const FERMEES_PAR_ACTION =
  /\/(reserver|reporter|annuler|confirme|telecharger|download|questionnaire|retrait)(\/|$)/;

/** Commentaires retirés : un « noindex » cité en commentaire ne rend pas la page non indexable. */
function declareNoindex(src: string): boolean {
  const code = src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
  return /index:\s*false|["']noindex/.test(code);
}

function listerPages(
  dossier: string,
  chemin: string,
  sortie: string[],
  noindexHerite: boolean,
  ignorerNoindex = false,
): void {
  if (!existsSync(dossier)) return;
  const local = join(dossier, "layout.tsx");
  // La mise en page racine `[locale]` ne vaut pas règle : son « noindex » ne vise que la console.
  const herite =
    noindexHerite ||
    (!ignorerNoindex &&
      chemin !== "/fr" &&
      existsSync(local) &&
      declareNoindex(readFileSync(local, "utf8")));
  const page = join(dossier, "page.tsx");
  if (existsSync(page)) {
    const src = readFileSync(page, "utf8");
    if (!herite && (ignorerNoindex || !declareNoindex(src)))
      sortie.push(chemin === "" ? "/" : chemin);
  }
  for (const nom of readdirSync(dossier)) {
    const p = join(dossier, nom);
    if (!statSync(p).isDirectory()) continue;
    if (nom === "__tests__" || nom.startsWith("_") || nom === "api") continue;
    if (nom.startsWith("(")) {
      if (nom === "(admin)") continue; // console privée, préfixe lu dans l'environnement
      listerPages(p, chemin, sortie, herite, ignorerNoindex);
      continue;
    }
    if (nom.startsWith("[")) {
      if (nom.startsWith("[...")) continue; // attrape-tout : pas une page indexable
      listerPages(p, `${chemin}/x`, sortie, herite, ignorerNoindex);
      continue;
    }
    listerPages(p, `${chemin}/${nom}`, sortie, herite, ignorerNoindex);
  }
}

export function routesPubliques(): string[] {
  const brutes: string[] = [];
  listerPages(join(RACINE, "[locale]"), "/fr", brutes, false);
  // Le Tour de France IA est `noindex` tant que `TOUR_PUBLIC` est faux : on vérifie quand même que robots.txt
  // ne le ferme pas, pour qu'il soit lisible dès l'ouverture.
  listerPages(join(RACINE, "tour-france-ia"), "/tour-france-ia", brutes, false, true);
  return brutes.filter(
    (c) =>
      !(c in EXCLUS) &&
      !PREFIXES_EXCLUS.some((p) => c.startsWith(p)) &&
      !FERMEES_PAR_ACTION.test(c),
  );
}

function serviPar(regles: unknown): ReturnType<typeof analyserRobots>["groupes"] {
  return analyserRobots(serialiserRobots({ rules: regles as never })).groupes;
}

function bloquees(groupes: ReturnType<typeof serviPar>, agent: string, routes: string[]): string[] {
  return routes.filter((r) => !estAutorise(groupes, agent, r));
}

describe("robots.txt ne bloque aucune page indexable", () => {
  const routes = routesPubliques();
  const reel = robots();
  const groupes = analyserRobots(serialiserRobots(reel as never)).groupes;

  it("énumère des routes publiques (garde-fou du test lui-même)", () => {
    expect(routes.length).toBeGreaterThan(50);
    expect(routes).toContain("/fr/a-propos");
    expect(routes).toContain("/tour-france-ia");
  });

  it("Googlebot peut lire toutes les routes publiques indexables", () => {
    expect(bloquees(groupes, "Googlebot", routes)).toEqual([]);
  });

  it("aucun robot de la liste (Google, Bing, IA de citation) n'est bloqué", () => {
    expect(agentsBloques(serialiserRobots(reel as never), AGENTS_A_NE_PAS_BLOQUER, routes)).toEqual(
      [],
    );
  });

  it("TÉMOIN : une route fermée dans robots.txt fait rougir le contrôle", () => {
    const rules = (Array.isArray(reel.rules) ? reel.rules : [reel.rules]).map((r) =>
      r.userAgent === "*" ? { ...r, disallow: [...[r.disallow ?? []].flat(), "/fr/a-propos"] } : r,
    );
    expect(bloquees(serviPar(rules), "Googlebot", routes)).toContain("/fr/a-propos");
  });

  it("TÉMOIN : un groupe « GPTBot / Disallow: / » (Cloudflare) est vu comme un blocage", () => {
    const texte = `${serialiserRobots(reel as never)}\nUser-agent: GPTBot\nDisallow: /\n`;
    expect(agentsBloques(texte)).toEqual(["GPTBot"]);
  });
});
