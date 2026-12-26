// @vitest-environment node
/**
 * Envoi quotidien joué de bout en bout, réseau simulé : après IndexNow, et quoi qu'il réponde, Bing reçoit
 * les premières pages de sa file, dans le restant lu chez lui moins la réserve.
 */
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { STRATEGIC_PATHS } from "@/lib/seo/indexnow-chemins";
import type { EtatEnvois } from "@/lib/seo/indexnow-delta";

// Lu à l'import par le script : sans cela, le test écrirait dans le dépôt.
const dossier = vi.hoisted(() => {
  const d = `${process.env["TMPDIR"] ?? "/tmp"}/bing-quotidien-${process.pid}-${Date.now()}`;
  process.env["INDEXNOW_ETAT_FICHIER"] = `${d}/etat.json`;
  return d;
});
vi.mock("@/lib/telegram", () => ({ sendTelegram: vi.fn(async () => true) }));
vi.mock("@/lib/redis", () => ({ redis: { set: vi.fn(async () => null) } }));

import { main as quotidien } from "../../../scripts/daily-indexnow-resubmit";

const SITE = "https://axion-ia.com";
const CLE_BING = "cle+bing/fictive";
const VIEUX = "2026-01-01T00:00:00.000Z";
const FICHIER = path.join(dossier, "etat.json");
const strategiques = STRATEGIC_PATHS.map((p) => `${SITE}/fr${p === "/" ? "" : p}`);
const ville = (i: number) => `${SITE}/fr/implantations/v${i}`;
const recent = (heures = 1) => new Date(Date.now() - heures * 3_600_000).toISOString();

type Quota = { DailyQuota: unknown; MonthlyQuota: unknown } | number;
let dates: Record<string, string> = {};
let quota: Quota = { DailyQuota: 100, MonthlyQuota: 5000 };
let statutIndexNow = 202;
let bing: { statut: number; corps?: (adresse: string) => string } = { statut: 200 };
let recues: string[][] = [];
let lectures = 0;
let planEnPanne = "";
let reponsePanne = () => new Response("", { status: 503 });
const journaux: string[] = [];

async function reseau(adresse: string | URL, init?: RequestInit): Promise<Response> {
  const u = String(adresse);
  if (u.includes("GetUrlSubmissionQuota")) {
    lectures += 1;
    return typeof quota === "number"
      ? new Response(`refus ${u}`, { status: quota })
      : Response.json({ d: quota });
  }
  if (u.includes("SubmitUrlBatch")) {
    recues.push((JSON.parse(String(init?.body)) as { urlList: string[] }).urlList);
    if (bing.statut === 0) throw new Error(`connexion coupée ${u}`);
    return new Response(bing.corps?.(u) ?? "{}", { status: bing.statut });
  }
  if (u.includes("/indexnow"))
    return new Response("", { status: u.includes("yandex") ? statutIndexNow : 403 });
  const chemin = new URL(u).pathname;
  if (chemin === planEnPanne) return reponsePanne();
  if (chemin === "/sitemap-index.xml")
    return new Response(
      ["/sitemap/pages.xml", "/sitemap/villes.xml", "/sitemap-images.xml"]
        .map((c) => `<sitemap><loc>${SITE}${c}</loc></sitemap>`)
        .join(""),
    );
  const urlset = (l: string[], date = true) =>
    new Response(
      `<urlset>${l.map((x) => `<url><loc>${x}</loc>${date ? `<lastmod>${dates[x]}</lastmod>` : ""}</url>`).join("")}</urlset>`,
    );
  const estVille = (l: string) => l.includes("/implantations/");
  if (chemin === "/sitemap/pages.xml")
    return urlset(Object.keys(dates).filter((l) => !estVille(l)));
  if (chemin === "/sitemap/villes.xml") return urlset(Object.keys(dates).filter(estVille));
  // Plan d'images : mêmes pages, sans date. Elles doivent rester datées pour Bing.
  if (chemin === "/sitemap-images.xml") return urlset(Object.keys(dates).slice(0, 3), false);
  throw new Error(`appel inattendu : ${u}`);
}

const etat = () => JSON.parse(readFileSync(FICHIER, "utf8")) as EtatEnvois;
const journal = () => journaux.join("\n");
/** Premier passage, puis table rase des relevés. */
async function amorcer(): Promise<void> {
  await quotidien();
  recues = [];
  lectures = 0;
  journaux.length = 0;
}

