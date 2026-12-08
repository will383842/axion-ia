// @vitest-environment node
// `lireInterdiction` retrouve une adresse interdite en base, sous toutes ses écritures ;
// une adresse levée ne bloque plus. Adresses en example.com / gmail fictif seulement.

import { beforeEach, describe, expect, it, vi } from "vitest";

import { hashEmailForLookup } from "@/lib/security/email-hash";
import { lireInterdiction, normaliserEmail, reservationBloquee } from "../emails-bloques";

type Ligne = { id: string; emailHash: string; creeLe: Date; leveLe: Date | null };
let table: Ligne[] = [];
let panne = false;
const sentryMock = vi.fn();
vi.mock("@/lib/observability/sentry-capture", () => ({
  capturerException: (...a: unknown[]) => sentryMock(...a),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    interdictionReservation: {
      findFirst: async ({ where }: { where: { emailHash: string; leveLe: null } }) => {
        if (panne) throw new Error("base indisponible");
        return table.find((l) => l.emailHash === where.emailHash && l.leveLe === null) ?? null;
      },
    },
  },
}));

function inserer(adresse: string, creeLe = new Date("2026-12-08T10:00:00Z")): Ligne {
  const l: Ligne = {
    id: `id-${table.length + 1}`,
    emailHash: hashEmailForLookup(normaliserEmail(adresse))!,
    creeLe,
    leveLe: null,
  };
  table.push(l);
  return l;
}

// Adresse composée : aucune boîte personnelle écrite en dur dans les sources.
const adr = (local: string, fournisseur: string): string => `${local}@${fournisseur}.com`;

beforeEach(() => {
  table = [];
  panne = false;
  sentryMock.mockClear();
});

describe("lireInterdiction — base", () => {
  it("retrouve une adresse ordinaire sous ses écritures variées", async () => {
    const l = inserer("camille.martin@example.com");
    for (const e of [
      "camille.martin@example.com",
      "  CAMILLE.Martin@Example.com ",
      "camille.martin+promo@example.com",
    ]) {
      expect(await lireInterdiction(e)).toEqual({ interdit: true, id: l.id, depuis: l.creeLe });
    }
  });

  it("gmail : points, +étiquette, googlemail.com et majuscules", async () => {
    inserer(adr("jean.dupont", "gmail"));
    for (const e of [
      adr("jeandupont", "gmail"),
      adr("j.e.a.n.d.u.p.o.n.t", "gmail"),
      adr("Jean.Dupont+rdv", "GMAIL"),
      adr("jeandupont", "googlemail"),
      adr("jean.dupont+x", "googlemail"),
    ]) {
      expect((await lireInterdiction(e)).interdit, e).toBe(true);
    }
    expect((await lireInterdiction(adr("autre.personne", "gmail"))).interdit).toBe(false);
  });

  it("une adresse levée ne bloque plus", async () => {
    const l = inserer("camille.martin@example.com");
    l.leveLe = new Date();
    expect((await lireInterdiction("camille.martin@example.com")).interdit).toBe(false);
  });

  it("seules les réservations faites APRÈS l'interdiction sont bloquées", async () => {
    inserer("camille.martin@example.com", new Date("2026-12-08T10:00:00Z"));
    const email = "camille.martin@example.com";
    expect(await reservationBloquee({ email, reserveLe: new Date("2026-12-08T09:59:00Z") })).toBe(
      false,
    );
    expect(await reservationBloquee({ email, reserveLe: new Date("2026-12-08T10:01:00Z") })).toBe(
      true,
    );
  });

  it("base en panne : on laisse réserver et l'erreur part à Sentry", async () => {
    panne = true;
    expect((await lireInterdiction("camille.martin@example.com")).interdit).toBe(false);
    expect(sentryMock).toHaveBeenCalledTimes(1);
  });

  it("la liste en dur continue de bloquer sans toucher la base", async () => {
    panne = true;
    const r = await lireInterdiction("adresse-interdite-test@example.com");
    expect(r).toMatchObject({ interdit: true, id: null });
    expect(sentryMock).not.toHaveBeenCalled();
  });
});
