// Lot 5-E1 : accepter le règlement. Données et montants INVENTÉS.
import { beforeEach, describe, expect, it, vi } from "vitest";

const CH = "5b0c7e0e-6f0e-4d57-9a64-0d9d6b1f4a10";
const A = "a1000000-0000-4000-8000-000000000001";
const B = "b2000000-0000-4000-8000-000000000002";

const DEMANDE = "Vous acceptez ce règlement dans votre espace avant le versement d’une prime.";

const h = vi.hoisted(() => ({
  challenge: {} as Record<string, unknown>,
  lisible: true,
  lignes: [] as Array<Record<string, unknown>>,
  primes: [] as Array<{ apporteurId: string; challengeId: string; statut: string }>,
  lectures: 0,
  erreurEcriture: null as { code: string } | null,
}));

vi.mock("../challenge-donnees", () => ({
  lireReglementChallenge: async () => (h.lisible ? { titre: "Essai" } : null),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    challengeApporteur: {
      findUnique: async () => {
        h.lectures += 1;
        return h.challenge;
      },
      findMany: async () => {
        h.lectures += 1;
        return h.challenge["acceptationRequise"] === true ? [h.challenge] : [];
      },
    },
    challengeAcceptation: {
      findFirst: async ({ where }: { where: Record<string, unknown> }) => {
        h.lectures += 1;
        const max = (where["versionReglement"] as { lte: number }).lte;
        return (
          h.lignes.find(
            (l) =>
              l["challengeId"] === where["challengeId"] &&
              l["apporteurId"] === where["apporteurId"] &&
              (l["versionReglement"] as number) <= max,
          ) ?? null
        );
      },
      findMany: async ({ where }: { where: { apporteurId: string | { in: string[] } } }) =>
        h.lignes.filter((l) =>
          typeof where.apporteurId === "string"
            ? l["apporteurId"] === where.apporteurId
            : where.apporteurId.in.includes(l["apporteurId"] as string),
        ),
      create: async ({ data }: { data: Record<string, unknown> }) => {
        if (h.erreurEcriture) throw h.erreurEcriture;
        h.lignes.push({ ...data, accepteLe: new Date("2027-03-02T10:00:00Z") });
        return { id: "x" };
      },
    },
    challengePrime: {
      findMany: async ({ where }: { where: { apporteurId: string; statut: { in: string[] } } }) =>
        h.primes.filter(
          (p) => p.apporteurId === where.apporteurId && where.statut.in.includes(p.statut),
        ),
    },
  },
}));

import {
  acceptationSuffisante,
  accepterReglement,
  accordsManquants,
  enregistrerAccordRecu,
  etatAcceptation,
  reglementsAAccepter,
} from "../acceptation-reglement";

const clic = (apporteurId: string, empreinte = "a".repeat(64)) =>
  accepterReglement({ challengeId: CH, apporteurId, ipHash: "h", empreinte });
const recu = () => enregistrerAccordRecu({ challengeId: CH, apporteurId: A, adminId: "adm-1" });

beforeEach(() => {
  process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED = "true";
  h.challenge = {
    id: CH,
    acceptationRequise: true,
    version: null,
    reglement: DEMANDE,
    reglementSha256: "a".repeat(64),
    finLe: new Date("2027-03-31T00:00:00Z"),
  };
  h.lisible = true;
  h.lignes = [];
  h.primes = [];
  h.lectures = 0;
  h.erreurEcriture = null;
});

describe("acceptation demandée par le règlement", () => {
  it("accepte une fois, garde version et empreinte, et ne vaut que pour soi", async () => {
    expect(await acceptationSuffisante(h.challenge as never, A)).toBe(false);
    expect(await clic(A)).toEqual({ ok: true });
    expect(await clic(A)).toEqual({ ok: true });
    expect(h.lignes).toHaveLength(1);
    expect(h.lignes[0]).toMatchObject({
      apporteurId: A,
      versionReglement: 1,
      empreinteSha256: "a".repeat(64),
      canal: "espace_clic",
    });
    expect(await acceptationSuffisante(h.challenge as never, A)).toBe(true);
    expect(await acceptationSuffisante(h.challenge as never, B)).toBe(false);
    expect((await etatAcceptation(CH, B)) as object).toEqual({
      demandee: true,
      accepteLe: null,
      empreinte: "a".repeat(64),
    });
  });

  it("le règlement a changé depuis la page lue : rien n'est enregistré", async () => {
    expect(await clic(A, "b".repeat(64))).toEqual({ ok: false, code: "change" });
    expect(await clic(A, "")).toEqual({ ok: false, code: "change" });
    expect(h.lignes).toHaveLength(0);
  });

  it("deux clics simultanés : l'unicité en base suffit", async () => {
    h.erreurEcriture = { code: "P2002" };
    expect(await clic(A)).toEqual({ ok: true });
  });

  it("refuse un règlement illisible ou sans empreinte, sans rien écrire", async () => {
    h.lisible = false;
    expect((await clic(A)).ok).toBe(false);
    h.lisible = true;
    h.challenge["reglementSha256"] = null;
    expect((await clic(A)).ok).toBe(false);
    expect(h.lignes).toHaveLength(0);
  });
});

