// Suivi #39 de la prise en charge Société : verrou de « Bien reçu », minute de saisie, filtre en base.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  ordre: [] as string[],
  prises: [] as Array<Record<string, unknown>>,
  wheres: [] as Array<Record<string, unknown>>,
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: (v: unknown) => v,
  encryptPii: (v: unknown) => v,
}));
vi.mock("@/lib/security/email-hash", () => ({ hashEmailForLookup: (v: string) => v }));
vi.mock("../annuaire", () => ({
  lireEntrepriseParSiren: vi.fn(),
  lireEtablissementParSiret: vi.fn(),
}));
vi.mock("../apercu-envoi", () => ({ apercu: vi.fn(async () => ({ sujet: "s", html: "" })) }));
vi.mock("../envois", () => ({
  avecTexteLibre: (p: unknown) => p,
  envoyer: vi.fn(async () => "envoye"),
}));
vi.mock("../etablissement-presentation", async (orig) => {
  const vrai = await orig<typeof import("../etablissement-presentation")>();
  return {
    ...vrai,
    lireEtablissements: async (ids: readonly string[]) =>
      new Map(ids.map((id) => [id, vrai.AVANT_2_6] as const)),
    lireSiretsDevis: async () => new Map(),
    lireDecisionsAAttribuer: async () => new Map(),
    lireAAttribuerEnAttente: async () => [],
    ouvrirAAttribuer: vi.fn(async () => true),
    enregistrerEtablissement: vi.fn(async () => undefined),
  };
});
vi.mock("@/lib/prisma", () => {
  const tx = {
    $executeRaw: vi.fn(async (...a: unknown[]) => {
      h.ordre.push(`verrou:${String((a[0] as string[]).join("?"))}`);
      return 0;
    }),
    presentationReservation: { findMany: vi.fn(async () => []) },
    declarationEnAttente: { findMany: vi.fn(async () => []) },
    presentationEntreprise: {
      findUnique: vi.fn(async () => ({
        id: "P2",
        siren: "123456782",
        apporteurId: "APP2",
        statut: "reservee",
        contactEnvoyeAt: null,
        denomination: "Acme",
        recueAt: new Date("2026-10-01T00:00:00Z"),
        personneNom: "Durand",
        personneEmail: "d@acme.fr",
        apporteur: { id: "APP2", prenom: "A", nom: "B", email: "a@x.fr" },
      })),
      findMany: vi.fn(async () => []),
      updateMany: vi.fn(async () => ({ count: 1 })),
      update: vi.fn(async () => ({})),
    },
    priseEnChargeSociete: {
      findMany: vi.fn(async (a: { where: Record<string, unknown> }) => {
        h.ordre.push("lecture-prises-tx");
        h.wheres.push(a.where);
        return h.prises;
      }),
    },
  };
  const prisma = {
    ...tx,
    // Le client GLOBAL ne doit pas être lu pour les prises en charge dans la transaction.
    priseEnChargeSociete: {
      findMany: vi.fn(async () => {
        h.ordre.push("lecture-prises-global");
        return [];
      }),
    },
    $transaction: async (f: (t: unknown) => unknown) => f(tx),
  };
  return { prisma };
});

import { appliquerReponse, MESSAGE_PRISE_EN_CHARGE_SOCIETE } from "../presentations";
import { lirePrisesEnChargeVivantes } from "../occupation";
import { noterRendezVousPrisPriseEnCharge } from "../prise-en-charge-societe";
import { creerFauxPrisesEnCharge, D, prise } from "./prise-en-charge-faux";

beforeEach(() => {
  h.ordre = [];
  h.prises = [];
  h.wheres = [];
});

describe("« Bien reçu » : verrou par SIREN et client de transaction", () => {
  it("la lecture des prises en charge se fait sous le verrou, dans la transaction", async () => {
    vi.useFakeTimers({ now: new Date("2026-11-20T10:00:00Z"), toFake: ["Date"] });
    h.prises = [
      {
        siret: null,
        enregistreeAt: new Date("2026-11-10T10:00:00Z"),
        reserveeJusquAt: new Date("2027-01-09T22:59:59Z"),
        protegeeJusquAt: null,
        echueAt: null,
        rendezVousPrisAt: null,
      },
    ];
    const r = await appliquerReponse("P2", "bien_recu", { civilite: "", nomFamille: "" });
    vi.useRealTimers();
    expect(r).toEqual({ ok: false, message: MESSAGE_PRISE_EN_CHARGE_SOCIETE });
    expect(h.ordre).not.toContain("lecture-prises-global");
    const iv = h.ordre.findIndex((x) => x.startsWith("verrou:"));
    const il = h.ordre.indexOf("lecture-prises-tx");
    expect(iv).toBeGreaterThanOrEqual(0);
    expect(il).toBeGreaterThan(iv);
  });
});

describe("pris_avant_saisie : comparé à la minute de saisie", () => {
  it("un rendez-vous pris dans la minute de saisie (secondes avant) est accepté", async () => {
    const enregistreeAt = D("2026-11-20T10:00:40Z");
    const { etat, db } = creerFauxPrisesEnCharge({
      prises: [prise({ id: "A", enregistreeAt, reserveeJusquAt: D("2027-01-19T22:59:59Z") })],
    });
    const r = await noterRendezVousPrisPriseEnCharge(
      "A",
      D("2026-11-20T10:00:00Z"),
      D("2026-11-20T10:05:00Z"),
      db as never,
    );
    expect(r).toEqual({ ok: true });
    expect(etat.prises[0]!.rendezVousPrisAt).toEqual(D("2026-11-20T10:00:00Z"));
  });

  it("une minute avant la saisie : toujours refusé", async () => {
    const { db } = creerFauxPrisesEnCharge({
      prises: [
        prise({
          id: "A",
          enregistreeAt: D("2026-11-20T10:00:40Z"),
          reserveeJusquAt: D("2027-01-19T22:59:59Z"),
        }),
      ],
    });
    const r = await noterRendezVousPrisPriseEnCharge(
      "A",
      D("2026-11-20T09:59:59Z"),
      D("2026-11-20T10:05:00Z"),
      db as never,
    );
    expect(r).toEqual({ ok: false, motif: "pris_avant_saisie" });
  });
});

describe("lirePrisesEnChargeVivantes : filtre en base", () => {
  it("filtre termineeAt/echueAt en base (32 jours) et trie de façon stable", async () => {
    const maintenant = new Date("2026-12-02T10:00:00Z");
    const vu: Array<Record<string, unknown>> = [];
    const db = {
      priseEnChargeSociete: {
        findMany: async (a: Record<string, unknown>) => {
          vu.push(a);
          return [];
        },
      },
    };
    await lirePrisesEnChargeVivantes("123456782", maintenance(maintenant), db);
    const a = vu[0]!;
    const w = a.where as Record<string, unknown>;
    expect(w.siren).toBe("123456782");
    expect(w.termineeAt).toBeNull();
    expect(w.OR).toEqual([
      { echueAt: null },
      { echueAt: { gt: new Date("2026-10-31T10:00:00Z") } },
    ]);
    expect(a.orderBy).toEqual([{ enregistreeAt: "asc" }, { id: "asc" }]);
  });
});

function maintenance(d: Date): Date {
  return d;
}
