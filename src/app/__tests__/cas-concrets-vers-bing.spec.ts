// @vitest-environment node
/**
 * Les cas concrets s'ouvrent EN BASE, sans mise en ligne. L'envoi quotidien doit donc lire les plans du
 * site en ligne : ici, les vraies routes `sitemap-index.xml` et `sitemap-cas-concrets.xml` répondent au vrai
 * script. Entre les deux passages, seule une ligne de la base change.
 */
import { rmSync } from "node:fs";
import { afterAll, beforeEach, expect, it, vi } from "vitest";

const h = vi.hoisted(() => {
  const dossier = `${process.env["TMPDIR"] ?? "/tmp"}/bing-cas-${process.pid}-${Date.now()}`;
  process.env["INDEXNOW_ETAT_FICHIER"] = `${dossier}/etat.json`;
  // Lu à l'import par les plans : même domaine que le script, comme en production.
  process.env["NEXT_PUBLIC_SITE_URL"] = "https://axion-ia.com";
  return { dossier, lignes: [] as { key: string; value: unknown }[] };
});
vi.mock("server-only", () => ({}));
vi.mock("@/lib/telegram", () => ({ sendTelegram: vi.fn(async () => true) }));
vi.mock("@/lib/redis", () => ({ redis: { set: vi.fn(async () => null) } }));
vi.mock("@/lib/prisma", () => ({
  prisma: { setting: { findMany: async () => h.lignes } },
}));
vi.mock("@/app/sitemap", () => ({
  default: async () => [],
  generateSitemaps: async () => [],
  buildExcludeSlugsByType: () => ({}),
  editorialLastmodForSitemapId: () => new Date("2026-06-08T00:00:00Z"),
}));
vi.mock("@/server/exporters/knowledge-sitemap", () => ({
  listKnowledgeSitemapEntries: async () => [],
}));
vi.mock("@/app/sitemap-news.xml/route", () => ({ listRecentNewsEntries: async () => [] }));
vi.mock("@/app/sitemap-news-evergreen.xml/route", () => ({
  listEvergreenNewsEntries: async () => [],
}));
vi.mock("@/server/reviews/presence", () => ({ avisPublies: async () => false }));
vi.mock("@/server/videos/lecture", () => ({ videosPubliees: async () => [] }));
// Clé allumée ; plancher du code figé à deux vagues ouvertes, quoi que le code ouvre demain.
vi.mock("@/lib/cas-concrets/cle", async (original) => ({
  ...(await original<object>()),
  casConcretsAllumes: () => true,
}));
vi.mock("@/lib/cas-concrets/vagues-config", async (original) => {
  const reel = await original<typeof import("@/lib/cas-concrets/vagues-config")>();
  return { ...reel, VAGUES: reel.VAGUES.map((v, i) => ({ ...v, publiee: i < 2 })) };
});

import { GET as index } from "@/app/sitemap-index.xml/route";
import { GET as planCas } from "@/app/sitemap-cas-concrets.xml/route";
import { casParId } from "@/lib/cas-concrets/chargeur";
import { oublierOuvertures } from "@/lib/cas-concrets/etat-effectif";
import { cleVague } from "@/lib/cas-concrets/ouverture-etat";
import { URL_HUB, urlCas } from "@/lib/cas-concrets/seo";
import { VAGUES } from "@/lib/cas-concrets/vagues-config";
import { main as quotidien } from "../../../scripts/daily-indexnow-resubmit";

let recues: string[][] = [];
let lus: string[] = [];

beforeEach(() => {
  oublierOuvertures();
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.stubEnv("INDEXNOW_KEY", "cle-fictive-indexnow-non-secrete");
  vi.stubEnv("BING_WMT_API_KEY", "cle-bing-fictive");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://axion-ia.com");
  for (const m of ["log", "warn", "error"] as const)
    vi.spyOn(console, m).mockImplementation(() => {});
  vi.stubGlobal("fetch", async (adresse: string, init?: RequestInit) => {
    if (adresse.includes("GetUrlSubmissionQuota"))
      return Response.json({ d: { DailyQuota: 1000, MonthlyQuota: 9000 } });
    if (adresse.includes("SubmitUrlBatch")) {
      recues.push((JSON.parse(String(init?.body)) as { urlList: string[] }).urlList);
      return new Response("{}");
    }
    if (adresse.includes("/indexnow")) return new Response("", { status: 202 });
    const chemin = new URL(adresse).pathname;
    lus.push(chemin);
    if (chemin === "/sitemap-index.xml") return index();
    if (chemin === "/sitemap-cas-concrets.xml") return planCas();
    return new Response("<urlset></urlset>");
  });
});
afterAll(() => rmSync(h.dossier, { recursive: true, force: true }));

it("une vague ouverte en base la journée part à Bing au passage de la nuit suivante", async () => {
  const vague = VAGUES.find((v) => !v.publiee)!;
  const attendues = vague.cas.map((id) => urlCas(casParId(id)!.slug));

  vi.setSystemTime(new Date("2026-12-25T02:00:00Z"));
  await quotidien();
  expect(lus).toContain("/sitemap-cas-concrets.xml");
  const avant = recues.flat();
  expect(avant).toContain(URL_HUB);
  expect(avant.filter((u) => attendues.includes(u))).toEqual([]);

  // 08:00 à Paris : une ligne en base, aucune mise en ligne.
  h.lignes = [
    {
      key: cleVague(vague.nom),
      value: { date: "2026-12-25", ouverteLe: "2026-12-25T07:00:00.000Z" },
    },
  ];
  recues = [];
  lus = [];
  vi.setSystemTime(new Date("2026-12-26T02:00:00Z"));
  await quotidien();
  expect(lus).toContain("/sitemap-cas-concrets.xml");
  expect(attendues.length).toBeGreaterThan(0);
  expect(recues.flat()).toEqual(expect.arrayContaining(attendues));
  // Aucun cas déjà accepté la veille ne repart (le hub, lui, a changé de date).
  const dejaVus = recues.flat().filter((u) => avant.includes(u) && !attendues.includes(u));
  expect(dejaVus.filter((u) => !u.includes("/situations") && u !== URL_HUB)).toEqual([]);
}, 60_000);
