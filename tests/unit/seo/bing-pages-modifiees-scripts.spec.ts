// @vitest-environment node
/**
 * Les deux scripts de bout en bout, réseau simulé : la mise en ligne n'envoie à l'API Bing que les
 * pages stratégiques modifiées, le quotidien donne les autres, et les deux partagent le même état.
 */
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { main as quotidien } from "../../../scripts/daily-indexnow-resubmit";
import { main as miseEnLigne } from "../../../scripts/indexnow-ping";
import { STRATEGIC_PATHS } from "@/lib/seo/indexnow-chemins";
import { submitUrlsToBingDetaille } from "@/lib/seo/bing-wmt-submit";

// Lu à l'import par le quotidien : sans cela, le test écrirait l'état IndexNow dans le dépôt.
vi.hoisted(() => {
  process.env["INDEXNOW_ETAT_FICHIER"] = "/dev/null/etat.json";
});
vi.mock("@/lib/telegram", () => ({ sendTelegram: vi.fn(async () => true) }));
vi.mock("@/lib/redis", () => ({ redis: { set: vi.fn(async () => null) } }));

const SITE = "https://axion-ia.com";
const CLE_BING = "cle+bing/fictive";
const VIEUX = "2026-01-01T00:00:00.000Z";
const strategiques = STRATEGIC_PATHS.map((p) => `${SITE}/fr${p === "/" ? "" : p}`);

let dossier = "";
let dates: Record<string, string> = {};
let quota = 100;
let indexNowStatut = 202;
let bingPanne: "aucune" | "503" | "quota-illisible" = "aucune";
let bing: string[][] = [];
let indexnow: string[][] = [];
let lecturesQuota = 0;
const journaux: string[] = [];

const urlset = (locs: string[]) =>
  `<urlset>${locs.map((l) => `<url><loc>${l}</loc><lastmod>${dates[l]}</lastmod><priority>0.6</priority></url>`).join("")}</urlset>`;

async function reseau(adresse: string | URL, init?: RequestInit): Promise<Response> {
  const u = String(adresse);
  const corps = () => (JSON.parse(String(init?.body)) as { urlList: string[] }).urlList;
  if (u.includes("GetUrlSubmissionQuota")) {
    lecturesQuota += 1;
    if (bingPanne === "quota-illisible") return new Response("panne", { status: 500 });
    return Response.json({ d: { DailyQuota: quota, MonthlyQuota: 5000 } });
  }
  if (u.includes("SubmitUrlBatch")) {
    if (bingPanne === "503") return new Response(`panne sur ${u}`, { status: 503 });
    if (corps().length > quota) return new Response("exceeded daily quota", { status: 400 });
    quota -= corps().length;
    bing.push(corps());
    return new Response("{}");
  }
  if (u.includes("indexnow")) {
    if (u.includes("indexnow.org") || u.includes("bing.com"))
      return new Response("", { status: 403 });
    if (indexNowStatut < 300) indexnow.push(corps());
    return new Response("", { status: indexNowStatut });
  }
  const chemin = new URL(u).pathname;
  const recrutement = `${SITE}/fr/devenir-commercial-ia`;
  if (chemin === "/sitemap-index.xml") {
    const subs = ["/sitemap/pages.xml", "/sitemap-recrutement.xml"];
    return new Response(subs.map((c) => `<sitemap><loc>${SITE}${c}</loc></sitemap>`).join(""));
  }
  if (chemin === "/sitemap/pages.xml") {
    return new Response(urlset(Object.keys(dates).filter((l) => l !== recrutement)));
  }
  if (chemin === "/sitemap/implantations.xml") return new Response(urlset([]));
  if (chemin === "/sitemap-recrutement.xml") return new Response(urlset([recrutement]));
  throw new Error(`appel inattendu : ${u}`);
}

const recent = () => new Date(Date.now() - 3_600_000).toISOString();
const page = (i: number) => `${SITE}/fr/implantations/v${i}`;

