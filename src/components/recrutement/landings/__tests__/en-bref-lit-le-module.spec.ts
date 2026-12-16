import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { EN_BREF_APPORTEURS_CORPS } from "@/content/recrutement/en-bref-apporteurs";

const DOSSIER = join(process.cwd(), "src/components/recrutement/landings");

describe("« En bref » de /devenir-commercial-ia", () => {
  it.each(["SectionsPrincipale.tsx", "SectionsPub.tsx"])(
    "%s lit le module et n'écrit plus le texte en dur",
    (f) => {
      const src = readFileSync(join(DOSSIER, f), "utf8");
      expect(src).toContain("EN_BREF_APPORTEURS_CORPS");
      expect(src).not.toMatch(/Axion-IA(?![.\w-])/);
    },
  );
  it("le module écrit Axion-IA.com en entier", () => {
    expect(EN_BREF_APPORTEURS_CORPS).not.toMatch(/Axion-IA(?![.\w-])/);
  });
});
