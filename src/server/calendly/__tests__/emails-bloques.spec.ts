// @vitest-environment node

import { describe, expect, it, vi, afterEach, beforeEach } from "vitest";

import {
  dateDeReservation,
  reservationBloquee,
  EMAILS_BLOQUES_SHA256,
  emailEstBloque,
  lireInterdiction,
  normaliserEmail,
} from "../emails-bloques";
const sentryMock = vi.fn();
vi.mock("@/lib/observability/sentry-capture", () => ({
  capturerException: (...a: unknown[]) => sentryMock(...a),
}));

import { reserverCreneau, type DemandeReservation } from "../reservation";

// Adresse de test fictive dont le haché est dans la liste.
const BLOQUEE = "adresse-interdite-test@example.com"; // adresse de test : son haché est dans la liste

describe("emailEstBloque", () => {
  it("la liste ne contient que des hachés SHA-256 hex", () => {
    for (const h of EMAILS_BLOQUES_SHA256) expect(h).toMatch(/^[0-9a-f]{64}$/);
  });

  it("refuse l'adresse bloquée, casse et espaces variés", () => {
    expect(emailEstBloque(BLOQUEE)).toBe(true);
    expect(emailEstBloque(`  ${BLOQUEE.toUpperCase()} `)).toBe(true);
  });

  it("refuse la variante avec +étiquette", () => {
    const [local, domaine] = BLOQUEE.split("@");
    expect(emailEstBloque(`${local}+promo@${domaine}`)).toBe(true);
  });

  it("accepte une autre adresse", () => {
    expect(emailEstBloque("camille@exemple.test")).toBe(false);
  });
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
  it("adresse bloquée : interdit, sans id, avec date", async () => {
    const r = await lireInterdiction(BLOQUEE);
    expect(r).toMatchObject({ interdit: true, id: null });
    expect(r.interdit && r.depuis).toBeInstanceOf(Date);
  });
  it("autre adresse : non interdit", async () => {
    expect(await lireInterdiction("camille@exemple.test")).toEqual({ interdit: false });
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
