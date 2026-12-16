// CONTACTS_REPONSES_RECUES_ENABLED (lot L5b) : posable par `coolify-drapeau.yml`, et seulement sur « worker »
// (lu par le job `contacts-reponses-entrantes` du worker ; le site ne le lit jamais). Documenté et déclaré.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const workflow = readFileSync(".github/workflows/coolify-drapeau.yml", "utf8");
const doc = readFileSync("docs/guides-reseau-interrupteurs.md", "utf8");
const exemple = readFileSync(".env.example", "utf8");

describe("CONTACTS_REPONSES_RECUES_ENABLED dans coolify-drapeau.yml", () => {
  it("est dans la liste fermée des clés", () => {
    expect(workflow).toMatch(/^\s+- "CONTACTS_REPONSES_RECUES_ENABLED"$/m);
  });
  it("exige la cible worker", () => {
    expect(workflow).toMatch(
      /\[ "\$CLE" = "CONTACTS_REPONSES_RECUES_ENABLED" \] && \[ "\$CIBLE" != "worker" \]/,
    );
  });
  it("n'a pas de valeur particulière : true ou false, comme les autres drapeaux", () => {
    expect(workflow).not.toMatch(/CONTACTS_REPONSES_RECUES_ENABLED\)\$.*essai/);
  });
});

describe("CONTACTS_REPONSES_RECUES_ENABLED est documenté", () => {
  it("dans docs/guides-reseau-interrupteurs.md, éteint par défaut, worker", () => {
    expect(doc).toContain("## `CONTACTS_REPONSES_RECUES_ENABLED`");
    expect(doc).toMatch(/éteint par défaut/);
  });
  it("dans .env.example, vide (éteint)", () => {
    expect(exemple).toMatch(/^CONTACTS_REPONSES_RECUES_ENABLED=$/m);
  });
});
