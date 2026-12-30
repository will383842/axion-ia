// Actions console de la prise en charge Société (art. 3.5) : réservées aux admins ; « rendez-vous
// pris » (dans les 60 jours) puis « rendez-vous tenu » qui valide ; SIRET cohérent avec le SIREN.
import * as Sentry from "@sentry/nextjs";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { creerFauxPrisesEnCharge, D, prise } from "./prise-en-charge-faux";

const h = vi.hoisted(() => ({
  session: null as null | { user: { id: string; role: string } },
  faux: null as unknown,
  journaux: [] as Array<Record<string, unknown>>,
  journalEchoue: false,
}));

vi.mock("server-only", () => ({}));
vi.mock("@/auth", () => ({ auth: async () => h.session }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/admin-path", () => ({ adminPath: (_l: string, p: string) => `/fr/adm/${p}` }));
vi.mock("../signaler", () => ({ signalerErreurReseau: vi.fn() }));
vi.mock("../occupation", () => ({
  perimetreOccupe: vi.fn(async () => false),
  perimetreOccupeParPresentation: vi.fn(async () => false),
}));
vi.mock("@/lib/prisma", () => ({
  get prisma() {
    return {
      ...(h.faux as object),
      activityLog: {
        create: async (a: { data: Record<string, unknown> }) => {
          if (h.journalEchoue) throw new Error("journal indisponible");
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

// Les identifiants de prise en charge doivent être des UUID (garde des actions).
const A = "a1a1a1a1-0000-4000-8000-00000000000a";
const B = "b1b1b1b1-0000-4000-8000-00000000000b";
const SANS = "5a5a5a5a-0000-4000-8000-000000005a5a";
const VALIDEE = "7a7a7a7a-0000-4000-8000-000000007a7a";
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
  h.journalEchoue = false;
  vi.useFakeTimers();
  vi.mocked(Sentry.captureException).mockClear();
});

describe("garde serveur", () => {
  it.each([
    ["sans session", null],
    ["rôle éditeur", { user: { id: "u", role: "editor" } }],
  ])("%s : « rendez-vous pris » et « tenu » refusés", async (_c, session) => {
    const { etat, db } = creerFauxPrisesEnCharge({ prises: [prise({ id: A })] });
    h.faux = db;
    h.session = session;
    vi.setSystemTime(D("2026-11-20T10:00:00Z"));
    const r1 = await rendezVousPrisPriseEnChargeAction(INIT, fd({ id: A }));
    const r2 = await rendezVousTenuPriseEnChargeAction(INIT, fd({ id: A }));
    expect(r1.etat).toBe("erreur");
    expect(r2.etat).toBe("erreur");
    expect(etat.prises[0]!.rendezVousPrisAt).toBeNull();
    expect(etat.prises[0]!.protegeeJusquAt).toBeNull();
  });
});

describe("rendez-vous pris puis tenu, par les actions", () => {
  const enregistreeAt = D("2026-11-01T10:00:00Z");
  const ligne = () =>
    prise({ id: A, enregistreeAt, reserveeJusquAt: finReservation(enregistreeAt) });

  it("pris dans les 60 jours : rendezVousPrisAt écrit ; tenu ensuite : protection de six mois", async () => {
    const { etat, db } = creerFauxPrisesEnCharge({ prises: [ligne()] });
    h.faux = db;
    vi.setSystemTime(D("2026-11-20T10:00:00Z"));
    const r1 = await rendezVousPrisPriseEnChargeAction(INIT, fd({ id: A }));
    expect(r1.etat).toBe("ok");
    expect(etat.prises[0]!.rendezVousPrisAt).toEqual(D("2026-11-20T10:00:00Z"));
    expect(etat.prises[0]!.protegeeJusquAt).toBeNull();

    vi.setSystemTime(D("2026-12-15T10:00:00Z"));
    const r2 = await rendezVousTenuPriseEnChargeAction(INIT, fd({ id: A }));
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
    const r = await rendezVousPrisPriseEnChargeAction(INIT, fd({ id: A }));
    expect(r.etat).toBe("erreur");
    expect(etat.prises[0]!.rendezVousPrisAt).toBeNull();
  });

  it("« rendez-vous tenu » sans rendez-vous pris : refusé", async () => {
    const { etat, db } = creerFauxPrisesEnCharge({ prises: [ligne()] });
    h.faux = db;
    vi.setSystemTime(D("2026-11-25T10:00:00Z"));
    const r = await rendezVousTenuPriseEnChargeAction(INIT, fd({ id: A }));
    expect(r.etat).toBe("erreur");
    expect(etat.prises[0]!.protegeeJusquAt).toBeNull();
  });
});

describe("journal indisponible : l'écriture déjà faite n'est jamais annoncée comme échouée", () => {
  const enregistreeAt = D("2026-11-01T10:00:00Z");
  const ligne = (o: Record<string, unknown> = {}) =>
    prise({ id: A, enregistreeAt, reserveeJusquAt: finReservation(enregistreeAt), ...o });

  it("rendez-vous pris : ok malgré l'échec du journal, Sentry prévenu", async () => {
    const { db } = creerFauxPrisesEnCharge({ prises: [ligne()] });
    h.faux = db;
    h.journalEchoue = true;
    vi.setSystemTime(D("2026-11-20T10:00:00Z"));
    const r = await rendezVousPrisPriseEnChargeAction(INIT, fd({ id: A }));
    expect(r.etat).toBe("ok");
    expect(Sentry.captureException).toHaveBeenCalled();
  });

  it("rendez-vous tenu : ok malgré l'échec du journal, Sentry prévenu", async () => {
    const { etat, db } = creerFauxPrisesEnCharge({
      prises: [ligne({ rendezVousPrisAt: D("2026-11-20T10:00:00Z") })],
    });
    h.faux = db;
    h.journalEchoue = true;
    vi.setSystemTime(D("2026-12-15T10:00:00Z"));
    const r = await rendezVousTenuPriseEnChargeAction(INIT, fd({ id: A }));
    expect(r.etat).toBe("ok");
    expect(etat.prises[0]!.protegeeJusquAt).not.toBeNull();
    expect(Sentry.captureException).toHaveBeenCalled();
  });

  it("rendez-vous annulé : ok malgré l'échec du journal, Sentry prévenu", async () => {
    const { db } = creerFauxPrisesEnCharge({
      prises: [ligne({ rendezVousPrisAt: D("2026-11-20T10:00:00Z") })],
    });
    h.faux = db;
    h.journalEchoue = true;
    vi.setSystemTime(D("2026-11-25T10:00:00Z"));
    const r = await rendezVousAnnulePriseEnChargeAction(INIT, fd({ id: A }));
    expect(r.etat).toBe("ok");
    expect(Sentry.captureException).toHaveBeenCalled();
  });
});

describe("réserve de 30 jours après une vérification (art. 3.5)", () => {
  const verification = {
    apporteurId: "ap-1",
    siret: "12345678200017",
    verifieeAt: D("2026-11-20T09:00:00Z"),
  };
  const prendre = async (le: string, verifications = [verification]) => {
    const { etat, db } = creerFauxPrisesEnCharge({ verifications });
    h.faux = db;
    vi.setSystemTime(D(le));
    const r = await prendreEnChargeAction(INIT, fd({ siren: "123456782" }));
    return { r, prises: etat.prises.length };
  };

  it("pendant : refusée, avec la date de fin et sans dire de qui", async () => {
    const { r, prises } = await prendre("2026-12-20T10:00:00Z");
    expect(r.etat).toBe("erreur");
    expect(r).toHaveProperty("message", expect.stringContaining("20/12/2026 inclus"));
    expect(JSON.stringify(r)).not.toContain("ap-1");
    expect(prises).toBe(0);
  });
  it("après, ou sans vérification : acceptée", async () => {
    expect((await prendre("2026-12-21T10:00:00Z")).prises).toBe(1);
    expect((await prendre("2026-12-20T10:00:00Z", [])).prises).toBe(1);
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
    prise({ id: A, enregistreeAt, reserveeJusquAt: finReservation(enregistreeAt), ...o });

  it("pris, annulé, puis échue au passage quotidien : la Société ne garde pas l'entreprise sans fin", async () => {
    const { etat, db } = creerFauxPrisesEnCharge({ prises: [ligne()] });
    h.faux = db;
    vi.setSystemTime(D("2026-11-20T10:00:00Z"));
    await rendezVousPrisPriseEnChargeAction(INIT, fd({ id: A }));
    // Pris : à l'échéance la ligne n'est PAS échue.
    const b1 = { erreurs: 0 } as { erreurs: number } & Record<string, number>;
    await passerPrisesEnCharge(D("2027-01-05T10:00:00Z"), b1, db);
    expect(etat.prises[0]!.echueAt).toBeNull();

    // L'entreprise annule : un admin remet la ligne à zéro (avant la fin des 60 jours).
    vi.setSystemTime(D("2026-12-10T10:00:00Z"));
    const r = await rendezVousAnnulePriseEnChargeAction(INIT, fd({ id: A }));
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
    expect((await rendezVousAnnulePriseEnChargeAction(INIT, fd({ id: A }))).etat).toBe("ok");
    expect(etat.prises[0]!.rendezVousPrisAt).toBeNull();
    // Hors des 60 jours : plus de relance par annulation puis nouvelle prise, même avec une date dans la fenêtre.
    for (const o of [{}, { prisLe: "2026-12-20T10:00" }])
      expect((await rendezVousPrisPriseEnChargeAction(INIT, fd({ id: A, ...o }))).etat).toBe(
        "erreur",
      );
    expect(etat.prises[0]!.rendezVousPrisAt).toBeNull();
  });

  it("réservé aux admins ; refusé sans rendez-vous pris, ou si la prise en charge est déjà validée", async () => {
    const { etat, db } = creerFauxPrisesEnCharge({
      prises: [
        ligne({ rendezVousPrisAt: D("2026-11-20T10:00:00Z") }),
        ligne({ id: SANS }),
        ligne({ id: VALIDEE, protegeeJusquAt: D("2027-06-01T10:00:00Z") }),
      ],
    });
    h.faux = db;
    vi.setSystemTime(D("2026-12-10T10:00:00Z"));
    h.session = { user: { id: "u", role: "editor" } };
    expect((await rendezVousAnnulePriseEnChargeAction(INIT, fd({ id: A }))).etat).toBe("erreur");
    expect(etat.prises[0]!.rendezVousPrisAt).not.toBeNull();
    h.session = ADMIN;
    expect((await rendezVousAnnulePriseEnChargeAction(INIT, fd({ id: SANS }))).etat).toBe("erreur");
    expect((await rendezVousAnnulePriseEnChargeAction(INIT, fd({ id: VALIDEE }))).etat).toBe(
      "erreur",
    );
    expect(h.journaux).toHaveLength(0);
  });
});

describe("dates saisies et lignes modifiées", () => {
  const enregistreeAt = D("2026-11-01T10:00:00Z");
  const ligne = (o: Record<string, unknown> = {}) =>
    prise({ id: A, enregistreeAt, reserveeJusquAt: finReservation(enregistreeAt), ...o });

  it("« pris » : la date saisie (heure de Paris) est écrite ; avant l'enregistrement, dans le futur ou après les 60 jours : refus", async () => {
    const { etat, db } = creerFauxPrisesEnCharge({ prises: [ligne()] });
    h.faux = db;
    vi.setSystemTime(D("2026-12-20T10:00:00Z"));
    for (const prisLe of ["2026-10-31T09:00", "2026-12-21T09:00", "2026-12-31T09:00"])
      expect((await rendezVousPrisPriseEnChargeAction(INIT, fd({ id: A, prisLe }))).etat).toBe(
        "erreur",
      );
    expect(etat.prises[0]!.rendezVousPrisAt).toBeNull();
    expect(
      (await rendezVousPrisPriseEnChargeAction(INIT, fd({ id: A, prisLe: "2026-11-20T14:30" })))
        .etat,
    ).toBe("ok");
    expect(etat.prises[0]!.rendezVousPrisAt).toEqual(D("2026-11-20T13:30:00Z"));
    expect(
      (await rendezVousPrisPriseEnChargeAction(INIT, fd({ id: A, prisLe: "pas une date" }))).etat,
    ).toBe("erreur");
  });

  it("« tenu » : une date dans le futur ou avant la prise est refusée ; sinon elle est écrite", async () => {
    const { etat, db } = creerFauxPrisesEnCharge({
      prises: [ligne({ rendezVousPrisAt: D("2026-11-20T10:00:00Z") })],
    });
    h.faux = db;
    vi.setSystemTime(D("2026-12-15T10:00:00Z"));
    for (const tenuLe of ["2026-12-16T09:00", "2026-11-19T09:00"])
      expect((await rendezVousTenuPriseEnChargeAction(INIT, fd({ id: A, tenuLe }))).etat).toBe(
        "erreur",
      );
    expect(etat.prises[0]!.protegeeJusquAt).toBeNull();
    expect(
      (await rendezVousTenuPriseEnChargeAction(INIT, fd({ id: A, tenuLe: "2026-12-10T10:00" })))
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
    expect((await rendezVousPrisPriseEnChargeAction(INIT, fd({ id: A }))).etat).toBe("erreur");
    expect((await rendezVousTenuPriseEnChargeAction(INIT, fd({ id: A }))).etat).toBe("erreur");
    expect((await rendezVousAnnulePriseEnChargeAction(INIT, fd({ id: A }))).etat).toBe("erreur");
    expect(h.journaux).toHaveLength(0);
  });
});

describe("dateSaisie et course tenu / annulé", () => {
  const enregistreeAt = D("2026-11-01T10:00:00Z");
  const ligne = (o: Record<string, unknown> = {}) =>
    prise({ id: A, enregistreeAt, reserveeJusquAt: finReservation(enregistreeAt), ...o });

  it("une date impossible (« 2026-13-45T10:00 ») est refusée comme illisible, rien n'est écrit", async () => {
    const { etat, db } = creerFauxPrisesEnCharge({
      prises: [ligne({ rendezVousPrisAt: D("2026-11-20T10:00:00Z") }), ligne({ id: B })],
    });
    h.faux = db;
    vi.setSystemTime(D("2026-12-15T10:00:00Z"));
    const r1 = await rendezVousPrisPriseEnChargeAction(
      INIT,
      fd({ id: B, prisLe: "2026-13-45T10:00" }),
    );
    expect(r1).toEqual({ etat: "erreur", message: "Date de prise du rendez-vous illisible." });
    const r2 = await rendezVousTenuPriseEnChargeAction(
      INIT,
      fd({ id: A, tenuLe: "2026-13-45T10:00" }),
    );
    expect(r2).toEqual({ etat: "erreur", message: "Date de tenue du rendez-vous illisible." });
    expect(etat.prises.find((l) => l.id === B)!.rendezVousPrisAt).toBeNull();
    expect(etat.prises.find((l) => l.id === A)!.protegeeJusquAt).toBeNull();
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
      fd({ id: A, tenuLe: "2026-12-10T10:00" }),
    );
    expect(r.etat).toBe("erreur");
    expect(etat.prises[0]!.protegeeJusquAt).toBeNull();
    expect(h.journaux).toHaveLength(0);
  });
});

describe("prendreEnChargeAction : garde, journal et identifiant", () => {
  it.each([
    ["sans session", null],
    ["rôle éditeur", { user: { id: "u", role: "editor" } }],
  ])("🔴 %s : refusée, rien d'écrit ni journalisé", async (_c, session) => {
    const { etat, db } = creerFauxPrisesEnCharge();
    h.faux = db;
    h.session = session;
    vi.setSystemTime(D("2026-11-20T10:00:00Z"));
    const r = await prendreEnChargeAction(INIT, fd({ siren: "123456782" }));
    expect(r.etat).toBe("erreur");
    expect(etat.prises).toHaveLength(0);
    expect(etat.ordre).toHaveLength(0);
    expect(h.journaux).toHaveLength(0);
  });

  it("🔴 un journal en panne ne transforme pas une prise en charge écrite en « a échoué »", async () => {
    const { etat, db } = creerFauxPrisesEnCharge();
    h.faux = db;
    h.journalEchoue = true;
    vi.setSystemTime(D("2026-11-20T10:00:00Z"));
    const r = await prendreEnChargeAction(INIT, fd({ siren: "123456782" }));
    expect(r).toEqual({
      etat: "ok",
      message: "Entreprise prise en charge par Axion-IA.com pour 60 jours.",
    });
    expect(etat.prises).toHaveLength(1);
  });

  it("le motif libre n'est jamais copié en clair dans le journal (longueur seulement)", async () => {
    const { db } = creerFauxPrisesEnCharge();
    h.faux = db;
    vi.setSystemTime(D("2026-11-20T10:00:00Z"));
    await prendreEnChargeAction(INIT, fd({ siren: "123456782", motif: "Jean Dupont a appelé" }));
    expect(h.journaux).toHaveLength(1);
    const changes = h.journaux[0]!.changes as Record<string, unknown>;
    expect(JSON.stringify(changes)).not.toContain("Dupont");
    expect(changes.motifLongueur).toBe("Jean Dupont a appelé".length);
    expect(changes).not.toHaveProperty("motif");
  });

  it("🔴 un identifiant qui n'est pas un UUID est refusé, rien d'écrit", async () => {
    const { etat, db } = creerFauxPrisesEnCharge({ prises: [prise({ id: A })] });
    h.faux = db;
    vi.setSystemTime(D("2026-11-20T10:00:00Z"));
    for (const id of ["a", "../x", "PEC1"]) {
      const r = await rendezVousPrisPriseEnChargeAction(INIT, fd({ id }));
      expect(r).toEqual({ etat: "erreur", message: "Prise en charge invalide." });
    }
    expect(etat.prises[0]!.rendezVousPrisAt).toBeNull();
  });
});
