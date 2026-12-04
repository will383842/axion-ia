import { describe, expect, it } from "vitest";
// @ts-expect-error module .mjs sans types
import * as c from "../../../scripts/seo/controle-metadonnees.mjs";

const T = "Formation IA pour dirigeants de PME : par où commencer"; // 30-60
const D =
  "Une formation courte et concrète pour comprendre ce que l'IA change dans votre PME et décider.";

const html = (t: string, d: string, h1: string) =>
  `<html><head><title>${t}</title><meta name="description" content="${d}"></head><body><h1>${h1}</h1></body></html>`;

describe("contrôle des métadonnées", () => {
  it("extrait titre, description et H1 (entités, balises internes)", () => {
    const m = c.extraireMetadonnees(
      html("A &amp; B", "Desc &quot;x&quot;", "<span>Titre</span>  <b>un</b>"),
    );
    expect(m).toEqual({ titre: "A & B", description: 'Desc "x"', h1: "Titre un" });
  });

  it("accepte content avant name et ne plante pas sans métadonnées", () => {
    expect(c.extraireMetadonnees('<meta content="d" name="description">').description).toBe("d");
    expect(c.extraireMetadonnees("<p>rien</p>")).toEqual({ titre: "", description: "", h1: "" });
  });

  it("une page conforme n'a aucune alerte", () => {
    expect(
      c.controlerPage({ url: "https://x.fr/a", titre: T, description: D, h1: "Titre" }),
    ).toEqual([]);
  });

  it("signale les longueurs hors bornes et les absences", () => {
    const a = c.controlerPage({
      url: "https://x.fr/a",
      titre: "Court",
      description: "x".repeat(200),
      h1: "",
    });
    expect(a.join("|")).toMatch(/titre 5 car/);
    expect(a.join("|")).toMatch(/description 200 car/);
    expect(a).toContain("H1 absent");
    expect(c.controlerPage({ url: "u", titre: "", description: "", h1: "h" })).toEqual(
      expect.arrayContaining(["titre absent", "description absente"]),
    );
  });

  it("bornes incluses", () => {
    const base = { url: "https://x.fr/a", h1: "h" };
    expect(
      c.controlerPage({
        ...base,
        titre: "t".repeat(c.TITRE_MIN),
        description: "d".repeat(c.DESCRIPTION_MAX),
      }),
    ).toEqual([]);
    expect(
      c.controlerPage({
        ...base,
        titre: "t".repeat(c.TITRE_MAX + 1),
        description: "d".repeat(c.DESCRIPTION_MIN),
      }),
    ).toHaveLength(1);
  });

  it("mots interdits ; Grenoble toléré seulement dans une URL grenoble", () => {
    const p = { titre: T + " Grenoble", description: D, h1: "freelance" };
    const hors = c.controlerPage({ url: "https://x.fr/formation", ...p });
    expect(hors.join("|")).toMatch(/Grenoble/);
    expect(hors.join("|")).toMatch(/freelance/);
    const dans = c.controlerPage({ url: "https://x.fr/formation-grenoble", ...p });
    expect(dans.join("|")).not.toMatch(/Grenoble/);
    expect(
      c
        .controlerPage({
          url: "u",
          titre: T,
          description: D + " Aucun gain garanti. Page générée par IA.",
          h1: "h",
        })
        .join("|"),
    ).toMatch(/générée par IA.*Aucun gain garanti/);
  });

  it("jaccard : identique = 1, disjoint = 0, vide = 0", () => {
    expect(c.jaccard("a bc de", "de bc a")).toBe(1);
    expect(c.jaccard("alpha beta", "gamma delta")).toBe(0);
    expect(c.jaccard("", "")).toBe(0);
  });

  it("corpus : doublons de titre/description/H1 et pages sœurs trop proches", () => {
    const pages = [
      { url: "https://x.fr/f/a", titre: T, description: D, h1: "Un" },
      { url: "https://x.fr/f/b", titre: T, description: D + " en plus", h1: "Un" },
      {
        url: "https://x.fr/g/c",
        titre: "Tout autre sujet complètement distinct ici",
        description: "Autre description sans rapport avec les autres pages du site, pour le test.",
        h1: "Deux",
      },
    ];
    const al = c.controlerCorpus(pages);
    expect(al.get("https://x.fr/f/a").join("|")).toMatch(
      /titre dupliqué avec https:\/\/x.fr\/f\/b/,
    );
    expect(al.get("https://x.fr/f/a").join("|")).toMatch(/h1 dupliqué/);
    expect(al.get("https://x.fr/f/a").join("|")).toMatch(/similaire à https:\/\/x.fr\/f\/b/);
    expect(al.get("https://x.fr/g/c")).toEqual([]);
  });

  it("pages de parents différents : pas de similarité comparée", () => {
    const al = c.controlerCorpus([
      { url: "https://x.fr/f/a", titre: "meme titre long ici ok", description: "meme", h1: "a" },
      { url: "https://x.fr/g/a", titre: "meme titre long ici ok", description: "meme", h1: "b" },
    ]);
    expect(al.get("https://x.fr/f/a").join("|")).not.toMatch(/similaire/);
  });

  it("sitemap : locs, échantillon déterministe", () => {
    expect(
      c.extraireLocs(
        "<urlset><url><loc> https://x.fr/a?x=1&amp;y=2 </loc></url><loc>https://x.fr/b</loc></urlset>",
      ),
    ).toEqual(["https://x.fr/a?x=1&y=2", "https://x.fr/b"]);
    const l = Array.from({ length: 100 }, (_, i) => i);
    expect(c.echantillonner(l, 4)).toEqual([0, 25, 50, 75]);
    expect(c.echantillonner(l, 0)).toHaveLength(100);
    expect(c.echantillonner([1, 2], 10)).toEqual([1, 2]);
  });

  it("sorties : Markdown échappe les pipes, CSV neutralise les formules", () => {
    const r = c.controler([{ url: "https://x.fr/a", titre: "=cmd|x", description: "d", h1: "h" }]);
    expect(c.versMarkdown(r)).toContain("| https://x.fr/a |");
    expect(c.versMarkdown(r)).not.toMatch(/[^\\]\|cmd/);
    expect(c.versCsv(r)).toContain(`"'=cmd|x"`);
    expect(
      c.versMarkdown([{ url: "u", titre: T, description: D, h1: "h", alertes: [] }]),
    ).toContain("Aucune alerte");
  });

  it("options : défauts et erreurs", () => {
    expect(c.lireOptions([])).toMatchObject({
      sitemap: c.SITEMAP_DEFAUT,
      echantillon: c.ECHANTILLON_DEFAUT,
    });
    expect(c.lireOptions(["--echantillon", "5"]).echantillon).toBe(5);
    expect(() => c.lireOptions(["--x"])).toThrow();
    expect(() => c.lireOptions(["--echantillon", "-1"])).toThrow();
  });
});
