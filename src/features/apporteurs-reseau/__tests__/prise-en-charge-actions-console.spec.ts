// Actions console de la prise en charge Société (art. 3.5) : réservées aux admins ; « rendez-vous
// pris » (dans les 60 jours) puis « rendez-vous tenu » qui valide ; SIRET cohérent avec le SIREN.
import { beforeEach, describe, expect, it, vi } from "vitest";

import { creerFauxPrisesEnCharge, D, prise } from "./prise-en-charge-faux";

const h = vi.hoisted(() => ({
  session: null as null | { user: { id: string; role: string } },
  faux: null as unknown,
  journaux: [] as Array<Record<string, unknown>>,
}));

vi.mock("server-only", () => ({}));
vi.mock("@/auth", () => ({ auth: async () => h.session }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/admin-path", () => ({ adminPath: (_l: string, p: string) => `/fr/adm/${p}` }));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));
vi.mock("../occupation", () => ({ perimetreOccupe: vi.fn(async () => false) }));
vi.mock("@/lib/prisma", () => ({
  get prisma() {
    return {
      ...(h.faux as object),
      activityLog: {
        create: async (a: { data: Record<string, unknown> }) => {
          h.journaux.push(a.data);
          return {};
        },
      },
    };
  },
}));

import {
  prendreEnChargeAction,
  rendezVousAnnulePriseEnChargeAction,
  rendezVousPrisPriseEnChargeAction,
  rendezVousTenuPriseEnChargeAction,
} from "../actions-prise-en-charge-societe";
import { passerPrisesEnCharge } from "../prise-en-charge-societe";
import { finReservation } from "../regle-attribution";

const ADMIN = { user: { id: "ADMIN", role: "admin" } };
const INIT = { etat: "initial" } as const;
const fd = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
};

beforeEach(() => {
  h.session = ADMIN;
  h.journaux = [];
  vi.useFakeTimers();
});

describe("garde serveur", () => {
  it.each([
    ["sans session", null],
    ["rôle éditeur", { user: { id: "u", role: "editor" } }],
  ])("%s : « rendez-vous pris » et « tenu » refusés", async (_c, session) => {
    const { etat, db } = creerFauxPrisesEnCharge({ prises: [prise({ id: "a" })] });
    h.faux = db;
    h.session = session;
    vi.setSystemTime(D("2026-11-20T10:00:00Z"));
    const r1 = await rendezVousPrisPriseEnChargeAction(INIT, fd({ id: "a" }));
    const r2 = await rendezVousTenuPriseEnChargeAction(INIT, fd({ id: "a" }));
    expect(r1.etat).toBe("erreur");
    expect(r2.etat).toBe("erreur");
    expect(etat.prises[0]!.rendezVousPrisAt).toBeNull();
    expect(etat.prises[0]!.protegeeJusquAt).toBeNull();
  });
});

describe("rendez-vous pris puis tenu, par les actions", () => {
  const enregistreeAt = D("2026-11-01T10:00:00Z");
  const ligne = () =>
    prise({ id: "a", enregistreeAt, reserveeJusquAt: finReservation(enregistreeAt) });

  it("pris dans les 60 jours : rendezVousPrisAt écrit ; tenu ensuite : protection de six mois", async () => {
    const { etat, db } = creerFauxPrisesEnCharge({ prises: [ligne()] });
    h.faux = db;
    vi.setSystemTime(D("2026-11-20T10:00:00Z"));
    const r1 = await rendezVousPrisPriseEnChargeAction(INIT, fd({ id: "a" }));
    expect(r1.etat).toBe("ok");
    expect(etat.prises[0]!.rendezVousPrisAt).toEqual(D("2026-11-20T10:00:00Z"));
    expect(etat.prises[0]!.protegeeJusquAt).toBeNull();

    vi.setSystemTime(D("2026-12-15T10:00:00Z"));
    const r2 = await rendezVousTenuPriseEnChargeAction(INIT, fd({ id: "a" }));
    expect(r2.etat).toBe("ok");
    expect(etat.prises[0]!.rendezVousAt).toEqual(D("2026-12-15T10:00:00Z"));
    expect(etat.prises[0]!.protegeeJusquAt).not.toBeNull();
    expect(h.journaux.map((j) => j.action)).toEqual([
      "prise_en_charge_rendez_vous_pris",
      "prise_en_charge_rendez_vous_tenu",
    ]);
  });

  it("« rendez-vous pris » après les 60 jours : refusé, rien n'est écrit", async () => {
    const { etat, db } = creerFauxPrisesEnCharge({ prises: [ligne()] });
    h.faux = db;
    vi.setSystemTime(D("2027-01-05T10:00:00Z"));
    const r = await rendezVousPrisPriseEnChargeAction(INIT, fd({ id: "a" }));
    expect(r.etat).toBe("erreur");
    expect(etat.prises[0]!.rendezVousPrisAt).toBeNull();
  });

  it("« rendez-vous tenu » sans rendez-vous pris : refusé", async () => {
    const { etat, db } = creerFauxPrisesEnCharge({ prises: [ligne()] });
    h.faux = db;
    vi.setSystemTime(D("2026-11-25T10:00:00Z"));
    const r = await rendezVousTenuPriseEnChargeAction(INIT, fd({ id: "a" }));
    expect(r.etat).toBe("erreur");
    expect(etat.prises[0]!.protegeeJusquAt).toBeNull();
  });
});

describe("SIRET et SIREN", () => {
  it("un SIRET d'un autre SIREN est refusé, rien n'est enregistré", async () => {
    const { etat, db } = creerFauxPrisesEnCharge();
    h.faux = db;
    vi.setSystemTime(D("2026-11-20T10:00:00Z"));
    const r = await prendreEnChargeAction(
      INIT,
      fd({ siren: "123456782", siret: "73282932000074" }),
    );
    expect(r).toEqual({ etat: "erreur", message: "Le SIRET n'appartient pas à ce SIREN." });
    expect(etat.prises).toHaveLength(0);
  });

  it("un SIRET du bon SIREN est accepté", async () => {
    const { etat, db } = creerFauxPrisesEnCharge();
    h.faux = db;
    vi.setSystemTime(D("2026-11-20T10:00:00Z"));
    const r = await prendreEnChargeAction(
      INIT,
      fd({ siren: "123456782", siret: "12345678200017" }),
    );
    expect(r.etat).toBe("ok");
    expect(etat.prises).toHaveLength(1);
  });
});

describe("rendez-vous annulé ou non tenu", () => {
  const enregistreeAt = D("2026-11-01T10:00:00Z");
  const ligne = (o: Record<string, unknown> = {}) =>
    prise({ id: "a", enregistreeAt, reserveeJusquAt: finReservation(enregistreeAt), ...o });

  it("pris, annulé, puis échue au passage quotidien : la Société ne garde pas l'entreprise sans fin", async () => {
    const { etat, db } = creerFauxPrisesEnCharge({ prises: [ligne()] });
    h.faux = db;
    vi.setSystemTime(D("2026-11-20T10:00:00Z"));
    await rendezVousPrisPriseEnChargeAction(INIT, fd({ id: "a" }));
    // Pris : à l'échéance la ligne n'est PAS échue.
    const b1 = { erreurs: 0 } as { erreurs: number } & Record<string, number>;
    await passerPrisesEnCharge(D("2027-01-05T10:00:00Z"), b1, db);
    expect(etat.prises[0]!.echueAt).toBeNull();

    // L'entreprise annule : un admin remet la ligne à zéro (avant la fin des 60 jours).
    vi.setSystemTime(D("2026-12-10T10:00:00Z"));
    const r = await rendezVousAnnulePriseEnChargeAction(INIT, fd({ id: "a" }));
    expect(r.etat).toBe("ok");
    expect(etat.prises[0]!.rendezVousPrisAt).toBeNull();
    expect(h.journaux.map((j) => j.action)).toContain("prise_en_charge_rendez_vous_annule");

    const b2 = { erreurs: 0 } as { erreurs: number } & Record<string, number>;
    await passerPrisesEnCharge(D("2027-01-05T10:00:00Z"), b2, db);
    expect(b2.prisesEnChargeEchues).toBe(1);
    expect(etat.prises[0]!.echueAt).not.toBeNull();
  });

  it("annulé après les 60 jours (ligne pas encore passée en échue) : accepté aussi", async () => {
    const { etat, db } = creerFauxPrisesEnCharge({
      prises: [ligne({ rendezVousPrisAt: D("2026-12-20T10:00:00Z") })],
    });
    h.faux = db;
    vi.setSystemTime(D("2027-01-05T10:00:00Z"));
    expect((await rendezVousAnnulePriseEnChargeAction(INIT, fd({ id: "a" }))).etat).toBe("ok");
    expect(etat.prises[0]!.rendezVousPrisAt).toBeNull();
    // Hors des 60 jours : plus de relance par annulation puis nouvelle prise, même avec une date dans la fenêtre.
    for (const o of [{}, { prisLe: "2026-12-20T10:00" }])
      expect((await rendezVousPrisPriseEnChargeAction(INIT, fd({ id: "a", ...o }))).etat).toBe(
        "erreur",
      );
    expect(etat.prises[0]!.rendezVousPrisAt).toBeNull();
  });

  it("réservé aux admins ; refusé sans rendez-vous pris, ou si la prise en charge est déjà validée", async () => {
    const { etat, db } = creerFauxPrisesEnCharge({
      prises: [
        ligne({ rendezVousPrisAt: D("2026-11-20T10:00:00Z") }),
        ligne({ id: "sans" }),
        ligne({ id: "validee", protegeeJusquAt: D("2027-06-01T10:00:00Z") }),
      ],
    });
    h.faux = db;
    vi.setSystemTime(D("2026-12-10T10:00:00Z"));
    h.session = { user: { id: "u", role: "editor" } };
    expect((await rendezVousAnnulePriseEnChargeAction(INIT, fd({ id: "a" }))).etat).toBe("erreur");
    expect(etat.prises[0]!.rendezVousPrisAt).not.toBeNull();
    h.session = ADMIN;
    expect((await rendezVousAnnulePriseEnChargeAction(INIT, fd({ id: "sans" }))).etat).toBe(
      "erreur",
    );
    expect((await rendezVousAnnulePriseEnChargeAction(INIT, fd({ id: "validee" }))).etat).toBe(
      "erreur",
    );
    expect(h.journaux).toHaveLength(0);
  });
});

describe("dates saisies et lignes modifiées", () => {
  const enregistreeAt = D("2026-11-01T10:00:00Z");
  const ligne = (o: Record<string, unknown> = {}) =>
    prise({ id: "a", enregistreeAt, reserveeJusquAt: finReservation(enregistreeAt), ...o });

  it("« pris » : la date saisie (heure de Paris) est écrite ; avant l'enregistrement, dans le futur ou après les 60 jours : refus", async () => {
    const { etat, db } = creerFauxPrisesEnCharge({ prises: [ligne()] });
    h.faux = db;
    vi.setSystemTime(D("2026-12-20T10:00:00Z"));
    for (const prisLe of ["2026-10-31T09:00", "2026-12-21T09:00", "2026-12-31T09:00"])
      expect((await rendezVousPrisPriseEnChargeAction(INIT, fd({ id: "a", prisLe }))).etat).toBe(
        "erreur",
      );
    expect(etat.prises[0]!.rendezVousPrisAt).toBeNull();
    expect(
      (await rendezVousPrisPriseEnChargeAction(INIT, fd({ id: "a", prisLe: "2026-11-20T14:30" })))
        .etat,
    ).toBe("ok");
    expect(etat.prises[0]!.rendezVousPrisAt).toEqual(D("2026-11-20T13:30:00Z"));
    expect(
      (await rendezVousPrisPriseEnChargeAction(INIT, fd({ id: "a", prisLe: "pas une date" }))).etat,
    ).toBe("erreur");
  });

  it("« tenu » : une date dans le futur ou avant la prise est refusée ; sinon elle est écrite", async () => {
    const { etat, db } = creerFauxPrisesEnCharge({
      prises: [ligne({ rendezVousPrisAt: D("2026-11-20T10:00:00Z") })],
    });
    h.faux = db;
    vi.setSystemTime(D("2026-12-15T10:00:00Z"));
    for (const tenuLe of ["2026-12-16T09:00", "2026-11-19T09:00"])
      expect((await rendezVousTenuPriseEnChargeAction(INIT, fd({ id: "a", tenuLe }))).etat).toBe(
        "erreur",
      );
    expect(etat.prises[0]!.protegeeJusquAt).toBeNull();
    expect(
      (await rendezVousTenuPriseEnChargeAction(INIT, fd({ id: "a", tenuLe: "2026-12-10T10:00" })))
        .etat,
    ).toBe("ok");
    expect(etat.prises[0]!.rendezVousAt).toEqual(D("2026-12-10T09:00:00Z"));
  });

  it("une écriture qui ne touche aucune ligne (modifiée entre-temps) est refusée, sans trace", async () => {
    const { db } = creerFauxPrisesEnCharge({
      prises: [ligne({ rendezVousPrisAt: D("2026-11-20T10:00:00Z") })],
    });
    const base = db as unknown as { priseEnChargeSociete: Record<string, unknown> };
    h.faux = {
      ...base,
      priseEnChargeSociete: {
        ...base.priseEnChargeSociete,
        updateMany: async () => ({ count: 0 }),
      },
    };
    vi.setSystemTime(D("2026-12-15T10:00:00Z"));
    expect((await rendezVousPrisPriseEnChargeAction(INIT, fd({ id: "a" }))).etat).toBe("erreur");
    expect((await rendezVousTenuPriseEnChargeAction(INIT, fd({ id: "a" }))).etat).toBe("erreur");
    expect((await rendezVousAnnulePriseEnChargeAction(INIT, fd({ id: "a" }))).etat).toBe("erreur");
    expect(h.journaux).toHaveLength(0);
  });
});

describe("dateSaisie et course tenu / annulé", () => {
  const enregistreeAt = D("2026-11-01T10:00:00Z");
  const ligne = (o: Record<string, unknown> = {}) =>
    prise({ id: "a", enregistreeAt, reserveeJusquAt: finReservation(enregistreeAt), ...o });

  it("une date impossible (« 2026-13-45T10:00 ») est refusée comme illisible, rien n'est écrit", async () => {
    const { etat, db } = creerFauxPrisesEnCharge({
      prises: [ligne({ rendezVousPrisAt: D("2026-11-20T10:00:00Z") }), ligne({ id: "b" })],
    });
    h.faux = db;
    vi.setSystemTime(D("2026-12-15T10:00:00Z"));
    const r1 = await rendezVousPrisPriseEnChargeAction(
      INIT,
      fd({ id: "b", prisLe: "2026-13-45T10:00" }),
    );
    expect(r1).toEqual({ etat: "erreur", message: "Date de prise du rendez-vous illisible." });
    const r2 = await rendezVousTenuPriseEnChargeAction(
      INIT,
      fd({ id: "a", tenuLe: "2026-13-45T10:00" }),
    );
    expect(r2).toEqual({ etat: "erreur", message: "Date de tenue du rendez-vous illisible." });
    expect(etat.prises.find((l) => l.id === "b")!.rendezVousPrisAt).toBeNull();
    expect(etat.prises.find((l) => l.id === "a")!.protegeeJusquAt).toBeNull();
  });

  it("« tenu » ne valide pas une ligne dont le rendez-vous pris a été annulé entre la lecture et l'écriture", async () => {
    const { etat, db } = creerFauxPrisesEnCharge({
      prises: [ligne({ rendezVousPrisAt: D("2026-11-20T10:00:00Z") })],
    });
    const base = db as unknown as {
      priseEnChargeSociete: { updateMany: (a: unknown) => Promise<unknown> };
    };
    // L'annulation survient juste après la lecture de « tenu » : la ligne est relue avec son rendez-vous pris.
    h.faux = {
      ...base,
      priseEnChargeSociete: {
        ...base.priseEnChargeSociete,
        updateMany: async (a: unknown) => {
          etat.prises[0]!.rendezVousPrisAt = null;
          return base.priseEnChargeSociete.updateMany(a);
        },
      },
    };
    vi.setSystemTime(D("2026-12-15T10:00:00Z"));
    const r = await rendezVousTenuPriseEnChargeAction(
      INIT,
      fd({ id: "a", tenuLe: "2026-12-10T10:00" }),
    );
    expect(r.etat).toBe("erreur");
    expect(etat.prises[0]!.protegeeJusquAt).toBeNull();
    expect(h.journaux).toHaveLength(0);
  });
});
