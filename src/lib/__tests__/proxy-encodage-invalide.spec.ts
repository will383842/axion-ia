// @vitest-environment node
/** V1-2 : une adresse mal encodée répond 400, jamais 5xx ; le reste est inchangé. */
import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next-auth", () => ({ default: () => ({ auth: (h: unknown) => h }) }));
vi.mock("next-intl/middleware", () => ({ default: () => () => undefined }));

import proxy from "@/proxy";
import { cheminMalEncode } from "@/lib/http/encodage-url";

const ev = { waitUntil: () => undefined } as never;
const appeler = (chemin: string) => proxy(new NextRequest(`https://axion-ia.com${chemin}`), ev);

describe("proxy : adresses mal encodées", () => {
  it.each(["/fr/blog/%E9t%E9", "/fr/zz%E9", "/fr/blog/%C3%28", "/fr/blog/abc%2"])(
    "%s → 400",
    async (chemin) => {
      const res = (await appeler(chemin)) as Response;
      expect(res.status).toBe(400);
      expect(res.headers.get("x-robots-tag")).toContain("noindex");
    },
  );

  it("/en/about → 301 inchangé vers l'équivalent FR", async () => {
    const res = (await appeler("/en/about")) as Response;
    expect(res.status).toBe(301);
    expect(new URL(res.headers.get("location") ?? "").pathname.startsWith("/fr/")).toBe(true);
  });

  it("une adresse accentuée bien encodée n'est pas touchée", async () => {
    const res = (await appeler("/en/blog/aut%C3%A9r%C3%A9gulation")) as Response;
    expect(res.status).toBe(301);
    expect(cheminMalEncode("/fr/blog/aut%C3%A9r%C3%A9gulation")).toBe(false);
    expect(cheminMalEncode("/fr/blog/plain")).toBe(false);
  });
});
