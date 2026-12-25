/**
 * Lot 2 — gardes de `emails-reservation` : un rendez-vous pris avant l'échéance (pas encore tenu)
 * peut encore être validé, donc ni « aucun rendez-vous réservé » ni « réservation terminée » ne
 * partent ; et une erreur d'envoi n'envoie à Sentry que son NOM (jamais le message).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  envois: [] as Array<Record<string, unknown>>,
  statut: "reservee",
  prisAt: null as Date | null,
  casse: null as Error | null,
  siren: null as string | null,
  signalements: [] as Array<[string, unknown]>,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    presentationEntreprise: {
      findUnique: async () => {
        if (h.casse) throw h.casse;
        return {
          id: "p1",
          statut: h.statut,
          denomination: "Atelier Lumen",
          apporteur: {
            id: "11111111-1111-4111-8111-111111111111",
            prenom: "Camille",
            nom: "Durand",
            email: "camille@exemple.invalid",
            siren: h.siren,
            versionLien: 3,
          },
        };
      },
    },
    presentationReservation: {
      findUnique: async () => ({
        reserveeJusquAt: new Date("2027-01-24T22:59:59.999Z"),
        rendezVousPrisAt: h.prisAt,
        echueAt: new Date("2027-01-24T23:00:00Z"),
      }),
    },
  },
}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string) => v }));
vi.mock("../jeton", () => ({
  urlDossier: (id: string, v: number) =>
    `https://exemple.invalid/apporteur/dossier/${id}/jeton-v${v}`,
}));
vi.mock("../commissions", () => ({ dejaEnvoye: async () => false }));
vi.mock("../envois", () => ({
  envoyer: async (e: Record<string, unknown>) => {
    h.envois.push(e);
    return "envoye";
  },
}));
vi.mock("../signaler", () => ({
  signalerErreurReseau: (c: string, e: unknown) => h.signalements.push([c, e]),
}));

const J10 = new Date("2027-01-14T23:30:00Z");
const APRES_TERME = new Date("2027-01-25T06:00:00Z");

describe("emails-reservation : rendez-vous pris avant l'échéance", () => {
  beforeEach(() => {
    process.env.APPORTEURS_DECLARATION_EMAILS_ENABLED = "true";
    h.envois.length = 0;
    h.signalements.length = 0;
    h.statut = "reservee";
    h.prisAt = null;
    h.casse = null;
    h.siren = null;
  });
  afterEach(() => {
    delete process.env.APPORTEURS_DECLARATION_EMAILS_ENABLED;
  });

  it("rappel des 10 jours : rendez-vous pris → rien ; sinon un envoi", async () => {
    const m = await import("../emails-reservation");
    h.prisAt = new Date("2026-12-30T10:00:00Z");
    expect(await m.envoyerRappelDixJours("p1", J10)).toBe(false);
    expect(h.envois).toEqual([]);
    h.prisAt = null;
    expect(await m.envoyerRappelDixJours("p1", J10)).toBe(true);
    expect(h.envois).toHaveLength(1);
  });

  it("fin de réservation : rendez-vous pris avant l'échéance → rien ; sans rendez-vous → un envoi", async () => {
    const m = await import("../emails-reservation");
    h.statut = "terminee";
    h.prisAt = new Date("2026-12-30T10:00:00Z");
    expect(await m.envoyerFinReservation("p1", APRES_TERME)).toBe(false);
    expect(h.envois).toEqual([]);
    h.prisAt = null;
    expect(await m.envoyerFinReservation("p1", APRES_TERME)).toBe(true);
    expect(h.envois).toHaveLength(1);
  });

  it("l'accusé de déclaration part même si un rendez-vous est déjà pris", async () => {
    const m = await import("../emails-reservation");
    h.prisAt = new Date("2026-12-30T10:00:00Z");
    expect(await m.envoyerAccuseDeclaration("p1")).toBe(true);
  });

  it("dossier d'essai (SIREN de la Société) : aucun appel à envoyer, ni accusé, ni J-10, ni fin", async () => {
    const m = await import("../emails-reservation");
    h.siren = "108018631";
    expect(await m.envoyerAccuseDeclaration("p1")).toBe(false);
    expect(await m.envoyerRappelDixJours("p1", J10)).toBe(false);
    h.statut = "terminee";
    expect(await m.envoyerFinReservation("p1", APRES_TERME)).toBe(false);
    expect(h.envois).toEqual([]);
  });

  it("la charge porte `lien` = urlDossier(id, versionLien), pour le repli apporteur-lien-espace", async () => {
    const m = await import("../emails-reservation");
    expect(await m.envoyerAccuseDeclaration("p1")).toBe(true);
    const payload = h.envois[0]!.payload as Record<string, unknown>;
    expect(payload.gabaritRepli).toBe("apporteur-lien-espace");
    expect(payload.lien).toBe(
      "https://exemple.invalid/apporteur/dossier/11111111-1111-4111-8111-111111111111/jeton-v3",
    );
  });

  it("erreur : Sentry ne reçoit que le NOM de l'erreur, jamais son message", async () => {
    const m = await import("../emails-reservation");
    const e = new Error("Invalid `prisma.x()` camille@exemple.invalid déchiffrement");
    e.name = "PrismaClientKnownRequestError";
    h.casse = e;
    expect(await m.envoyerAccuseDeclaration("p1")).toBe(false);
    expect(h.signalements).toHaveLength(1);
    const envoye = h.signalements[0]![1] as Error;
    expect(envoye.message).toBe("PrismaClientKnownRequestError");
    expect(JSON.stringify(h.signalements)).not.toContain("camille");
  });
});
