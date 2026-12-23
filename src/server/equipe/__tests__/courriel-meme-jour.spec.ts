/** AU14 : « demain 9 h » et « aujourd'hui » se comptent en heure de Paris, changements d'heure compris. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ findFirst: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: { emailLog: { findFirst: h.findFirst } } }));

import {
  debutDuJourParis,
  delaiJusquaDemain9h,
  emailDejaEnfileAujourdhui,
  jourParisCompact,
} from "../courriel-meme-jour";

const arrivee = (iso: string) => {
  const d = new Date(iso);
  return new Date(d.getTime() + delaiJusquaDemain9h(d)).toISOString();
};

beforeEach(() => vi.clearAllMocks());

describe("delaiJusquaDemain9h", () => {
  it.each([
    ["hiver", "2026-12-10T14:00:00.000Z", "2026-12-11T08:00:00.000Z"],
    ["été", "2026-07-10T14:00:00.000Z", "2026-07-11T07:00:00.000Z"],
    ["veille du passage à l'heure d'été", "2026-03-28T12:00:00.000Z", "2026-03-29T07:00:00.000Z"],
    ["veille du passage à l'heure d'hiver", "2026-10-24T12:00:00.000Z", "2026-10-25T08:00:00.000Z"],
    ["fin d'année", "2026-12-31T12:00:00.000Z", "2027-01-01T08:00:00.000Z"],
    // 23 h 30 UTC en hiver : il est déjà 0 h 30 le lendemain à Paris.
    ["après minuit à Paris", "2026-12-10T23:30:00.000Z", "2026-12-12T08:00:00.000Z"],
  ])("%s : arrive à 9 h, heure de Paris", (_nom, depart, attendu) => {
    expect(arrivee(depart)).toBe(attendu);
  });
});

describe("le jour de Paris", () => {
  it("juste après minuit à Paris, c'est déjà le jour suivant", () => {
    const d = new Date("2026-12-31T23:10:00.000Z");
    expect(jourParisCompact(d)).toBe("20270101");
    expect(debutDuJourParis(d).toISOString()).toBe("2026-12-31T23:00:00.000Z");
  });

  it("le dimanche du changement d'heure commence bien à minuit de Paris", () => {
    expect(debutDuJourParis(new Date("2026-03-29T12:00:00.000Z")).toISOString()).toBe(
      "2026-03-28T23:00:00.000Z",
    );
    expect(debutDuJourParis(new Date("2026-10-25T12:00:00.000Z")).toISOString()).toBe(
      "2026-10-24T22:00:00.000Z",
    );
  });
});

describe("emailDejaEnfileAujourdhui", () => {
  const maintenant = new Date("2026-12-10T14:00:00.000Z");

  it("ne lit que CE gabarit, pour CET apporteur, depuis minuit à Paris", async () => {
    h.findFirst.mockResolvedValue({ id: "e1" });
    expect(await emailDejaEnfileAujourdhui("a1", "apporteur-photo-a-refaire", maintenant)).toBe(
      true,
    );
    expect(h.findFirst.mock.calls[0]![0].where).toEqual({
      template: "apporteur-photo-a-refaire",
      entityType: "ApporteurReseau",
      entityId: "a1",
      createdAt: { gte: new Date("2026-12-09T23:00:00.000Z") },
    });
  });

  it("aucune ligne : faux", async () => {
    h.findFirst.mockResolvedValue(null);
    expect(await emailDejaEnfileAujourdhui("a1", "apporteur-page-precisions", maintenant)).toBe(
      false,
    );
  });
});
