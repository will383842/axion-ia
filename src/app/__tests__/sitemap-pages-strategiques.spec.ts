// @vitest-environment node
/**
 * La mise en ligne juge « modifiée » une page stratégique d'après `PLANS_STRATEGIQUES`. Une page absente
 * de ces plans n'irait plus jamais à Bing.
 */
import { expect, it, vi } from "vitest";
import { STRATEGIC_PATHS } from "@/lib/seo/indexnow-chemins";
import { PLANS_STRATEGIQUES, parseSitemap } from "@/lib/seo/plan-du-site-lecture";

vi.mock("server-only", () => ({}));

it("chaque page stratégique figure, avec une date, dans les plans lus à la mise en ligne", async () => {
  vi.stubEnv("DATABASE_URL", "postgresql://stub:stub@stub.invalid:5432/stub");
  const { default: sitemap, generateSitemaps } = await import("@/app/sitemap");
  const { GET } = await import("@/app/sitemap-recrutement.xml/route");
  expect(PLANS_STRATEGIQUES).toEqual([
    "/sitemap/pages.xml",
    "/sitemap/implantations.xml",
    "/sitemap-recrutement.xml",
  ]);
  // Premier de l'index : sa date l'emporte aussi au passage quotidien (`premieresDates`).
  expect((await generateSitemaps())[0]?.id).toBe("pages");
  const entrees = [
    ...(await sitemap({ id: Promise.resolve("pages") })),
    ...(await sitemap({ id: Promise.resolve("implantations") })),
  ].filter((e) => e.lastModified);
  const datees = new Set([
    ...entrees.map((e) => new URL(e.url).pathname),
    ...parseSitemap(await (await GET()).text())
      .filter((u) => u.lastmod)
      .map((u) => new URL(u.loc).pathname),
  ]);
  const absentes = STRATEGIC_PATHS.map((p) => `/fr${p === "/" ? "" : p}`).filter(
    (p) => !datees.has(p),
  );
  // `/fr/interventions` redirige pour de bon vers `/fr/formations` : hors plan, donc jamais envoyée à Bing.
  expect(absentes).toEqual(["/fr/interventions"]);
}, 60_000);
