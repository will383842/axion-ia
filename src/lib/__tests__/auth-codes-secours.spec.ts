import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import {
  NOMBRE_CODES_SECOURS,
  empreinteCodeSecours,
  empreintesEgales,
  formaterCodeSecours,
  genererCodesSecours,
  MOTIF_CODE_SECOURS,
  normaliserCodeSecours,
} from "../auth-codes-secours";

describe("codes de secours", () => {
  beforeEach(() => {
    process.env["AUTH_SECRET"] = "secret de test pour les codes de secours 0123456789";
  });

  it("dix codes distincts de 80 bits (16 caractères en base 32)", () => {
    const codes = genererCodesSecours();
    expect(codes).toHaveLength(NOMBRE_CODES_SECOURS);
    expect(new Set(codes).size).toBe(10);
    for (const c of codes) expect(c).toMatch(MOTIF_CODE_SECOURS);
  });

  it("l'affichage se normalise en retour", () => {
    const [code] = genererCodesSecours();
    const affiche = formaterCodeSecours(code!);
    expect(affiche).toMatch(/^[A-Z2-7]{4}(-[A-Z2-7]{4}){3}$/);
    expect(normaliserCodeSecours(affiche.toLowerCase())).toBe(code);
    expect(normaliserCodeSecours(` ${affiche.replace(/-/g, " ")} `)).toBe(code);
  });

  it("l'empreinte dépend du compte : le même code donne deux empreintes", () => {
    const a = empreinteCodeSecours("compte-a", "ABCDEFGH23456723");
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(a).not.toBe(empreinteCodeSecours("compte-b", "ABCDEFGH23456723"));
    expect(a).not.toContain("ABCDEFGH23456723");
  });

  it("l'empreinte n'est PAS un SHA-256 simple et dépend du secret serveur", () => {
    const e = empreinteCodeSecours("compte-a", "ABCDEFGH23456723");
    const simple = createHash("sha256").update("compte-aABCDEFGH23456723").digest("hex");
    const simpleSep = createHash("sha256").update("compte-a\u0000ABCDEFGH23456723").digest("hex");
    expect(e).not.toBe(simple);
    expect(e).not.toBe(simpleSep);
    expect(empreinteCodeSecours("compte-a", "ABCDEFGH23456723")).toBe(e);
    process.env["AUTH_SECRET"] = "un autre secret serveur tout à fait différent 987654";
    expect(empreinteCodeSecours("compte-a", "ABCDEFGH23456723")).not.toBe(e);
  });

  it("sans secret serveur, aucune empreinte", () => {
    delete process.env["AUTH_SECRET"];
    expect(() => empreinteCodeSecours("compte-a", "ABCDEFGH23456723")).toThrow();
  });

  it("comparaison à temps constant", () => {
    const e = empreinteCodeSecours("compte-a", "ABCDEFGH23456723");
    expect(empreintesEgales(e, e)).toBe(true);
    expect(empreintesEgales(e, e.slice(1) + "0")).toBe(false);
    expect(empreintesEgales(e, "court")).toBe(false);
  });
});
