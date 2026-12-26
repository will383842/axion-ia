/** AU14 : le créneau choisi par le client se lit en français ; un code douteux ne rend jamais une fausse date. */
import { describe, expect, it } from "vitest";

import { libelleCreneau } from "../libelle-creneau";

describe("libelleCreneau", () => {
  it.each([
    ["2026-12-17_matin", "jeudi matin", "jeudi matin (17 décembre)"],
    ["2026-12-17_apres_midi", "jeudi après-midi", "jeudi après-midi (17 décembre)"],
    ["2027-01-01_matin", "vendredi matin", "vendredi matin (1er janvier)"],
    ["2028-02-29_matin", "mardi matin", "mardi matin (29 février)"],
    ["peu_importe", "peu importe", "peu importe"],
  ])("%s", (code, court, long) => expect(libelleCreneau(code)).toEqual({ court, long }));

  it.each([
    "",
    "2026-12-17",
    "2026-12-17_soir",
    "2026-02-30_matin",
    "2027-02-29_matin",
    "2026-13-01_matin",
    "2026-00-10_matin",
    " 2026-12-17_matin",
  ])("« %s » : rien", (code) => expect(libelleCreneau(code)).toBeNull());
});
