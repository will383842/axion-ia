import { describe, it, expect } from "vitest";
import {
  BOUNCE_TYPE_LEVE,
  estAdresseDuDomaineDEnvoi,
  motifDitAdresseInexistante,
} from "./domaine-d-envoi";

describe("estAdresseDuDomaineDEnvoi", () => {
  it.each(["contact@axion-ia.com", " Contact@AXION-IA.com ", "x@mail.axion-ia.com"])(
    "%s : oui",
    (a) => expect(estAdresseDuDomaineDEnvoi(a)).toBe(true),
  );
  it.each(["a@exemple.fr", "a@axion-ia.com.evil.fr", "a@notaxion-ia.com", ""])("%s : non", (a) =>
    expect(estAdresseDuDomaineDEnvoi(a)).toBe(false),
  );
});

describe("motifDitAdresseInexistante", () => {
  it.each([
    "550 5.1.1 User unknown",
    "Host not found",
    "Domain does not exist",
    "No such user here",
    "NXDOMAIN",
  ])("« %s » : oui", (m) => expect(motifDitAdresseInexistante(m)).toBe(true));
  it.each(["550 5.7.1 rejected for policy reasons", "Mailbox full", "reputation block", "", null])(
    "« %s » : non",
    (m) => expect(motifDitAdresseInexistante(m)).toBe(false),
  );
});

it("BOUNCE_TYPE_LEVE tient dans la colonne VarChar(10)", () => {
  expect(BOUNCE_TYPE_LEVE.length).toBeLessThanOrEqual(10);
});
