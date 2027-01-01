// @vitest-environment node
/** Le proxy renvoie les anciens écrans en 307, GET et HEAD seulement. */
import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next-auth", () => ({ default: () => ({ auth: (h: unknown) => h }) }));
vi.mock("next-intl/middleware", () => ({ default: () => () => undefined }));

import proxy from "@/proxy";
import { segmentConsole } from "@/lib/prefixe-admin";

const ev = { waitUntil: () => undefined } as never;
const P = segmentConsole();
const appeler = async (chemin: string, method = "GET") =>
  (await proxy(new NextRequest(`https://axion-ia.com${chemin}`, { method }), ev)) as
    Response | undefined;
const cible = (res: Response | undefined) => {
  const u = new URL(res?.headers.get("location") ?? "https://exemple.invalid/");
  return `${u.pathname}${u.search}${u.hash}`;
};

describe("proxy : anciens écrans du générateur", () => {
  it.each(["GET", "HEAD"])("%s : 307, jamais en cache", async (method) => {
    const res = await appeler(`/fr/${P}/content-gen/coverage/c1?ajouter=3`, method);
    expect(res?.status).toBe(307);
    expect(cible(res)).toBe(`/fr/${P}/contenus/campagnes/c1?ajouter=3`);
    expect(res?.headers.get("cache-control")).toBe("private, no-store");
  });

  it("l'ancre suit la destination", async () => {
    const res = await appeler(`/fr/${P}/content-gen/jobs?echecs=recents`);
    expect(cible(res)).toBe(`/fr/${P}/contenus/relire#en-panne`);
  });

  it("POST (formulaire, action serveur) : intact", async () => {
    const res = await appeler(`/fr/${P}/content-gen/coverage`, "POST").catch(() => undefined);
    expect(res?.headers.get("location") ?? "").not.toContain("/contenus");
  });

  it("?ancien=1 et « Visibilité » : inchangés", async () => {
    const ancien = await appeler(`/fr/${P}/content-gen/coverage?ancien=1`).catch(() => undefined);
    expect(ancien?.headers.get("location") ?? "").not.toContain("/contenus");
    const visibilite = await appeler(`/fr/${P}/content-gen/keyword-strategy`);
    expect(visibilite?.status).toBe(308);
    expect(cible(visibilite)).toContain("/content-gen/pilotage");
  });
});
