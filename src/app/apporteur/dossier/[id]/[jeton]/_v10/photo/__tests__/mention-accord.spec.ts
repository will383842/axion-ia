// La version d'accord écrite au registre renvoie à la phrase exacte lue à l'écran.
import { describe, expect, it } from "vitest";

import { texteConsentementParVersion } from "@/lib/equipe/donnees/consentements";

import { TEXTES_PHOTO_V10 } from "../../textes-v10/photo";

describe("mention de l'accord photo", () => {
  it("team-photo-v2 = la phrase de l'écran", () => {
    expect(texteConsentementParVersion("photo", "team-photo-v2")).toBe(TEXTES_PHOTO_V10.mention);
  });
});
