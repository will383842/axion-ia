// Garde du bac à sable e2e « Pages collaborateurs » : refuse sans interrupteur, sans base locale, avec SMTP.
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
  process.env["PAGES_COLLABORATEURS_BAC_A_SABLE"] = "1";
  process.env["DATABASE_URL"] = "postgresql://u:p@127.0.0.1:5432/x";
  delete process.env["SMTP_HOST"];
});

import { verifierBacASable } from "../../e2e/pages-collaborateurs/outils";

const OK = {
  PAGES_COLLABORATEURS_BAC_A_SABLE: "1",
  DATABASE_URL: "postgresql://u:p@localhost:5432/x",
} as unknown as NodeJS.ProcessEnv;

describe("garde du bac à sable", () => {
  it("accepte interrupteur + base locale", () => {
    expect(() => verifierBacASable(OK)).not.toThrow();
  });
  it("refuse sans interrupteur", () => {
    expect(() => verifierBacASable({ ...OK, PAGES_COLLABORATEURS_BAC_A_SABLE: "" })).toThrow();
  });
  it("refuse une base distante ou absente", () => {
    expect(() =>
      verifierBacASable({ ...OK, DATABASE_URL: "postgresql://u:p@db.prod:5432/x" }),
    ).toThrow();
    expect(() => verifierBacASable({ ...OK, DATABASE_URL: "" })).toThrow();
  });
  it("refuse si un SMTP est posé", () => {
    expect(() => verifierBacASable({ ...OK, SMTP_HOST: "smtp.example" })).toThrow();
  });
  it("la config principale ignore l'outillage (jamais en CI)", () => {
    expect(readFileSync("playwright.config.ts", "utf8")).toContain("**/pages-collaborateurs/**");
  });
});
