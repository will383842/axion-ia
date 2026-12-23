import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { _internals } from "../vitals-store";

const base = { id: "a", name: "LCP", value: 1 };

describe("vitals-store — vie privée", () => {
  it("n'écrit pas href et coupe ? et # de la route", () => {
    const l = _internals.versLigneNdjson({
      ...base,
      href: "https://exemple.test/fr/page?jeton=abc#frag",
      route: "/fr/page?jeton=abc#frag",
    });
    expect(l).not.toHaveProperty("href");
    expect(l["route"]).toBe("/fr/page");
    expect(JSON.stringify(l)).not.toMatch(/[?#]/);
  });
  it("la route canonique est aussi coupée", () => {
    expect(_internals.canonicalUrl({ ...base, route: "/fr/x?a=1#b" })).toBe("/fr/x");
  });
});
