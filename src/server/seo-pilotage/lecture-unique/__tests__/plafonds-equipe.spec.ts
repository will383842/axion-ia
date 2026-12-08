import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { PLAFOND_MENSUEL_EQUIPE_USD, PLAFOND_PASSAGE_EQUIPE_USD } from "../plafonds-equipe";

const RACINE = path.resolve(__dirname, "../../../../..");
const yml = readFileSync(path.join(RACINE, ".github/workflows/seo-equipe-api.yml"), "utf8");
const lire = (nom: string) => Number(new RegExp(`${nom}:\\s*"(\\d+(?:\\.\\d+)?)"`).exec(yml)?.[1]);

describe("plafonds de l'équipe SEO", () => {
  it("le plafond par passage est celui du workflow", () => {
    expect(PLAFOND_PASSAGE_EQUIPE_USD).toBe(lire("PLAFOND_PASSAGE_USD"));
  });
  it("le plafond mensuel est celui du workflow", () => {
    expect(PLAFOND_MENSUEL_EQUIPE_USD).toBe(lire("PLAFOND_MENSUEL_USD"));
  });
});
