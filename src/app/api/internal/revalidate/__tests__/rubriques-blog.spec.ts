// @vitest-environment node
//
// Rubriques du blog vides après chaque mise en ligne : le job `warm` et la publication revalident
// `/fr/blog`, jamais `/fr/blog/categorie/*`, qui restaient sur le pré-rendu sans base du build.
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
  fetch: vi.fn(),
}));

vi.mock("next/cache", () => ({
  revalidatePath: mocks.revalidatePath,
  revalidateTag: mocks.revalidateTag,
}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: vi.fn(async () => ({ allowed: true })),
}));

import type { NextRequest } from "next/server";
import { POST } from "@/app/api/internal/revalidate/route";
import { MAX_URLS_PAR_PURGE } from "@/server/cache/revalidate-and-purge";
import { RUBRIQUES_BLOG_2027 } from "@/content/contenu-2027/blog";

const SECRET = "secret-de-test";
const HUB = "/fr/blog/categorie";
const RUBRIQUES = RUBRIQUES_BLOG_2027.map((r) => `${HUB}/${r.slug}`);

async function demander(corps: Record<string, unknown>) {
  const res = await POST(
    new Request("https://axion-ia.com/api/internal/revalidate", {
      method: "POST",
      headers: { "X-Revalidate-Secret": SECRET, "Content-Type": "application/json" },
      body: JSON.stringify(corps),
    }) as unknown as NextRequest,
  );
  expect(res.status).toBe(200);
  return (await res.json()) as {
    revalidated: { paths: string[] };
    edge: { purged: number; skipped: number };
  };
}

const revalides = (): string[] => mocks.revalidatePath.mock.calls.map((c) => c[0] as string);
const lotsPurges = (): string[][] =>
  mocks.fetch.mock.calls.map(
    (c) => (JSON.parse((c[1] as RequestInit).body as string) as { files: string[] }).files,
  );

/** Liste réellement envoyée par le job `warm` après une mise en ligne (lecture seule). */
function cheminsDuJobWarm(): string[] {
  const yml = readFileSync(
    path.join(process.cwd(), ".github/workflows/deploy-coolify.yml"),
    "utf8",
  );
  const trouve = /\bPATHS='(\[[^']*\])'/.exec(yml)?.[1];
  if (!trouve) throw new Error("PATHS introuvable dans deploy-coolify.yml");
  return JSON.parse(trouve) as string[];
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("REVALIDATE_SECRET", SECRET);
  vi.stubEnv("CLOUDFLARE_API_TOKEN", "jeton");
  vi.stubEnv("CLOUDFLARE_ZONE_ID", "zone");
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://axion-ia.com");
  mocks.fetch.mockImplementation(async () => new Response("{}", { status: 200 }));
  vi.stubGlobal("fetch", mocks.fetch);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("POST /api/internal/revalidate : rubriques du blog", () => {
  it("revalider /fr/blog revalide aussi le sommaire et les cinq rubriques", async () => {
    expect(RUBRIQUES).toHaveLength(5);
    const r = await demander({ paths: ["/fr/blog/un-article", "/fr/blog"] });
    expect([...revalides()].sort()).toEqual(
      ["/fr/blog/un-article", "/fr/blog", HUB, ...RUBRIQUES].sort(),
    );
    expect(r.revalidated.paths).toEqual(expect.arrayContaining([HUB, ...RUBRIQUES]));
  });

  it("la demande du job warm purge toutes ses URL ET les rubriques, sans en écarter", async () => {
    const chemins = cheminsDuJobWarm();
    const r = await demander({ paths: chemins });
    const purgees = lotsPurges().flat();
    for (const c of [...chemins, HUB, ...RUBRIQUES]) {
      expect(purgees).toContain(`https://axion-ia.com${c}`);
    }
    for (const lot of lotsPurges()) expect(lot.length).toBeLessThanOrEqual(MAX_URLS_PAR_PURGE);
    expect(r.edge.skipped).toBe(0);
    expect(r.edge.purged).toBe(new Set(purgees).size);
  });

  it("ne revalide pas deux fois une rubrique déjà demandée", async () => {
    await demander({ paths: ["/fr/blog", RUBRIQUES[0]] });
    expect(revalides().filter((c) => c === RUBRIQUES[0])).toHaveLength(1);
  });

  it("une demande sans l'accueil du blog n'ajoute rien", async () => {
    await demander({ paths: ["/fr/appel"], purgeEdge: false });
    expect(revalides()).toEqual(["/fr/appel"]);
    expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it("purgeEdge: false vaut aussi pour les rubriques", async () => {
    await demander({ paths: ["/fr/blog"], purgeEdge: false });
    expect(revalides()).toContain(RUBRIQUES[0]);
    expect(mocks.fetch).not.toHaveBeenCalled();
  });
});
