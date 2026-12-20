import { describe, expect, it } from "vitest";
import {
  NOMBRE_CODES_SECOURS,
  empreinteCodeSecours,
  formaterCodeSecours,
  genererCodesSecours,
  MOTIF_CODE_SECOURS,
  normaliserCodeSecours,
} from "../auth-codes-secours";

describe("codes de secours", () => {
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
});
