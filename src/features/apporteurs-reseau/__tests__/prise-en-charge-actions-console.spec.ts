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
  rendezVousPrisPriseEnChargeAction,
  rendezVousTenuPriseEnChargeAction,
} from "../actions-prise-en-charge-societe";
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
