/**
 * R21 : laisser Google voir le `noindex` des pages de démonstration (éteint par défaut).
 * Les préfixes à jeton et le tunnel /appel restent fermés : un robot d'IA ne lit pas `noindex`,
 * et les créneaux de /appel sont un espace d'adresses infini.
 */
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import robots, { dynamic } from "./robots";

const OUVERTS = [
  "/design",
  "/fr/design",
  "/en/design",
  "/components",
  "/fr/components",
  "/en/components",
];

const fermes = (): string[] => {
  const regles = robots().rules as Array<{ userAgent: unknown; disallow?: string[] | string }>;
  return [regles.find((r) => r.userAgent === "*")?.disallow ?? []].flat();
};

afterEach(() => vi.unstubAllEnvs());

describe("R21 : robots.txt et noindex", () => {
  it.each(["", "false", "1", "TRUE"])("interrupteur « %s » : rien ne change", (v) => {
    vi.stubEnv("ROBOTS_NOINDEX_LISIBLE_ENABLED", v);
    for (const p of OUVERTS) expect(fermes()).toContain(p);
  });

  it("allumé : seules les pages de démonstration s'ouvrent", () => {
    vi.stubEnv("ROBOTS_NOINDEX_LISIBLE_ENABLED", "false");
    const avant = fermes();
    vi.stubEnv("ROBOTS_NOINDEX_LISIBLE_ENABLED", "true");
    expect(fermes()).toEqual(avant.filter((p) => !OUVERTS.includes(p)));
  });

  it("allumé : jetons, console, API et tunnel /appel restent fermés", () => {
    vi.stubEnv("ROBOTS_NOINDEX_LISIBLE_ENABLED", "true");
    for (const p of [
      "/api/",
      "/admin/",
      "/mes-donnees/",
      "/*/equipe/questionnaire/",
      "/*/equipe/retrait/",
      "/*/appel/reserver",
      "/*/appel/*?",
    ])
      expect(fermes()).toContain(p);
  });

  it("chaque page ouverte porte son propre noindex", () => {
    for (const f of ["src/app/[locale]/design/page.tsx", "src/app/[locale]/components/page.tsx"])
      expect(readFileSync(f, "utf8")).toMatch(/robots:\s*\{\s*index:\s*false/);
  });

  it("le fichier est calculé à chaque lecture : l'interrupteur agit dès la mise en ligne", () => {
    expect(dynamic).toBe("force-dynamic");
  });
});
