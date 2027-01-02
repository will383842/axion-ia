// La carte du catalogue 2027 en tête de « Mes supports » : réglage, stockage, vue console, aucun JavaScript client.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({ tailles: new Map<string, number>(), appels: 0, panne: false }));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/r2-storage", async (original) => ({
  ...(await original<object>()),
  isR2Configured: () => true,
  enteteObjetR2: async (cle: string) => {
    etat.appels++;
    if (etat.panne) throw new Error("panne");
    const taille = etat.tailles.get(cle);
    return taille ? { taille, etag: "x" } : null;
  },
}));

import { CLE_R2_CATALOGUE_2027 } from "@/features/apporteurs-reseau/documents-prives";
import { CLE_R2_CATALOGUE_2027_IMPRIMEUR } from "@/features/apporteurs-reseau/supports/catalogue-2027/modele";

import { VuePourMesClientsV10 } from "../VuePourMesClientsV10";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const apporteur = {
  mode: "apporteur",
  id: ID,
  jeton: "jeton",
  base: `/apporteur/dossier/${ID}/jeton`,
} as const;
const console_ = { mode: "console", id: ID, base: "/fr/admin-x/apporteurs/6f1c/espace" } as const;
const LIEN = `${apporteur.base}/supports/catalogue/pdf`;

const rendre = async (p: Partial<Parameters<typeof VuePourMesClientsV10>[0]> = {}) =>
  renderToStaticMarkup(await VuePourMesClientsV10({ ctx: apporteur, q: "", carte: null, ...p }));
const carte = (html: string) =>
  /<section[^>]*data-carte-catalogue[\s\S]*?<\/section>/.exec(html)?.[0];

beforeEach(() => {
  etat.tailles = new Map([[CLE_R2_CATALOGUE_2027, 7 * 1_048_576]]);
  etat.appels = 0;
  etat.panne = false;
  vi.stubEnv("APPORTEUR_CATALOGUE_2027_ENABLED", "true");
});
afterEach(() => vi.unstubAllEnvs());

describe("la carte du catalogue", () => {
  it("en tête : « Lire » ouvre, « Imprimer (A4) » télécharge, le poids est écrit", async () => {
    const html = await rendre();
    const c = carte(html)!;
    expect(c).toContain(`href="${LIEN}"`);
    expect(c).toContain(`href="${LIEN}?dl=1"`);
    expect(c).toContain("Lire");
    expect(c).toContain("Imprimer (A4)");
    expect(c).toContain("7,0 Mo");
    expect(c).not.toContain("Faire imprimer");
    expect(html.indexOf("data-carte-catalogue")).toBeLessThan(html.indexOf("sb-onglets"));
  });

  it("« Faire imprimer » seulement quand le fichier imprimeur est déposé", async () => {
    etat.tailles.set(CLE_R2_CATALOGUE_2027_IMPRIMEUR, 9 * 1_048_576);
    const c = carte(await rendre())!;
    expect(c).toContain("Faire imprimer");
    expect(c).toContain(`href="${LIEN}?sortie=imprimeur&amp;dl=1"`);
    expect(c).toContain("9,0 Mo");
  });

  it("vue console : mêmes textes, aucun lien", async () => {
    etat.tailles.set(CLE_R2_CATALOGUE_2027_IMPRIMEUR, 9 * 1_048_576);
    const c = carte(await rendre({ ctx: console_ }))!;
    for (const t of ["Lire", "Imprimer (A4)", "Faire imprimer", "7,0 Mo"]) expect(c).toContain(t);
    expect(c).not.toContain("href=");
  });

  it("réglage éteint : rien, et le stockage n'est pas interrogé", async () => {
    vi.stubEnv("APPORTEUR_CATALOGUE_2027_ENABLED", "false");
    expect(await rendre()).not.toContain("data-carte-catalogue");
    expect(etat.appels).toBe(0);
  });

  it("annonce 16 pages, plus jamais 48", async () => {
    const c = carte(await rendre())!;
    expect(c).toContain("16 pages à montrer à vos clients.");
    expect(c).not.toContain("48 pages");
  });

  it("catalogue éteint : écran identique à celui sans la carte", async () => {
    const allume = await rendre();
    vi.stubEnv("APPORTEUR_CATALOGUE_2027_ENABLED", "false");
    expect(await rendre()).toBe(allume.replace(`${carte(allume)!}</section>`, ""));
  });

  it("document absent, ou stockage en panne : carte cachée", async () => {
    etat.tailles.clear();
    expect(await rendre()).not.toContain("data-carte-catalogue");
    etat.panne = true;
    const muet = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await rendre()).not.toContain("data-carte-catalogue");
    muet.mockRestore();
  });

  it("aucun JavaScript client, et pdf-lib chargé par la route seulement", () => {
    const V = join(process.cwd(), "src/app/apporteur/dossier/[id]/[jeton]/_v10");
    const F = join(process.cwd(), "src/features/apporteurs-reseau/supports/catalogue-2027");
    const fichiers = [
      join(V, "supports/CarteCatalogue.tsx"),
      ...readdirSync(F)
        .filter((f) => f.endsWith(".ts"))
        .map((f) => join(F, f)),
    ];
    for (const f of fichiers) expect(readFileSync(f, "utf8")).not.toMatch(/["']use client["']/);
    expect(readFileSync(fichiers[0]!, "utf8")).not.toMatch(/pdf-lib|fontkit|assemblage/);
  });
});
