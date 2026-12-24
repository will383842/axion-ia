// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("les deux formulaires d'ajout d'une personne", () => {
  it.each(["dossier-client/Onglets.tsx", "visio/VueCompteRendu.tsx"])("%s", (f) => {
    expect(readFileSync(`src/components/admin/${f}`, "utf8")).toMatch(/<ChampsIdentite\s/);
  });
});
