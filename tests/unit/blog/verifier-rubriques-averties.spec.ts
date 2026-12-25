// @vitest-environment node
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  LISTES,
  RUBRIQUES_AVERTIES,
  TEXTE_RUBRIQUE_VIDE,
  executer,
  rubriqueVide,
} from "../../../scripts/ci/verifier-listes-pleines.mjs";

const RUBRIQUE = "/fr/blog/categorie/blog-formations-ia";
// Une rubrique vide porte quand même un lien d'article ailleurs dans la page.
const vide = `<a href="/fr/blog/un-article">x</a><p>${TEXTE_RUBRIQUE_VIDE}</p>`;
const pleine = `<a href="/fr/blog/un-article">x</a>`;

function faux({ rubrique = pleine as string | Error, listesPleines = true } = {}) {
  return vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.method === "POST") return new Response("{}", { status: 200 });
    const chemin = new URL(url).pathname;
    const liste = LISTES.find((l: { chemin: string }) => l.chemin === chemin);
    if (liste) {
      return new Response(listesPleines ? `<a href="/fr/${liste.section}/une-fiche">x</a>` : "");
    }
    if (chemin !== RUBRIQUE) return new Response(pleine);
    if (rubrique instanceof Error) throw rubrique;
    return new Response(rubrique);
  });
}

async function lancer(fetchImpl: ReturnType<typeof faux>) {
  const journal: string[] = [];
  const code = await executer({
    fetchImpl,
    secret: "secret-de-test",
    tentatives: 2,
    pause: async () => {},
    log: (l: string) => journal.push(l),
  });
  return { code, avertissements: journal.filter((l) => l.startsWith("::warning::")), journal };
}

const revalidations = (f: ReturnType<typeof faux>) =>
  f.mock.calls.filter(([, init]) => init?.method === "POST");

describe("rubriques du blog : avertissement seulement", () => {
  it("couvre les cinq rubriques, hors de LISTES", () => {
    expect(RUBRIQUES_AVERTIES).toHaveLength(5);
    const listes = LISTES.map((l: { chemin: string }) => l.chemin);
    expect(RUBRIQUES_AVERTIES.filter((c: string) => listes.includes(c))).toEqual([]);
  });

  it("cherche le texte réellement affiché par CorpsRubrique.tsx", () => {
    const source = readFileSync(
      path.resolve(process.cwd(), "src/app/[locale]/blog/_v2027/CorpsRubrique.tsx"),
      "utf8",
    );
    expect(source).toContain(TEXTE_RUBRIQUE_VIDE);
  });

  it("reconnaît une rubrique vide malgré un lien d'article", () => {
    expect(rubriqueVide(vide)).toBe(true);
    expect(rubriqueVide(pleine)).toBe(false);
  });

  it("rubrique pleine : aucun avertissement, code 0", async () => {
    const r = await lancer(faux());
    expect(r.code).toBe(0);
    expect(r.avertissements).toEqual([]);
  });

  it("rubrique vide : avertissement, code 0, aucune revalidation", async () => {
    const f = faux({ rubrique: vide });
    const r = await lancer(f);
    expect(r.code).toBe(0);
    expect(r.avertissements).toHaveLength(1);
    expect(r.avertissements[0]).toContain(RUBRIQUE);
    expect(revalidations(f)).toEqual([]);
  });

  it("erreur réseau : avertissement sans échec ni corps d'erreur dans le journal", async () => {
    const r = await lancer(faux({ rubrique: new TypeError("detail-interne") }));
    expect(r.code).toBe(0);
    expect(r.avertissements).toHaveLength(1);
    expect(r.avertissements[0]).toContain(RUBRIQUE);
    expect(r.journal.join("\n")).not.toContain("detail-interne");
  });

  it("listes vides : le code reste 1 et la réparation ne vise pas les rubriques", async () => {
    const f = faux({ rubrique: vide, listesPleines: false });
    const r = await lancer(f);
    expect(r.code).toBe(1);
    expect(r.avertissements).toHaveLength(1);
    for (const [, init] of revalidations(f)) {
      expect(String(init?.body)).not.toContain("/categorie/");
    }
  });
});
