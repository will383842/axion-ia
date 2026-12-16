import { describe, expect, it, vi } from "vitest";
import { dateDuTitre, lireEntreesDocs, tablesTouchees, tacheVeilleDocsGoogle } from "../index";

const ENV = { SEO_VEILLE_GOOGLE_ENABLED: "true" };
// Pages inventées : 7 entrées de décembre, 2 touchent nos tables (types, plafonds).
const entree = (j: number, titre: string, texte: string) =>
  `<h2>December ${j}, 2026</h2><p>${titre}. ${texte}</p>`;
const PAGE_UPDATES = `<html><body><h1>Journal</h1>${[
  entree(1, "Mise à jour A", "Texte sans rapport."),
  entree(2, "Mise à jour B", "Texte sans rapport."),
  entree(3, "Mise à jour C", "Une retouche d'interface."),
  entree(4, "Mise à jour D", "Texte neutre."),
  entree(5, "Mise à jour E", "Texte neutre."),
  entree(6, "Structured data", "The Course rich result is simplified."),
  entree(7, "Plans", "A sitemap file size limit changes."),
].join("")}</body></html>`;

const reponse = (corps: string, statut = 200) =>
  vi.fn(async () => new Response(corps, { status: statut })) as unknown as typeof fetch;
function prismaFactice(initial: unknown = null) {
  let valeur: unknown = initial;
  const upsert = vi.fn(async (a: { create: { value: unknown } }) => {
    valeur = a.create.value;
    return {};
  });
  return {
    prisma: {
      contentGenConfig: {
        findUnique: vi.fn(async () => (valeur ? { value: valeur } : null)),
        upsert,
      },
    } as never,
    upsert,
  };
}

describe("lecture des pages", () => {
  it("dates de titres", () => {
    expect(dateDuTitre("December 8, 2026")).toBe("2026-12-08");
    expect(dateDuTitre("8 December 2026")).toBe("2026-12-08");
    expect(dateDuTitre("2026-12-08")).toBe("2026-12-08");
    expect(dateDuTitre("Sommaire")).toBeNull();
  });
  it("7 entrées, 2 touchent nos tables", () => {
    const e = lireEntreesDocs(PAGE_UPDATES)!;
    expect(e).toHaveLength(7);
    expect(e.filter((x) => tablesTouchees(x).length > 0).map((x) => tablesTouchees(x))).toEqual([
      ["types-google"],
      ["plafonds-plans"],
    ]);
  });
  it("page non vide sans entrée datée : format inconnu", () => {
    expect(lireEntreesDocs("<html><h2>Intro</h2><p>x</p></html>")).toBeNull();
  });
});

describe("tacheVeilleDocsGoogle", () => {
  it("éteinte par défaut : aucun appel réseau", async () => {
    const f = reponse(PAGE_UPDATES);
    const { prisma } = prismaFactice();
    expect(await tacheVeilleDocsGoogle({ prisma, env: {}, fetcher: f })).toEqual({
      issue: "saute",
      motif: "eteint",
    });
    expect(f).not.toHaveBeenCalled();
  });
  it("signale le neuf une seule fois (empreinte de page) et n'altère aucune table", async () => {
    const { prisma, upsert } = prismaFactice();
    const alerter = vi.fn(async () => true);
    const f = vi.fn(
      async (u: string | URL | Request) =>
        new Response(String(u).includes("/search/updates") ? PAGE_UPDATES : "", { status: 200 }),
    ) as unknown as typeof fetch;
    const r = await tacheVeilleDocsGoogle({ prisma, env: ENV, fetcher: f, alerter });
    expect(r).toMatchObject({ issue: "fait", touchent: 2 });
    expect(alerter).toHaveBeenCalledTimes(1);
    expect(upsert).toHaveBeenCalledTimes(1);
    const r2 = await tacheVeilleDocsGoogle({ prisma, env: ENV, fetcher: f, alerter });
    expect(r2).toMatchObject({ issue: "fait", nouvelles: 0, touchent: 0 });
    expect(alerter).toHaveBeenCalledTimes(1);
  });
  it("pages illisibles ou format inconnu : saut, jamais d'exception", async () => {
    const { prisma, upsert } = prismaFactice();
    expect(await tacheVeilleDocsGoogle({ prisma, env: ENV, fetcher: reponse("", 500) })).toEqual({
      issue: "saute",
      motif: "sources_illisibles",
    });
    const r = await tacheVeilleDocsGoogle({
      prisma,
      env: ENV,
      fetcher: reponse("<html><h2>Intro</h2><p>x</p></html>"),
    });
    expect(r).toMatchObject({ issue: "fait", entrees: 0 });
    expect(upsert).toHaveBeenCalledTimes(1);
  });
});