beforeEach(() => {
  rmSync(dossier, { recursive: true, force: true });
  dates = Object.fromEntries([...strategiques, ville(1), ville(2)].map((l) => [l, VIEUX]));
  quota = { DailyQuota: 100, MonthlyQuota: 5000 };
  statutIndexNow = 202;
  bing = { statut: 200 };
  recues = [];
  lectures = 0;
  planEnPanne = "";
  reponsePanne = () => new Response("", { status: 503 });
  journaux.length = 0;
  process.exitCode = 0;
  vi.stubEnv("INDEXNOW_KEY", "cle-fictive-indexnow-non-secrete");
  vi.stubEnv("BING_WMT_API_KEY", CLE_BING);
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", SITE);
  vi.stubEnv("GITHUB_ACTIONS", "");
  vi.stubGlobal("fetch", vi.fn(reseau));
  for (const m of ["log", "warn", "error"] as const) {
    vi.spyOn(console, m).mockImplementation((...a) => void journaux.push(a.map(String).join(" ")));
  }
});
afterEach(() => {
  const code = process.exitCode;
  process.exitCode = 0;
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  // Dans tous les cas : jamais la clé, jamais d'adresse d'API, jamais un cron en échec.
  expect(journal()).not.toMatch(/cle\+bing|cle%2Bbing|cle-fictive|apikey=(?!\[clé\])/);
  expect(code ?? 0).toBe(0);
});
afterAll(() => rmSync(dossier, { recursive: true, force: true }));

