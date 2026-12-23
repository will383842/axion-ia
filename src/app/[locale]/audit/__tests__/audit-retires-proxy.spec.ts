// @vitest-environment node
/** Page d'audit retirée : le proxy lui-même répond 301 vers /fr/audit, en un seul saut. */
import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next-auth", () => ({ default: () => ({ auth: (h: unknown) => h }) }));
vi.mock("next-intl/middleware", () => ({ default: () => () => undefined }));

import proxy from "@/proxy";

const ev = { waitUntil: () => undefined } as never;
const appeler = (chemin: string) => proxy(new NextRequest(`https://axion-ia.com${chemin}`), ev);

describe("proxy : page d'audit retirée", () => {
  it.each(["/fr/audit/strategique-eti", "/en/audit/strategic-eti", "/audit/strategique-eti"])(
    "%s → 301 vers /fr/audit",
    async (chemin) => {
      const res = (await appeler(chemin)) as Response;
      expect(res.status).toBe(301);
      expect(new URL(res.headers.get("location") ?? "").pathname).toBe("/fr/audit");
    },
  );

  it("/fr/audit n'est pas redirigée", async () => {
    const res = (await appeler("/fr/audit")) as Response | undefined;
    expect(res?.headers.get("location") ?? null).toBeNull();
  });
});
