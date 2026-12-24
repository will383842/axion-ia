// @vitest-environment node
/**
 * L'envoi quotidien ne donne à Bing que des pages datées du plan du site. Une page stratégique sans date,
 * ou hors plan, n'irait donc plus jamais à Bing.
 */
import { expect, it, vi } from "vitest";
import { STRATEGIC_PATHS } from "@/lib/seo/indexnow-chemins";
import { parseSitemap } from "@/lib/seo/plan-du-site-lecture";

vi.mock("server-only", () => ({}));

it("chaque page stratégique figure, avec une date, au plan du site", async () => {
  vi.stubEnv("DATABASE_URL", "postgresql://stub:stub@stub.invalid:5432/stub");
  const { default: sitemap } = await import("@/app/sitemap");
  const { GET } = await import("@/app/sitemap-recrutement.xml/route");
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
