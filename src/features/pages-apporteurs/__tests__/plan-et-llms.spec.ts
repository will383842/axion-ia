import { describe, expect, it } from "vitest";

import { entreesPlan, lignesLlms } from "../plan-et-llms";
import { etatReel } from "../publication";
import { TEMOIN, temoin } from "./essais";

const ouvert = () => ({
  ...etatReel(),
  allumees: true,
  familles: { ...etatReel().familles, argent: true },
  ouvertes: [TEMOIN],
  montants: true,
  lire: async () => ({ ...temoin(), publieLe: "2026-12-26" }),
});

describe("plan du site et llms.txt", () => {
  it("vides tant que tout est fermé", async () => {
    expect(await entreesPlan()).toEqual([]);
    expect(await lignesLlms()).toEqual([]);
  });

  it("une ligne par page ouverte, sans jeton", async () => {
    expect((await entreesPlan(ouvert()))[0]!.loc).toContain(`/guide/${TEMOIN}`);
    const [ligne] = await lignesLlms(ouvert());
    expect(ligne).toContain("À titre indicatif");
    expect(ligne).not.toContain("{{");
  });
});
