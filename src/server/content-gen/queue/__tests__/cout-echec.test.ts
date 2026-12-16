import { describe, expect, it } from "vitest";
import { coutAEnregistrerPourEchec } from "../reprise-et-budget";

describe("coutAEnregistrerPourEchec", () => {
  it("rend le coût du registre arrondi à 4 décimales", async () => {
    expect(await coutAEnregistrerPourEchec("j", async () => 0.123456)).toBe(0.1235);
  });
  it("rien d'écrit si rien n'a été dépensé", async () => {
    expect(await coutAEnregistrerPourEchec("j", async () => 0)).toBeUndefined();
  });
  it("registre illisible : rien d'écrit, l'échec n'est jamais masqué", async () => {
    expect(
      await coutAEnregistrerPourEchec("j", async () => {
        throw new Error("base");
      }),
    ).toBeUndefined();
    expect(await coutAEnregistrerPourEchec("j", async () => Number.NaN)).toBeUndefined();
  });
});
