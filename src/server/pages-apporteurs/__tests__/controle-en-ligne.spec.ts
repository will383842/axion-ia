import { describe, expect, it } from "vitest";

import { controlerEnLigne, pagesFermeesVisibles } from "../controle-en-ligne";

import { BASE, chemin, page, repondre, site, type Site } from "./site-factice";

const OUVERTES = ["a", "b"];
const controler = (s: Site, fetchPerso?: typeof fetch) =>
  controlerEnLigne({
    base: BASE,
    ouvertes: OUVERTES.map((slug) => ({
      url: `${BASE}${chemin(slug)}`,
      slug,
      vague: "plancher",
    })),
    fermees: [`${BASE}${chemin("fermee")}`],
    fetch: fetchPerso ?? (async (u) => repondre(s, String(u))),
    maintenant: () => new Date("2027-01-10T07:00:00Z"),
  });
const motifs = async (s: Site) => (await controler(s)).defauts.map((d) => d.motif).join(" | ");

describe("contrôle en ligne", () => {
  it("tout va bien : vert", async () => {
    const r = await controler(site(OUVERTES));
    expect(r).toMatchObject({ vert: true, pages: 2, sha: "abc", derniereVague: "plancher" });
  });

  it.each<[string, (s: Site) => void, RegExp]>([
    ["404", (s) => s.pages.delete("a"), /répond 404/],
    ["deux h1", (s) => s.pages.set("a", page("a") + "<h1>x</h1>"), /2 titres principaux/],
    [
      "noindex",
      (s) => s.pages.set("a", page("a") + '<meta name="robots" content="noindex"/>'),
      /noindex/,
    ],
    ["canonique", (s) => s.pages.set("a", page("b")), /adresse canonique fausse/],
    [
      "JSON-LD illisible",
      (s) => s.pages.set("a", page("a").replace('{"@type"', "{@type")),
      /JSON-LD\) illisible/,
    ],
    ["absente du plan", (s) => (s.plan = ["b"]), /absente du plan/],
    ["lien mort", (s) => s.pages.set("a", page("a", ["fermee"])), /lien vers une page fermée/],
  ])("page ouverte : %s", async (_, casser, attendu) => {
    const s = site(OUVERTES);
    casser(s);
    expect(await motifs(s)).toMatch(attendu);
    expect((await controler(s)).vert).toBe(false);
  });

  it("page fermée servie ou au plan du site : visible", async () => {
    for (const casser of [
      (s: Site) => s.pages.set("fermee", page("fermee")),
      (s: Site) => s.plan.push("fermee"),
    ]) {
      const s = site(OUVERTES);
      casser(s);
      expect(pagesFermeesVisibles((await controler(s)).defauts)).toEqual([chemin("fermee")]);
    }
  });

  it("page fermée en erreur 500 : rouge, mais pas « visible »", async () => {
    const s = site(OUVERTES);
    const r = await controler(s, async (u) =>
      String(u).endsWith("/fermee") ? new Response("x", { status: 500 }) : repondre(s, String(u)),
    );
    expect(r.vert).toBe(false);
    expect(pagesFermeesVisibles(r.defauts)).toEqual([]);
  });

  it("deux versions du site : annulé", async () => {
    const s = site(OUVERTES);
    let n = 0;
    const r = await controler(s, async (u) => repondre({ ...s, sha: `v${n++ % 2}` }, String(u)));
    expect(r).toMatchObject({ annule: true, sha: null });
  });
});
