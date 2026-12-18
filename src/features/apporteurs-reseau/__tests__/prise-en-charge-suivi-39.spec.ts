// Suivi #39 de la prise en charge Société : verrou de « Bien reçu », minute de saisie, filtre en base.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  ordre: [] as string[],
  prises: [] as Array<Record<string, unknown>>,
  wheres: [] as Array<Record<string, unknown>>,
}));

vi.mock("../offre-acceptee", async (orig) => ({
  ...(await orig<typeof import("../offre-acceptee")>()),
  presentationNeeDUneAcceptation: async () => false,
}));
vi.mock("../opposition-adresse", () => ({ adresseEnOpposition: async () => false }));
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
      findUnique: vi.fn(async () => {
        h.ordre.push("lecture-presentation");
        return {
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
        };
      }),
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
    $transaction: async (f: (t: unknown) => unknown) => {
      h.ordre.push("tx-debut");
      return f(tx);
    },
  };
  return { prisma };
});

import { appliquerReponse, MESSAGE_PRISE_EN_CHARGE_SOCIETE } from "../presentations";
import { lirePrisesEnChargeVivantes, priseEnChargeSocieteOccupe } from "../occupation";
import {
  noterRendezVousPrisPriseEnCharge,
  noterRendezVousTenuPriseEnCharge,
} from "../prise-en-charge-societe";
import { creerFauxPrisesEnCharge, D, prise } from "./prise-en-charge-faux";

beforeEach(() => {
  h.ordre = [];
  h.prises = [];
  h.wheres = [];
});

describe("« Bien reçu » : verrou par SIREN et client de transaction", () => {
  it("la lecture des prises en charge se fait sous le verrou, dans la transaction", async () => {
    vi.useFakeTimers({ now: new Date("2026-11-20T10:00:00Z"), toFake: ["Date"] });
    try {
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
      expect(r).toEqual({ ok: false, message: MESSAGE_PRISE_EN_CHARGE_SOCIETE });
    } finally {
      vi.useRealTimers();
    }
    expect(h.ordre).not.toContain("lecture-prises-global");
    // Le verrou est le PREMIER geste sur le client de la transaction : avant toute lecture.
    const idebut = h.ordre.indexOf("tx-debut");
    expect(idebut).toBeGreaterThanOrEqual(0);
    expect(h.ordre[idebut + 1]).toMatch(/^verrou:/);
    expect(h.ordre.indexOf("lecture-prises-tx")).toBeGreaterThan(idebut + 1);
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
    // Stocké à la saisie (jamais avant elle) : `rendezVousRecevable` ne le refusera pas ensuite.
    expect(etat.prises[0]!.rendezVousPrisAt).toEqual(enregistreeAt);
  });

  it("pris dans la minute de saisie puis tenu : la prise en charge est protégée", async () => {
    const enregistreeAt = D("2026-11-20T10:00:40Z");
    const { etat, db } = creerFauxPrisesEnCharge({
      prises: [prise({ id: "A", enregistreeAt, reserveeJusquAt: D("2027-01-19T22:59:59Z") })],
    });
    const pris = await noterRendezVousPrisPriseEnCharge(
      "A",
      D("2026-11-20T10:00:00Z"),
      D("2026-11-20T10:05:00Z"),
      db as never,
    );
    expect(pris).toEqual({ ok: true });
    const tenu = await noterRendezVousTenuPriseEnCharge(
      "A",
      D("2026-11-25T10:00:00Z"),
      D("2026-11-26T10:00:00Z"),
      db as never,
    );
    expect(tenu).toEqual({ ok: true });
    expect(etat.prises[0]!.protegeeJusquAt).toBeInstanceOf(Date);
  });

  it("tenu dans la minute de la saisie, avant le prisAt stocké : tenuAt est ramené au prisAt", async () => {
    const enregistreeAt = D("2026-11-20T10:00:40Z");
    const { etat, db } = creerFauxPrisesEnCharge({
      prises: [prise({ id: "A", enregistreeAt, reserveeJusquAt: D("2027-01-19T22:59:59Z") })],
    });
    await noterRendezVousPrisPriseEnCharge(
      "A",
      D("2026-11-20T10:00:00Z"),
      D("2026-11-20T10:05:00Z"),
      db as never,
    );
    const tenu = await noterRendezVousTenuPriseEnCharge(
      "A",
      D("2026-11-20T10:00:10Z"),
      D("2026-11-20T10:05:00Z"),
      db as never,
    );
    expect(tenu).toEqual({ ok: true });
    expect(etat.prises[0]!.rendezVousAt).toEqual(enregistreeAt);
  });

  it("le rendez-vous pris dans la minute garde l'entreprise occupée après la réservation", async () => {
    const enregistreeAt = D("2026-11-20T10:00:40Z");
    const reserveeJusquAt = D("2027-01-19T22:59:59Z");
    const { db } = creerFauxPrisesEnCharge({
      prises: [prise({ id: "A", siren: "123456782", enregistreeAt, reserveeJusquAt })],
    });
    await noterRendezVousPrisPriseEnCharge(
      "A",
      D("2026-11-20T10:00:00Z"),
      D("2026-11-20T10:05:00Z"),
      db as never,
    );
    const apres = D("2027-02-15T10:00:00Z");
    expect(
      await priseEnChargeSocieteOccupe(
        { siren: "123456782", siret: null, entreprise: true },
        apres,
        db as never,
      ),
    ).toBe(true);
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
    await lirePrisesEnChargeVivantes("123456782", maintenant, db);
    const a = vu[0]!;
    const w = a.where as Record<string, unknown>;
    expect(w.siren).toBe("123456782");
    // « À la date » : une ligne terminée APRÈS `maintenant` était vivante à cette date.
    expect(w.AND).toEqual([
      { OR: [{ termineeAt: null }, { termineeAt: { gt: maintenant } }] },
      {
        OR: [{ echueAt: null }, { echueAt: { gt: new Date("2026-10-31T10:00:00Z") } }],
      },
    ]);
    expect(a.orderBy).toEqual([{ enregistreeAt: "asc" }, { id: "asc" }]);
  });
});
