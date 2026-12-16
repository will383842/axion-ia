import { afterEach, describe, expect, it } from "vitest";

import {
  espaceV10Actif,
  espaceV10Pour,
  pilotesV10,
} from "@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10";

const ENABLED = "APPORTEUR_ESPACE_V10_ENABLED";
const PILOTES = "APPORTEUR_ESPACE_V10_PILOTES";

afterEach(() => {
  delete process.env[ENABLED];
  delete process.env[PILOTES];
});

describe("interrupteur du design V10 de l'espace", () => {
  it("absent = éteint", () => {
    expect(espaceV10Actif()).toBe(false);
    expect(espaceV10Pour("a1")).toBe(false);
  });

  it.each(["false", "TRUE", "True", "1", "", " true"])("« %s » ne l'allume pas", (v) => {
    process.env[ENABLED] = v;
    expect(espaceV10Actif()).toBe(false);
  });

  it("« true » l'allume pour tout le monde", () => {
    process.env[ENABLED] = "true";
    expect(espaceV10Actif()).toBe(true);
    expect(espaceV10Pour("n-importe-qui")).toBe(true);
  });

  it("un pilote listé voit le V10, interrupteur éteint ; un autre non", () => {
    process.env[PILOTES] = "a1,a2";
    expect(espaceV10Pour("a1")).toBe(true);
    expect(espaceV10Pour("a2")).toBe(true);
    expect(espaceV10Pour("a3")).toBe(false);
  });

  it("la liste tolère espaces et éléments vides", () => {
    process.env[PILOTES] = " a1 , , a2 ,,";
    expect(pilotesV10()).toEqual(["a1", "a2"]);
    expect(espaceV10Pour("a2")).toBe(true);
    expect(espaceV10Pour("")).toBe(false);
  });

  it("est lu à chaque appel, jamais figé", () => {
    expect(espaceV10Pour("a1")).toBe(false);
    process.env[PILOTES] = "a1";
    expect(espaceV10Pour("a1")).toBe(true);
    delete process.env[PILOTES];
    expect(espaceV10Pour("a1")).toBe(false);
  });
});
