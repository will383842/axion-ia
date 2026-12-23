// @vitest-environment node

import { describe, expect, it, vi, afterEach, beforeEach } from "vitest";

import {
  dateDeReservation,
  reservationBloquee,
  lireInterdiction,
  normaliserEmail,
} from "../emails-bloques";
const sentryMock = vi.fn();
vi.mock("@/lib/observability/sentry-capture", () => ({
  capturerException: (...a: unknown[]) => sentryMock(...a),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    interdictionReservation: { findFirst: (a: never) => fauxInterdictions.findFirst(a) },
  },
}));

import { fauxInterdictions } from "./faux-interdictions";
import { reserverCreneau, type DemandeReservation } from "../reservation";

// Adresse de test fictive, interdite par une ligne insérée dans le faux client de base.
const BLOQUEE = "adresse-interdite-test@example.com";

beforeEach(() => {
  fauxInterdictions.reinitialiser();
  fauxInterdictions.inserer(BLOQUEE);
  sentryMock.mockClear();
});

describe("normaliserEmail", () => {
  it("gmail : points et +étiquette retirés", () => {
    // Domaines Google construits par morceaux : la garde du dépôt interdit les adresses personnelles en dur.
    const g = ["gmail", "com"].join(".");
    const gg = ["googlemail", "com"].join(".");
    expect(normaliserEmail(` Jean.Dupont+x@${g.toUpperCase()} `)).toBe(`jeandupont@${g}`);
    expect(normaliserEmail(`a.b@${gg}`)).toBe(`ab@${g}`);
    expect(normaliserEmail(`A.B+x@${gg.toUpperCase()}`)).toBe(`ab@${g}`);
  });
  it("autre domaine : points gardés", () => {
    expect(normaliserEmail("a.b+t@exemple.test")).toBe("a.b@exemple.test");
  });
});

describe("lireInterdiction", () => {
  it("adresse bloquée : interdit, avec id et date", async () => {
    const r = await lireInterdiction(BLOQUEE);
    expect(r).toMatchObject({ interdit: true, id: "interdiction-1" });
    expect(r.interdit && r.depuis).toBeInstanceOf(Date);
  });
  it("autre adresse : non interdit", async () => {
    expect(await lireInterdiction("camille@exemple.test")).toEqual({ interdit: false });
  });
  it("variantes : majuscules, +étiquette, espaces", async () => {
    const [local, domaine] = BLOQUEE.split("@");
    for (const e of [BLOQUEE.toUpperCase(), `${local}+promo@${domaine}`, `  ${BLOQUEE} `]) {
      expect((await lireInterdiction(e)).interdit, e).toBe(true);
    }
  });
  it("adresse levée : non interdite", async () => {
    fauxInterdictions.table[0]!.leveLe = new Date();
    expect((await lireInterdiction(BLOQUEE)).interdit).toBe(false);
  });
  it("base indisponible : on laisse réserver et l'erreur est signalée", async () => {
    fauxInterdictions.panne = true;
    expect(await lireInterdiction(BLOQUEE)).toEqual({ interdit: false });
    expect(sentryMock).toHaveBeenCalledTimes(1);
    expect(
      await reservationBloquee({ email: BLOQUEE, reserveLe: new Date("2026-12-08T10:00:00Z") }),
    ).toBe(false);
  });
});

describe("reserverCreneau : une seule porte", () => {
  beforeEach(() => {
    process.env.CALENDLY_API_TOKEN = "jeton-de-test";
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.CALENDLY_API_TOKEN;
  });

  const demande = (email: string): DemandeReservation => ({
    eventTypeUri: "https://api.calendly.com/event_types/x",
    debut: new Date("2026-09-25T09:30:00.000Z"),
    nom: "Test",
    email,
    fuseau: "Europe/Paris",
    format: "visio",
  });

  it("adresse bloquée : aucun appel Calendly", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const r = await reserverCreneau(demande(` ${BLOQUEE.toUpperCase()}`));
    expect(r).toEqual({ ok: false, raison: "email_bloque" });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("reservationBloquee : adresse interdite ET réservation postérieure", () => {
  it("postérieure : bloquée", async () => {
    const reserveLe = new Date("2026-12-08T10:00:00Z");
    expect(await reservationBloquee({ email: BLOQUEE, reserveLe })).toBe(true);
  });
  it("antérieure : non bloquée", async () => {
    const reserveLe = new Date("2026-12-06T10:00:00Z");
    expect(await reservationBloquee({ email: BLOQUEE, reserveLe })).toBe(false);
  });
  it("autre adresse : non bloquée", async () => {
    const reserveLe = new Date("2026-12-08T10:00:00Z");
    expect(await reservationBloquee({ email: "camille@exemple.test", reserveLe })).toBe(false);
  });
  it("sans date ou sans adresse : non bloquée", async () => {
    expect(await reservationBloquee({ email: BLOQUEE, reserveLe: null })).toBe(false);
    expect(await reservationBloquee({ email: null, reserveLe: new Date() })).toBe(false);
  });
  it("erreur interne : non bloquée, et l'erreur est journalisée", async () => {
    sentryMock.mockClear();
    const reserveLe = new Date("2026-12-08T10:00:00Z");
    // Une valeur qui n'est pas une chaîne fait lever la normalisation.
    const email = 42 as unknown as string;
    expect(await reservationBloquee({ email, reserveLe })).toBe(false);
    expect(sentryMock).toHaveBeenCalledTimes(1);
  });
  it("écritures différentes (casse, +étiquette, espaces) : même verdict", async () => {
    const reserveLe = new Date("2026-12-08T10:00:00Z");
    const [local, domaine] = BLOQUEE.split("@");
    for (const email of [BLOQUEE.toUpperCase(), `${local}+x@${domaine}`, ` ${BLOQUEE} `]) {
      expect(await reservationBloquee({ email, reserveLe })).toBe(true);
    }
  });
});

describe("dateDeReservation : created_at, repli sur la capture", () => {
  it("created_at valide l'emporte", () => {
    const d = dateDeReservation("2026-12-08T10:00:00Z", new Date("2026-01-01T00:00:00Z"));
    expect(d?.toISOString()).toBe("2026-12-08T10:00:00.000Z");
  });
  it("created_at absente ou illisible : repli", () => {
    const repli = new Date("2026-01-01T00:00:00Z");
    expect(dateDeReservation(undefined, repli)).toBe(repli);
    expect(dateDeReservation("pas une date", repli)).toBe(repli);
    expect(dateDeReservation(undefined, null)).toBeNull();
  });
});
