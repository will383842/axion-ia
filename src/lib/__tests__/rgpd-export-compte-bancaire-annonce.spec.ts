// L'export dit ce qu'il laisse de côté sur le compte bancaire (la fonction est en service).
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { NOTICE_EXCLUSIONS_DOSSIER } from "../rgpd-dossier-client";

describe("notice de l'export : compte bancaire", () => {
  it.each([
    "ApporteurChangementIban",
    "ApporteurChangementIbanRib",
    "ApporteurIbanHistorique",
    "ApporteurVirementCompte",
  ])("%s est annoncé, avec la marche à suivre", (modele) => {
    const ligne = NOTICE_EXCLUSIONS_DOSSIER.find((n) =>
      n.startsWith(`dossier client — ${modele} (`),
    );
    expect(ligne).toContain("contact@axion-ia.com");
  });
});
