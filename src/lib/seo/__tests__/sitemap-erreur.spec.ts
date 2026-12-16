/**
 * estPanneBase : P2037 (trop de connexions) est une panne de base, donc 503 + Retry-After.
 */
import { describe, it, expect } from "vitest";
import { estPanneBase, reponseSitemap503 } from "../sitemap-erreur";

describe("estPanneBase", () => {
  it.each(["P1001", "P2024", "P2037"])("code Prisma %s = panne de base", (code) => {
    expect(estPanneBase(Object.assign(new Error("panne"), { code }))).toBe(true);
  });

  it("une erreur de requête ordinaire (P2002) n'est pas une panne", () => {
    expect(estPanneBase(Object.assign(new Error("doublon"), { code: "P2002" }))).toBe(false);
  });
});

describe("reponseSitemap503", () => {
  it("répond 503 avec Retry-After et no-store", () => {
    const res = reponseSitemap503();
    expect(res.status).toBe(503);
    expect(res.headers.get("Retry-After")).toBe("300");
    expect(res.headers.get("Cache-Control")).toBe("no-store");
  });
});