beforeEach(() => {
  dossier = mkdtempSync(path.join(tmpdir(), "bing-etat-"));
  dates = Object.fromEntries([...strategiques, page(1), page(2)].map((l) => [l, VIEUX]));
  quota = 100;
  indexNowStatut = 202;
  bingPanne = "aucune";
  bing = [];
  indexnow = [];
  lecturesQuota = 0;
  journaux.length = 0;
  process.exitCode = 0;
  vi.stubEnv("INDEXNOW_KEY", "cle-fictive-indexnow-non-secrete");
  vi.stubEnv("BING_WMT_API_KEY", CLE_BING);
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", SITE);
  vi.stubEnv("BING_ETAT_FICHIER", path.join(dossier, "bing.json"));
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
  rmSync(dossier, { recursive: true, force: true });
  expect(journaux.join("\n")).not.toMatch(/cle\+bing|cle%2Bbing|cle-fictive/);
  expect([0, 1]).toContain(code ?? 0);
});

describe("mise en ligne et passage quotidien", () => {
  it("rien n'a changé : aucun appel à Bing à la mise en ligne, IndexNow reçoit tout comme avant", async () => {
    await quotidien();
    expect(bing).toEqual([]);
    await miseEnLigne();
    await miseEnLigne();
    expect(bing).toEqual([]);
    expect(lecturesQuota).toBe(0);
    expect(indexnow.at(-1)).toEqual(strategiques);
    expect(process.exitCode).toBe(0);
  });

  it("une page stratégique changée part UNE fois malgré deux mises en ligne et un quotidien", async () => {
    await quotidien();
    dates[strategiques[1]!] = recent();
    await miseEnLigne();
    await miseEnLigne();
    await quotidien();
    expect(bing).toEqual([[strategiques[1]]]);
    expect(journaux.join("\n")).toMatch(
      /changées 1 · envoyées 1 · acceptées 1 · reportées 0 · quota restant 99/,
    );
  });

  it("le quotidien donne les autres pages modifiées à Bing", async () => {
    await quotidien();
    dates[page(2)] = recent();
    await miseEnLigne();
    expect(bing).toEqual([]);
    await quotidien();
    expect(bing).toEqual([[page(2)]]);
  });

  it("état perdu : la mise en ligne n'envoie rien et n'écrit rien", async () => {
    dates[strategiques[0]!] = recent();
    await miseEnLigne();
    expect(bing).toEqual([]);
    expect(existsSync(path.join(dossier, "bing.json"))).toBe(false);
    expect(process.exitCode).toBe(0);
  });

  it("le quotidien laisse au worker de quoi annoncer ses articles, garde de quota allumée comprise", async () => {
    for (let i = 0; i < 300; i++) dates[page(i)] = recent();
    await quotidien();
    expect(bing.flat()).toHaveLength(60);
    vi.stubEnv("BING_QUOTA_GARDE_ENABLED", "true");
    vi.stubEnv("BING_QUOTA_PLAFOND_JOUR", "100");
    for (let i = 0; i < 20; i++) {
      const r = await submitUrlsToBingDetaille([`${SITE}/fr/blog/a${i}`], "content-indexnow");
      expect(r.submitted).toBe(1);
    }
  });

  it("quota épuisé, ou rien à envoyer : le job reste vert même si IndexNow refuse", async () => {
    await quotidien();
    indexNowStatut = 403;
    await miseEnLigne();
    expect(process.exitCode).toBe(0);
    dates[strategiques[0]!] = recent();
    quota = 0;
    await miseEnLigne();
    expect(process.exitCode).toBe(0);
    expect(readFileSync(path.join(dossier, "bing.json"), "utf8")).toContain('"enAttente":{"https');
  });

  it("tout échoue vraiment : rouge ; Bing seul en échec : vert", async () => {
    await quotidien();
    dates[strategiques[0]!] = recent();
    bingPanne = "503";
    await miseEnLigne();
    expect(process.exitCode).toBe(0);
    indexNowStatut = 403;
    await miseEnLigne();
    expect(process.exitCode).toBe(1);
  });

  it("clé Bing absente et IndexNow refusé : rouge, comme avant", async () => {
    vi.stubEnv("BING_WMT_API_KEY", "");
    indexNowStatut = 403;
    await miseEnLigne();
    expect(process.exitCode).toBe(1);
  });

  it("une erreur réseau qui recopie l'adresse ne montre pas la clé", async () => {
    vi.stubGlobal("fetch", async (u: string) => {
      throw new Error(`connect ECONNREFUSED ${u} (${CLE_BING})`);
    });
    const r = await submitUrlsToBingDetaille([page(1)], "essai");
    expect(r.echecs[0]?.detail).toContain("[clé]");
    expect(r.echecs[0]?.detail).not.toMatch(/cle\+bing|cle%2Bbing/);
  });
});
