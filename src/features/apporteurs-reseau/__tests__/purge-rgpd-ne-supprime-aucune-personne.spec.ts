// PR N : la purge n'efface aucune personne. Garde statique + comportement.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ecritures, fauxPrisma } from "./purge-rgpd-faux-prisma";

const etat = vi.hoisted(() => ({ prisma: null as unknown }));
vi.mock("@/lib/prisma", () => ({
  get prisma() {
    return etat.prisma;
  },
}));
vi.mock("../alerte-interne", () => ({ alerteInterne: vi.fn(async () => true) }));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));

import { purgerDonneesApporteurs } from "../purge-rgpd";

const RACINE = join(__dirname, "..");
const INTERDITS = [
  "apporteurReseau",
  "presentationEntreprise",
  "commissionApporteur",
  "releveMensuelApporteur",
  "pieceAutofactureApporteur",
  "apporteurVirementCompte",
];

describe("la purge ne supprime aucune personne (garde statique)", () => {
  const src = readFileSync(join(RACINE, "purge-rgpd.ts"), "utf8");
  it.each(INTERDITS)("aucun delete / deleteMany sur %s", (modele) => {
    expect(src).not.toMatch(new RegExp(`${modele}\\.(delete|deleteMany)\\b`));
  });
  it("plus aucun deleteMany, ni aucune écriture sur la fiche", () => {
    expect(src).not.toMatch(/\.deleteMany\b|\.delete\(/);
    expect(src).not.toMatch(/apporteurReseau\.(update|updateMany|create|upsert)\b/);
  });
});

describe("comportement : la fiche reste, seul l'IBAN part", () => {
  const maintenant = new Date("2031-01-01T00:00:00Z");
  beforeEach(() => {
    etat.prisma = fauxPrisma({
      "apporteurPurgeRgpd.findMany": [],
      "apporteurReseau.findMany": [
        {
          id: "a1",
          statut: "refuse",
          refuseAt: new Date("2030-01-01T00:00:00Z"),
          resilieAt: null,
          majAt: new Date("2030-01-01T00:00:00Z"),
          signeParSocieteAt: null,
        },
      ],
      "pieceApporteur.findMany": (a: { where: { apporteurId?: string } }) =>
        a.where.apporteurId
          ? [
              { id: "p1", type: "identite" },
              { id: "p2", type: "rib" },
            ]
          : [],
      "apporteurChangementIban.findMany": [{ id: "d1" }],
    });
  });
  it("même en mode « appliquer » : aucune écriture, aucune suppression, aucun journal", async () => {
    const b = await purgerDonneesApporteurs(maintenant, "appliquer");
    expect(b.purgees).toBe(1);
    const p = etat.prisma as ReturnType<typeof fauxPrisma>;
    expect(ecritures(p.appels)).toEqual([]);
    expect(p.appels.some((o: { op: string }) => /delete/i.test(o.op))).toBe(false);
  });
});