describe("rien n'est demandé", () => {
  it.each([null, false])("règlement publié sans cette demande (%s) : aucun refus", async (v) => {
    h.challenge["acceptationRequise"] = v;
    expect(await acceptationSuffisante(h.challenge as never, A)).toBe(true);
    expect(await reglementsAAccepter(A, "2027-03-02")).toEqual([]);
    expect((await clic(A)).ok).toBe(false);
  });

  it("interrupteur éteint : aucune lecture, aucun refus", async () => {
    delete process.env.APPORTEUR_CHALLENGES_PALIERS_ENABLED;
    expect(await acceptationSuffisante(h.challenge as never, A)).toBe(true);
    expect(await etatAcceptation(CH, A)).toEqual({ demandee: false });
    expect(await reglementsAAccepter(A, "2027-03-02")).toEqual([]);
    expect(h.lectures).toBe(0);
  });
});

describe("une promesse publiée n'est jamais durcie", () => {
  it.each(["Règlement sans demande.", "Participation libre, sans inscription."])(
    "drapeau posé après coup, texte qui ne demande rien : aucun refus (%s)",
    async (reglement) => {
      h.challenge["reglement"] = reglement;
      expect(await acceptationSuffisante(h.challenge as never, A)).toBe(true);
      expect(await reglementsAAccepter(A, "2027-03-02")).toEqual([]);
    },
  );

  it("accord donné, puis règlement amélioré (version 2) : l'accord reste valable", async () => {
    await clic(A);
    h.challenge["version"] = 2;
    expect(await acceptationSuffisante(h.challenge as never, A)).toBe(true);
    expect(await reglementsAAccepter(A, "2027-03-02")).toEqual([]);
    expect(await acceptationSuffisante(h.challenge as never, B)).toBe(false);
  });
});

describe("liste des règlements à accepter", () => {
  it("challenge fini, client pas encore payé : l'accord est encore demandé", async () => {
    h.challenge["paiementJusquAu"] = new Date("2027-05-15T00:00:00Z");
    expect(await reglementsAAccepter(A, "2027-04-20")).toEqual([{ id: CH, titre: "Essai" }]);
    expect(await reglementsAAccepter(A, "2027-05-16")).toEqual([]);
  });

  it("première prime validée, complément en attente : l'accord est encore demandé", async () => {
    h.primes = [{ apporteurId: A, challengeId: CH, statut: "validee" }];
    expect(await reglementsAAccepter(A, "2027-06-01")).toEqual([{ id: CH, titre: "Essai" }]);
  });

  it("un challenge terminé ne reste demandé qu'à celui dont la prime attend", async () => {
    h.primes = [{ apporteurId: A, challengeId: CH, statut: "a_valider" }];
    expect(await reglementsAAccepter(A, "2027-05-01")).toEqual([{ id: CH, titre: "Essai" }]);
    expect(await reglementsAAccepter(B, "2027-05-01")).toEqual([]);
  });

  it("suspendu : demandé seulement à celui dont une prime attend", async () => {
    h.challenge["suspenduLe"] = new Date("2027-03-10T10:00:00Z");
    h.primes = [{ apporteurId: A, challengeId: CH, statut: "a_valider" }];
    expect(await reglementsAAccepter(A, "2027-03-15")).toEqual([{ id: CH, titre: "Essai" }]);
    expect(await reglementsAAccepter(B, "2027-03-15")).toEqual([]);
  });

  it("en cours : demandé à chacun, jusqu'à son propre accord", async () => {
    await clic(A);
    expect(await reglementsAAccepter(A, "2027-03-02")).toEqual([]);
    expect(await reglementsAAccepter(B, "2027-03-02")).toEqual([{ id: CH, titre: "Essai" }]);
  });
});

describe("accord reçu par e-mail, saisi en console", () => {
  it("une ligne « courriel_archive » avec qui l'a saisie ; la prime n'est plus bloquée", async () => {
    expect(await acceptationSuffisante(h.challenge as never, A)).toBe(false);
    expect(await recu()).toEqual({ ok: true, ajoute: true });
    expect(await recu()).toEqual({ ok: true, ajoute: false });
    expect(h.lignes).toHaveLength(1);
    expect(h.lignes[0]).toMatchObject({
      apporteurId: A,
      versionReglement: 1,
      empreinteSha256: "a".repeat(64),
      canal: "courriel_archive",
      saisiePar: "adm-1",
    });
    expect(h.lignes[0]!["ipHash"]).toBeUndefined();
    expect(await acceptationSuffisante(h.challenge as never, A)).toBe(true);
  });

  it("déjà saisi en même temps : l'unicité en base suffit ; une autre panne remonte", async () => {
    h.erreurEcriture = { code: "P2002" };
    expect(await recu()).toEqual({ ok: true, ajoute: false });
    h.erreurEcriture = { code: "P1001" };
    await expect(recu()).rejects.toMatchObject({ code: "P1001" });
  });

  it.each([
    ["règlement sans demande", { reglement: "Sans inscription." }],
    ["sans empreinte", { reglementSha256: null }],
  ])("%s : rien n'est écrit", async (_n, extra) => {
    Object.assign(h.challenge, extra);
    expect(await recu()).toEqual({ ok: false, code: "indisponible" });
    expect(h.lignes).toHaveLength(0);
  });
});

describe("console : accords manquants", () => {
  it("ceux qui n'ont rien donné, et personne quand rien n'est demandé", async () => {
    await clic(A);
    expect(await accordsManquants(CH, [A, B])).toEqual(new Set([B]));
    h.challenge["reglement"] = "Sans inscription.";
    expect(await accordsManquants(CH, [A, B])).toEqual(new Set());
  });
});
