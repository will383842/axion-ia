// Lot L2 — dates : mois de l'expérience, première publication jamais réécrite.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  donneesPublication,
  libelleMoisExperience,
  libelleDatePublication,
  datePublicationAffichee,
} from "@/lib/reviews/dates";

describe("dates des avis", () => {
  it("mois de l'expérience en français simple", () => {
    expect(libelleMoisExperience(new Date("2026-03-01T00:00:00Z"))).toBe("mars 2026");
  });
  it("date de publication", () => {
    expect(libelleDatePublication(new Date("2026-10-02T10:00:00Z"))).toBe("2 octobre 2026");
  });
  it("première publication : posée une fois, jamais réécrite", () => {
    const now = new Date("2026-12-05T08:00:00Z");
    const premiere = new Date("2026-10-02T10:00:00Z");
    expect(donneesPublication({ premierePublicationAt: null }, now)).toEqual({
      publishedAt: now,
      premierePublicationAt: now,
    });
    expect(donneesPublication({ premierePublicationAt: premiere }, now)).toEqual({
      publishedAt: now,
      premierePublicationAt: premiere,
    });
  });
  it("date affichée : première publication, sinon publication, sinon création", () => {
    const a = new Date("2026-01-01"),
      b = new Date("2026-02-01"),
      c = new Date("2026-03-01");
    expect(
      datePublicationAffichee({ premierePublicationAt: a, publishedAt: b, createdAt: c }),
    ).toBe(a);
    expect(
      datePublicationAffichee({ premierePublicationAt: null, publishedAt: b, createdAt: c }),
    ).toBe(b);
    expect(
      datePublicationAffichee({ premierePublicationAt: null, publishedAt: null, createdAt: c }),
    ).toBe(c);
  });
  it("l'action de publication utilise l'aide (pas de date réécrite)", () => {
    const src = readFileSync("src/features/admin-reviews/actions.ts", "utf8");
    expect(src).toContain("donneesPublication(");
    expect(src).not.toMatch(/publishedAt: new Date\(\)/);
  });
});