describe("envoi quotidien à Bing", () => {
  it("premier passage : les pages récentes seulement ; les anciennes sont connues, sans envoi", async () => {
    dates[ville(2)] = recent();
    await quotidien();
    expect(recues).toEqual([[ville(2)]]);
    expect(Object.keys(etat().empreintesBing ?? {})).toHaveLength(strategiques.length + 2);
    expect(journal()).toMatch(/restant lu 100 · envoyées 1 · acceptées 1 · en attente 0/);
  });

  it("rien de changé : aucun appel à Bing, pas même le quota", async () => {
    await amorcer();
    await quotidien();
    expect([recues.length, lectures]).toEqual([0, 0]);
  });

  it("page modifiée : part une fois malgré deux passages ; remodifiée : repart", async () => {
    await amorcer();
    dates[strategiques[1]!] = recent(2);
    await quotidien();
    await quotidien();
    expect(recues).toEqual([[strategiques[1]]]);
    dates[strategiques[1]!] = recent(1);
    await quotidien();
    expect(recues).toHaveLength(2);
  });

  it("300 modifiées : le restant moins 30, puis plus rien le même jour, puis la suite", async () => {
    await amorcer();
    for (let i = 0; i < 300; i++) dates[ville(i)] = recent();
    await quotidien();
    quota = { DailyQuota: 30, MonthlyQuota: 4930 };
    await quotidien();
    expect(recues.map((l) => l.length)).toEqual([70]);
    expect(journal()).toMatch(/restant lu 30 · envoyées 0 · acceptées 0 · en attente 230/);
    quota = { DailyQuota: 100, MonthlyQuota: 4930 };
    await quotidien();
    expect(new Set(recues.flat()).size).toBe(140);
  });

  it("restant du mois plus petit que celui du jour : il borne l'envoi", async () => {
    await amorcer();
    for (let i = 0; i < 50; i++) dates[ville(i)] = recent();
    quota = { DailyQuota: 100, MonthlyQuota: 7 };
    await quotidien();
    expect(recues.map((l) => l.length)).toEqual([7]);
  });

  it.each<[string, Quota, RegExp]>([
    ["500", 500, /quota illisible/],
    ["sans nombre", { DailyQuota: "?", MonthlyQuota: 5000 }, /quota illisible/],
    ["mois absent", { DailyQuota: 100, MonthlyQuota: null }, /quota illisible/],
    ["clé refusée", 401, /clé refusée/],
  ])("quota %s : rien n'est envoyé, avertissement, file gardée", async (_nom, valeur, motif) => {
    await amorcer();
    dates[ville(1)] = recent();
    quota = valeur;
    await quotidien();
    expect(recues).toEqual([]);
    expect(journal()).toMatch(motif);
    quota = { DailyQuota: 100, MonthlyQuota: 5000 };
    await quotidien();
    expect(recues).toEqual([[ville(1)]]);
  });

  it.each([
    ["refus pour quota", { statut: 400, corps: (u: string) => `exceeded quota ${u}` }],
    ["clé refusée à l'envoi", { statut: 403, corps: (u: string) => `InvalidApiKey ${u}` }],
    ["panne réseau", { statut: 0 }],
  ])("%s : rien n'est marqué, tout est redonné le lendemain", async (_nom, reponse) => {
    await amorcer();
    // Une seule date pour les deux : deux appels à `recent()` peuvent tomber à 1 ms d'écart et inverser la file.
    dates[ville(1)] = dates[ville(2)] = recent();
    bing = reponse;
    await quotidien();
    expect(etat().empreintesBing?.[ville(1)]).toBe(VIEUX);
    expect(etat().empreintes[ville(1)]).toBe(dates[ville(1)]);
    expect(journal()).toMatch(/2 page\(s\) gardée\(s\)/);
    bing = { statut: 200 };
    await quotidien();
    expect(recues.at(-1)).toEqual([ville(1), ville(2)]);
  });

  it("refus au milieu (deuxième lot de 500) : aucune page du passage n'est marquée", async () => {
    await amorcer();
    for (let i = 0; i < 600; i++) dates[ville(i)] = recent();
    quota = { DailyQuota: 2000, MonthlyQuota: 9000 };
    let n = 0;
    const suite = vi.fn(async (u: string | URL, init?: RequestInit) =>
      String(u).includes("SubmitUrlBatch") && ++n === 2
        ? new Response("refus", { status: 400 })
        : reseau(u, init),
    );
    vi.stubGlobal("fetch", suite);
    await quotidien();
    expect(n).toBe(2);
    expect(Object.values(etat().empreintesBing ?? {}).every((d) => d === VIEUX)).toBe(true);
  });

  it("IndexNow refusé partout : Bing est servi quand même", async () => {
    await amorcer();
    dates[ville(1)] = recent();
    statutIndexNow = 403;
    await quotidien();
    expect(recues).toEqual([[ville(1)]]);
    expect(etat().empreintes[ville(1)]).toBe(VIEUX);
    expect(etat().empreintesBing?.[ville(1)]).toBe(dates[ville(1)]);
  });

  it("clé Bing absente : rien n'est fait, une ligne ; IndexNow et son état comme avant", async () => {
    vi.stubEnv("BING_WMT_API_KEY", "");
    await quotidien();
    expect([recues.length, lectures]).toEqual([0, 0]);
    expect(journaux.filter((l) => l.includes("API Bing directe"))).toHaveLength(1);
    expect(etat().empreintesBing).toBeUndefined();
    expect(Object.keys(etat().empreintes).length).toBeGreaterThan(0);
  });

  it("essai à blanc (les deux clés retirées) : aucun appel réseau, aucun état écrit", async () => {
    vi.stubEnv("INDEXNOW_KEY", "");
    vi.stubEnv("BING_WMT_API_KEY", "");
    dates[ville(1)] = recent();
    await quotidien();
    expect(fetch).not.toHaveBeenCalled();
    expect(existsSync(FICHIER)).toBe(false);
  });

  it("état perdu ou illisible : pas de renvoi en masse", async () => {
    for (let i = 0; i < 300; i++) dates[ville(i)] = VIEUX;
    dates[ville(7)] = recent();
    await amorcer();
    writeFileSync(FICHIER, "{abîmé");
    await quotidien();
    expect(recues).toEqual([[ville(7)]]);
  });

  it.each([
    ["en panne", () => new Response("", { status: 503 })],
    ["remplacé par une page de contrôle", () => new Response("<html>un instant</html>")],
  ])(
    "premier passage avec un plan %s : reporté, sinon ses vieilles pages passeraient pour neuves",
    async (_nom, panne) => {
      for (let i = 0; i < 300; i++) dates[ville(i)] = VIEUX;
      dates[strategiques[0]!] = recent();
      planEnPanne = "/sitemap/villes.xml";
      reponsePanne = panne;
      await quotidien();
      expect(recues).toEqual([]);
      expect(etat().empreintesBing).toBeUndefined();
      expect(journal()).toMatch(/premier passage reporté/);
      planEnPanne = "";
      await quotidien();
      expect(recues).toEqual([[strategiques[0]]]);
    },
  );

  it("plan en panne un autre jour : les autres pages partent, les siennes ne sont pas oubliées", async () => {
    await amorcer();
    dates[ville(1)] = recent();
    dates[strategiques[0]!] = recent();
    planEnPanne = "/sitemap/villes.xml";
    await quotidien();
    planEnPanne = "";
    await quotidien();
    expect(recues).toEqual([[strategiques[0]], [ville(1)]]);
  });

  it("une adresse d'un autre domaine n'entre pas dans le lot : Bing refuserait le lot entier", async () => {
    await amorcer();
    dates["https://exemple.org/fr/x"] = recent();
    dates[strategiques[0]!] = recent();
    await quotidien();
    expect(recues).toEqual([[strategiques[0]]]);
  });
});
