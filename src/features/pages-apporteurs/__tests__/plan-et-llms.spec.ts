import { describe, expect, it } from "vitest";

import { PAGES_OUVERTES } from "../interrupteurs";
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
  it("vides quand l'interrupteur général est éteint", async () => {
    const eteint = { ...etatReel(), allumees: false };
    expect(await entreesPlan(eteint)).toEqual([]);
    expect(await lignesLlms(eteint)).toEqual([]);
  });

  it("une adresse par page ouverte, sans doublon", async () => {
    const adresses = (await entreesPlan()).map((e) => e.loc);
    expect(new Set(adresses).size).toBe(PAGES_OUVERTES.length);
  });

  it("une ligne par page ouverte, sans jeton", async () => {
    expect((await entreesPlan(ouvert()))[0]!.loc).toContain(`/guide/${TEMOIN}`);
    const [ligne] = await lignesLlms(ouvert());
    expect(ligne).toContain("À titre indicatif");
    expect(ligne).not.toContain("{{");
    expect(ligne).not.toMatch(/\d\s?€/);
    expect((await lignesLlms(ouvert(), "https://exemple.test"))[0]).toContain(
      "(https://exemple.test/fr/",
    );
  });
});
