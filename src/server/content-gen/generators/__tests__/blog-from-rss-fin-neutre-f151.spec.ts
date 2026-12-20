import { describe, expect, it } from "vitest";
import { SYSTEM_PROMPT_BASE } from "../blog-from-rss";

describe("F151 : fin neutre des actualités", () => {
  // « accompagnements » (règle de prix partagée) reste permis : seul le verbe commercial est visé.
  it("la consigne ne contient plus de phrase commerciale ni d'adresse e-mail", () => {
    expect(SYSTEM_PROMPT_BASE).not.toMatch(/\baccompagne\b/i);
    expect(SYSTEM_PROMPT_BASE).not.toContain("contact@");
  });

  it("la consigne demande le paragraphe « Ce que ça change pour votre organisation »", () => {
    expect(SYSTEM_PROMPT_BASE).toContain("Ce que ça change pour votre organisation");
  });
});
