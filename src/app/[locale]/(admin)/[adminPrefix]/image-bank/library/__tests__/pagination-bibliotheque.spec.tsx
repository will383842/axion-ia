/**
 * IMAGES-170 — bibliothèque de la console paginée (60 par page), en lecture seule.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({
  images: [] as Array<{ id: string; createdAt: Date }>,
  autorise: true,
  count: [] as Array<{ where: unknown }>,
  findMany: [] as Array<{
    where: unknown;
    orderBy: Array<Record<string, "asc" | "desc">>;
    skip?: number;
    take?: number;
  }>,
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    imageAsset: {
      count: vi.fn(async (args: { where: unknown }) => {
        etat.count.push(args);
        return etat.images.length;
      }),
      // Trie comme la base : sans départage, l'ordre des ex æquo change d'une requête à l'autre.
      findMany: vi.fn(async (args: (typeof etat.findMany)[number]) => {
        etat.findMany.push(args);
        const ordre = [args.orderBy].flat();
        const lignes = [...etat.images];
        if (etat.findMany.length % 2 === 0) lignes.reverse();
        lignes.sort((a, b) => {
          for (const critere of ordre) {
            const [cle, sens] = Object.entries(critere)[0]!;
            const va = a[cle as "id" | "createdAt"];
            const vb = b[cle as "id" | "createdAt"];
            if (va < vb) return sens === "asc" ? -1 : 1;
            if (va > vb) return sens === "asc" ? 1 : -1;
          }
          return 0;
        });
        const debut = args.skip ?? 0;
        return lignes.slice(debut, debut + (args.take ?? lignes.length)).map((l) => ({
          id: l.id,
          slug: l.id,
          module: null,
          seoScore: 0,
          publishedAt: null,
          lqipDataUri: null,
          translations: [],
        }));
      }),
    },
  },
}));
vi.mock("@/server/auth/garde-page", () => ({
  gardePage: vi.fn(async () =>
    etat.autorise ? { autorise: true } : { autorise: false, motif: "role" },
  ),
}));
vi.mock("@/server/image-bank/utils/paths", () => ({ resolveAdminThumbSrc: () => null }));
vi.mock("@/components/admin/image-bank/AdminImageThumb", () => ({ AdminImageThumb: () => null }));
vi.mock("@/components/admin/ui/AccesRefuse", () => ({ AccesRefuse: () => <p>refus</p> }));

import LibraryPage from "../page";
import { MODULES, libelleTypeSource } from "@/server/image-bank/taxonomy";
import { lireFiltres } from "@/server/image-bank/utils/pagination-bibliotheque";

const BASE = "/fr/console/image-bank/library";

async function afficher(searchParams: Record<string, string | string[]> = {}) {
  cleanup();
  render(
    await LibraryPage({
      params: Promise.resolve({ locale: "fr", adminPrefix: "console" }),
      searchParams: Promise.resolve(searchParams),
    }),
  );
  return screen
    .queryAllByRole("link")
    .map((a) => a.getAttribute("href") ?? "")
    .filter((h) => h.startsWith(`${BASE}/`))
    .map((h) => h.slice(BASE.length + 1));
}

const lien = (nom: string) => screen.getByRole("link", { name: nom }).getAttribute("href");

beforeEach(() => {
  // 384 images créées par paquets de 100 au même instant, comme un import en lot.
  etat.images = Array.from({ length: 384 }, (_, i) => ({
    id: `img-${String(i).padStart(3, "0")}`,
    createdAt: new Date(2026, 0, 1 + Math.floor(i / 100)),
  }));
  etat.autorise = true;
  etat.count = [];
  etat.findMany = [];
});
afterEach(cleanup);

describe("bibliothèque paginée", () => {
  it("384 images = 7 pages, sans doublon ni manque", async () => {
    const vues: string[] = [];
    for (let p = 1; p <= 7; p++) vues.push(...(await afficher({ page: String(p) })));
    expect(vues).toHaveLength(384);
    expect(new Set(vues).size).toBe(384);
    expect(screen.getByText("Page 7 sur 7")).toBeTruthy();
    expect(screen.getByText("361 à 384 sur 384 images")).toBeTruthy();
  });

  it("dit le total et la tranche", async () => {
    expect(await afficher({ page: "2" })).toHaveLength(60);
    expect(screen.getByText("61 à 120 sur 384 images")).toBeTruthy();
  });

  it.each([
    ["absente", {}],
    ["vide", { page: "" }],
    ["non numérique", { page: "abc" }],
    ["à virgule", { page: "2.5" }],
    ["nulle", { page: "0" }],
    ["négative", { page: "-3" }],
    ["répétée", { page: ["2", "3"] }],
  ])("page %s : page 1", async (_, sp) => {
    await afficher(sp as Record<string, string | string[]>);
    expect(etat.findMany[0]).toMatchObject({ skip: 0, take: 60 });
    expect(screen.getByText("Page 1 sur 7")).toBeTruthy();
  });

  it.each(["8", "9999", "9".repeat(400)])("au-delà de la fin : dernière page", async (page) => {
    await afficher({ page });
    expect(etat.findMany[0]?.skip).toBe(360);
    expect(screen.getByText("Page 7 sur 7")).toBeTruthy();
  });

  it("compte avec le même filtre que la liste", async () => {
    await afficher({ status: "published", module: "ville" });
    expect(etat.count[0]?.where).toEqual({
      deletedAt: null,
      publishedAt: { not: null },
      module: "ville",
    });
    expect(etat.count[0]?.where).toEqual(etat.findMany[0]?.where);
  });

  it("la pagination garde les filtres, les onglets ramènent à la page 1", async () => {
    await afficher({ status: "draft", module: "ville", page: "3" });
    expect(lien("← Précédent")).toBe(`${BASE}?status=draft&module=ville&page=2`);
    expect(lien("Suivant →")).toBe(`${BASE}?status=draft&module=ville&page=4`);
    expect(lien("Tous")).toBe(`${BASE}?module=ville`);
    expect(lien("Publiés")).toBe(`${BASE}?status=published&module=ville`);
    expect(lien("Brouillons")).toBe(`${BASE}?status=draft&module=ville`);
  });

  // Constaté dans un navigateur : `module` répété ou octet nul = écran d'erreur ; statut inconnu = aucun onglet actif.
  it.each([
    ["module répété", { module: ["audits", "logo"] }],
    ["module avec octet nul", { module: "\u0000" }],
    ["module vide", { module: "" }],
    ["module inconnu", { module: "zzz" }],
    ["statut inconnu", { status: "zzz" }],
    ["statut vide", { status: "" }],
    ["statut répété", { status: ["draft", "published"] }],
  ])("%s : filtre ignoré, onglet « Tous » actif, liens propres", async (_, sp) => {
    await afficher({ ...sp, page: "2" });
    expect(etat.count[0]?.where).toEqual({ deletedAt: null });
    expect(screen.getByRole("link", { name: "Tous" }).getAttribute("aria-current")).toBe("page");
    expect(lien("Suivant →")).toBe(`${BASE}?page=3`);
  });

  it("chaque module des lots du dépôt reste un filtre accepté", async () => {
    const racine = join(process.cwd(), "docs/image-bank");
    const lots = readdirSync(racine, { recursive: true })
      .map(String)
      .filter((f) => /(^|[\\/])(fiches|fiches-validees|portraits)\.json$/.test(f))
      .flatMap((f) => JSON.parse(readFileSync(join(racine, f), "utf8")) as { module: string }[])
      .map((e) => e.module);
    const semis = ["scripts/seed-images.cjs", "prisma/seeds/image-bank/seed-images.ts"].flatMap(
      (f) =>
        [...readFileSync(join(process.cwd(), f), "utf8").matchAll(/\bmodule: "([^"]+)"/g)].map(
          (m) => m[1]!,
        ),
    );
    const modules = [...new Set([...lots, ...semis])];
    expect(modules).toEqual(expect.arrayContaining([...MODULES, "portraits"]));
    for (const nom of modules) expect(lireFiltres({ module: nom }).module).toBe(nom);
  });

  it("aucune image : ni tranche ni pagination", async () => {
    etat.images = [];
    await afficher({ page: "4" });
    expect(screen.getByText("0 image")).toBeTruthy();
    expect(screen.queryByRole("navigation", { name: "Pagination" })).toBeNull();
  });

  it("accès refusé : aucune lecture en base", async () => {
    etat.autorise = false;
    await afficher({ page: "2" });
    expect(etat.count).toHaveLength(0);
    expect(etat.findMany).toHaveLength(0);
  });
});

describe("libellés d'origine", () => {
  it.each([
    ["photo", "Photographie"],
    ["illustration", "Illustration"],
    ["ai_generated", "Générée par IA"],
    ["local", "Fichier local"],
    ["upload", "Téléversée depuis la console"],
    ["imported", "Importée"],
    ["original", "Création originale"],
    ["schema", "Schéma"],
    ["epingle", "Épingle"],
  ])("%s → %s", (valeur, libelle) => {
    expect(libelleTypeSource(valeur)).toBe(libelle);
  });

  it("garde le repli pour une valeur inconnue", () => {
    expect(libelleTypeSource("autre")).toBe("« autre »");
    expect(libelleTypeSource("")).toBe("—");
  });
});
