import { describe, expect, it } from "vitest";
import {
  messageValiditeBrouillon,
  messageValiditeEnvoye,
} from "@/server/qualiopi/devis/message-validite-depassee";

const LIBRE = { offreSha256: null, financementSuggere: null, montantOpcoEstimeCents: null };
const FIGE = { offreSha256: null, financementSuggere: "opco", montantOpcoEstimeCents: 90000 };

describe("message « validité passée » : un chemin qui existe à l'écran", () => {
  it("date modifiable : on propose de la prolonger", () => {
    expect(messageValiditeBrouillon(LIBRE, "envoyez-le")).toBe(
      "La date de validité de ce devis est passée : prolongez-la sur la fiche du devis, puis envoyez-le.",
    );
    expect(messageValiditeEnvoye(LIBRE, "renvoyez-le")).toContain("prolongez-la");
  });

  it("estimation figée, brouillon : créer un nouveau devis, jamais « prolongez »", () => {
    const m = messageValiditeBrouillon(FIGE, "envoyez-le");
    expect(m).toContain("Créez un nouveau devis.");
    expect(m).not.toContain("prolongez");
  });

  it("estimation figée, devis envoyé : « Corriger et renvoyer », jamais « prolongez »", () => {
    const m = messageValiditeEnvoye(FIGE, "renvoyez-le");
    expect(m).toContain("« Corriger et renvoyer »");
    expect(m).not.toContain("prolongez");
  });
});
