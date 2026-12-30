import { readFileSync } from "node:fs";
import path from "node:path";

import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  chemin: "/fr/secret/apporteurs/releves" as string | null,
  role: "admin",
}));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { role: h.role } }) }));
vi.mock("next/navigation", () => ({
  useSelectedLayoutSegments: () => [],
  usePathname: () => h.chemin,
}));
vi.mock("next/headers", () => ({
  headers: async () => new Headers(h.chemin === null ? {} : { "x-pathname": h.chemin }),
}));

import Layout from "../layout";

const rendre = async (): Promise<string> =>
  renderToStaticMarkup(
    await Layout({
      children: <p>contenu-page</p>,
      params: Promise.resolve({ adminPrefix: "secret" }),
    }),
  );

describe("layout des apporteurs : l'interrupteur console V10", () => {
  beforeEach(() => {
    h.chemin = "/fr/secret/apporteurs/releves";
    h.role = "admin";
  });
  afterEach(() => vi.unstubAllEnvs());

  it("ÉTEINT : l'ancien rendu, à l'octet près", async () => {
    vi.stubEnv("APPORTEUR_CONSOLE_V10_ENABLED", undefined as unknown as string);
    const html = await rendre();
    expect(html.startsWith('<div class="admin-ton-dossier admin-ton-apporteurs">')).toBe(true);
    expect(html).toContain('aria-label="Sections des apporteurs d&#x27;affaires"');
    expect(html).not.toContain("admin-ton-apporteurs-v10");
    expect(html).not.toContain("Autres pages");
    expect(html).not.toContain("Fil d");
    expect(html.endsWith("<p>contenu-page</p></div>")).toBe(true);
  });

  it("ALLUMÉ : fil d'Ariane, barre de section, peau V10, plus d'ancienne sous-navigation", async () => {
    vi.stubEnv("APPORTEUR_CONSOLE_V10_ENABLED", "true");
    const html = await rendre();
    expect(html).toContain("admin-ton-dossier admin-ton-apporteurs admin-ton-apporteurs-v10");
    expect(html).toContain("Fil d&#x27;Ariane");
    expect(html).toContain("Aller à…");
    expect(html).not.toContain('aria-label="Sections des apporteurs d&#x27;affaires"');
    expect(html.indexOf("Aller à…")).toBeLessThan(html.indexOf("contenu-page"));
  });

  it("ALLUMÉ, en-tête x-pathname ABSENT : rendu explicite, aucune page active, le contenu reste servi", async () => {
    vi.stubEnv("APPORTEUR_CONSOLE_V10_ENABLED", "true");
    h.chemin = null;
    const html = await rendre();
    expect(html).toContain("contenu-page");
    expect(html).toContain("Aller à…");
    // Repli explicite : section par défaut « Apporteurs », aucun onglet marqué actif.
    expect(html).not.toMatch(/<a[^>]*aria-current="page"/);
    expect(html).toMatch(/<span aria-current="page"[^>]*>Apporteurs<\/span>/);
  });

  it("ALLUMÉ, rôle de consultation limitée : la barre ne mène qu'aux challenges", async () => {
    vi.stubEnv("APPORTEUR_CONSOLE_V10_ENABLED", "true");
    vi.stubEnv("APPORTEUR_CHALLENGES_CONSOLE_ENABLED", "true");
    h.role = "reader";
    h.chemin = "/fr/secret/apporteurs/challenges";
    const html = await rendre();
    expect(html).toContain('href="/fr/secret/apporteurs/challenges"');
    expect(html).not.toMatch(/href="\/fr\/secret\/apporteurs(?!\/challenges)/);
  });

  it("ALLUMÉ, challenges éteints : aucun lien de challenge", async () => {
    vi.stubEnv("APPORTEUR_CONSOLE_V10_ENABLED", "true");
    vi.stubEnv("APPORTEUR_CHALLENGES_CONSOLE_ENABLED", undefined as unknown as string);
    expect(await rendre()).not.toMatch(/challenges/i);
  });

  it("ALLUMÉ, challenges allumés : l'entrée apparaît", async () => {
    vi.stubEnv("APPORTEUR_CONSOLE_V10_ENABLED", "true");
    vi.stubEnv("APPORTEUR_CHALLENGES_CONSOLE_ENABLED", "true");
    h.chemin = "/fr/secret/apporteurs/challenges";
    expect(await rendre()).toContain("/fr/secret/apporteurs/challenges");
  });

  it("ALLUMÉ, page Pilotage : le fil dit « Pilotage », sans les onglets de la liste", async () => {
    vi.stubEnv("APPORTEUR_CONSOLE_V10_ENABLED", "true");
    vi.stubEnv("APPORTEUR_PILOTAGE_CONSOLE_ENABLED", "true");
    h.chemin = "/fr/secret/apporteurs/pilotage";
    const html = await rendre();
    expect(html).toContain("/fr/secret/apporteurs/pilotage");
    expect(html).not.toContain("onglet=a_verifier");
  });
});

describe("CSS .admin-ton-apporteurs-v10", () => {
  const CSS = readFileSync(path.join(process.cwd(), "src/app/admin.css"), "utf8");
  const debut = CSS.indexOf("PEAU APPORTEURS V10");
  const bloc = CSS.slice(CSS.lastIndexOf("/*", debut)).replace(/\/\*[\s\S]*?\*\//g, "");

  it("un seul bloc, en fin de fichier, 15 px, badges 15 px, cibles 44 px", () => {
    expect(debut).toBeGreaterThan(0);
    expect(CSS.indexOf("PEAU APPORTEURS V10", debut + 1)).toBe(-1);
    expect(bloc).toMatch(/--text-admin-md:\s*15px/);
    expect(bloc).toMatch(/--text-admin-xs:\s*15px/);
    expect(bloc).toMatch(/--text-admin-sm:\s*15px/);
    expect(bloc).toMatch(/--control-admin-h-md:\s*44px/);
  });

  it("console en 15 px minimum : aucune variable de taille du bloc ne vaut moins de 15 px", () => {
    const tailles = [...bloc.matchAll(/(--text-[\w-]+):\s*([\d.]+)(px|rem)\b/g)];
    expect(tailles.length).toBeGreaterThanOrEqual(3);
    const fautes = tailles
      .filter((m) => Number(m[2]) * (m[3] === "rem" ? 16 : 1) < 15)
      .map((m) => `${m[1]}: ${m[2]}${m[3]}`);
    expect(fautes).toEqual([]);
  });

  it("aucune règle hors de la portée .admin-ton-apporteurs-v10, aucune couleur en dur, aucun bleu", () => {
    const selecteurs = [...bloc.matchAll(/([^{};]+)\{/g)]
      .map((m) => m[1]!.trim())
      .filter((x) => !x.startsWith("@"));
    expect(selecteurs.length).toBeGreaterThan(0);
    for (const s of selecteurs) expect(s).toMatch(/^\.admin-ton-apporteurs-v10\b/);
    expect(bloc).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(bloc).not.toMatch(/(?<![a-z])(?:rgba?|hsla?)\(/i);
    expect(bloc).not.toMatch(/blue|bleu/i);
  });

  it("ne redéfinit pas l'ombre (celle de .admin-ton-dossier s'applique)", () => {
    expect(bloc).not.toMatch(/--shadow-admin-1/);
  });

  it("alterne les fonds de sections ivoire, sable, blanc avec les jetons de la console (mêmes valeurs que la charte)", () => {
    expect(bloc).toMatch(/--fond-section-ivoire:\s*var\(--color-admin-paper-alt\)/);
    expect(bloc).toMatch(/--fond-section-sable:\s*var\(--color-admin-surface-hover\)/);
    expect(bloc).toMatch(/--fond-section-blanc:\s*var\(--color-admin-paper\)/);
    expect(bloc).toMatch(/section:nth-of-type\(3n \+ 1\)\s*\{[^}]*--fond-section-ivoire/);
    expect(bloc).toMatch(/section:nth-of-type\(3n \+ 2\)\s*\{[^}]*--fond-section-sable/);
    expect(bloc).toMatch(/section:nth-of-type\(3n\)\s*\{[^}]*--fond-section-blanc/);
  });

  it("nouveau dessin ÉTEINT ou mal saisi : la console V10 à l'octet près", async () => {
    vi.stubEnv("APPORTEUR_CONSOLE_V10_ENABLED", "true");
    const sans = await rendre();
    for (const valeur of ["", "TRUE", "1", " true "]) {
      vi.stubEnv("APPORTEUR_CONSOLE_DESSIN_ENABLED", valeur);
      expect(await rendre()).toBe(sans);
    }
    expect(sans).not.toContain("console-dessin");
  });

  it("nouveau dessin seul, console V10 éteinte : sans effet", async () => {
    vi.stubEnv("APPORTEUR_CONSOLE_V10_ENABLED", undefined as unknown as string);
    const sans = await rendre();
    vi.stubEnv("APPORTEUR_CONSOLE_DESSIN_ENABLED", "true");
    expect(await rendre()).toBe(sans);
  });

  it("nouveau dessin ALLUMÉ : la peau neuve et la barre de la maquette", async () => {
    vi.stubEnv("APPORTEUR_CONSOLE_V10_ENABLED", "true");
    vi.stubEnv("APPORTEUR_CONSOLE_DESSIN_ENABLED", "true");
    const html = await rendre();
    expect(html).toContain("admin-ton-apporteurs-v10 console-dessin");
    expect(html).not.toContain(">Sous contrat<");
    expect(html).toContain('href="/fr/secret/collaborateurs/a-valider"');
  });
});
