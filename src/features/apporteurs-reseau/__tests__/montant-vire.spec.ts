import { describe, expect, it } from "vitest";
import { parseMontantCents } from "../montant-vire";

describe("parseMontantCents", () => {
  it.each([
    ["500", 50000],
    ["500,00", 50000],
    ["500.5", 50050],
    ["0,29", 29],
    ["1 234,56", 123456],
    ["1\u00a0234,56 €", 123456],
  ])("accepte %s", (s, c) => expect(parseMontantCents(s)).toBe(c));
  it.each(["", "-5", "12,345", "abc", "1,2,3", ","])("refuse %j", (s) =>
    expect(parseMontantCents(s)).toBeNull(),
  );
});
