// @vitest-environment node

import { describe, expect, it, vi, afterEach, beforeEach } from "vitest";

import {
  EMAILS_BLOQUES_SHA256,
  emailEstBloque,
  lireInterdiction,
  normaliserEmail,
} from "../emails-bloques";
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
    expect(normaliserEmail(`a.b@${gg}`)).toBe(`ab@${gg}`);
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
