// Lot L6 : réunir les fils des demandes d'une personne (fonction pure).
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { EntreeFil, Fil } from "../fil-conversation";
import { lectureEnvoyesPartagee, reunirFils } from "../fil-personne";

const h = vi.hoisted(() => ({ findMany: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { emailZohoEnvoye: { findMany: h.findMany } } }));

const e = (
  cle: string,
  source: EntreeFil["source"],
  sens: EntreeFil["sens"],
  date: string,
): EntreeFil => ({
  cle,
  source,
  sens,
  date: new Date(date),
  titre: cle,
  texte: null,
  citation: null,
  automatique: false,
  autreExpediteur: false,
  pieceJointe: false,
  lienZoho: null,
});

describe("reunirFils", () => {
  it("met envoyés et reçus de toutes les demandes dans l'ordre du temps", () => {
    const f1: Fil = {
      enPanne: [],
      entrees: [
        e("d1", "demande", "recu", "2026-12-01T09:00:00Z"),
        e("r1", "recues", "recu", "2026-12-04T09:00:00Z"),
      ],
    };
    const f2: Fil = {
      enPanne: [],
      entrees: [
        e("d2", "demande", "recu", "2026-12-02T09:00:00Z"),
        e("c2", "console", "envoye", "2026-12-03T09:00:00Z"),
      ],
    };
    expect(reunirFils([f1, f2]).entrees.map((x) => x.cle)).toEqual(["d1", "d2", "c2", "r1"]);
  });

  it("ne double pas une clé et annonce les sources en panne", () => {
    const a = e("d1", "demande", "recu", "2026-12-01T09:00:00Z");
    const r = reunirFils([
      { enPanne: ["zoho"], entrees: [a] },
      { enPanne: ["recues", "zoho"], entrees: [a] },
    ]);
    expect(r.entrees).toHaveLength(1);
    expect(r.enPanne).toEqual(["zoho", "recues"]);
  });

  it("aucun fil : rien, sans panne", () => {
    expect(reunirFils([])).toEqual({ entrees: [], enPanne: [] });
  });
});

describe("lectureEnvoyesPartagee (L6 bis)", () => {
  const ligne = (n: number) => ({
    id: `z${n}`,
    zohoMessageId: `zm${n}`,
    envoyeLe: new Date(Date.UTC(2026, 11, n, 9)),
    objet: "o",
    extraitChiffre: null,
  });
  beforeEach(() => h.findMany.mockReset());

  it("une seule lecture de la boîte pour toutes les demandes de la même empreinte", async () => {
    h.findMany.mockResolvedValue([ligne(1), ligne(3), ligne(5)]);
    const lire = lectureEnvoyesPartagee();
    const [a, b, c] = await Promise.all([
      lire("H", new Date(Date.UTC(2026, 11, 1, 0))),
      lire("H", new Date(Date.UTC(2026, 11, 2, 0))),
      lire("H", new Date(Date.UTC(2026, 11, 4, 0))),
    ]);
    expect(h.findMany).toHaveBeenCalledTimes(1);
    expect(a.map((l) => l.id)).toEqual(["z1", "z3", "z5"]);
    expect(b.map((l) => l.id)).toEqual(["z3", "z5"]);
    expect(c.map((l) => l.id)).toEqual(["z5"]);
  });

  it("une lecture par empreinte différente", async () => {
    h.findMany.mockResolvedValue([]);
    const lire = lectureEnvoyesPartagee();
    await lire("H1", new Date(0));
    await lire("H2", new Date(0));
    await lire("H1", new Date(0));
    expect(h.findMany).toHaveBeenCalledTimes(2);
  });

  it("lecture partagée au plafond et trop courte pour une demande : cette demande relit seule", async () => {
    const pleine = Array.from({ length: 1000 }, (_, i) => ligne((i % 28) + 1));
    h.findMany.mockResolvedValueOnce(pleine).mockResolvedValueOnce([ligne(30)]);
    const lire = lectureEnvoyesPartagee();
    const r = await lire("H", new Date(Date.UTC(2026, 11, 29, 0)));
    expect(h.findMany).toHaveBeenCalledTimes(2);
    expect(r.map((l) => l.id)).toEqual(["z30"]);
  });
});
