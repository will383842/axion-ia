import { describe, expect, it } from "vitest";

import { comparerAFaire, ONGLETS_CANDIDATS, texteAppel } from "../onglets-candidats-apporteurs";

describe("l'onglet « À appeler »", () => {
  it("vient juste après « À faire »", () => {
    const o = ONGLETS_CANDIDATS.map((x) => x.onglet);
    expect(o[0]).toBe("a-faire");
    expect(o[1]).toBe("a-appeler");
    expect(ONGLETS_CANDIDATS[1]?.libelle).toBe("À appeler");
  });

  it("dans « À faire », il passe entre « Contrat à envoyer » et « À noter »", () => {
    const d = new Date("2026-12-01T00:00:00Z");
    const ordre = [
      { onglet: "a-noter" as const, depuis: d },
      { onglet: "contrat-envoye" as const, depuis: d, aAppeler: true },
      { onglet: "contrat-a-envoyer" as const, depuis: d },
    ].sort(comparerAFaire);
    expect(ordre.map((x) => x.onglet)).toEqual(["contrat-a-envoyer", "contrat-envoye", "a-noter"]);
  });

  it("les textes de la colonne date", () => {
    expect(texteAppel({ jour: "2026-12-11", motif: "premier" })).toBe("À appeler depuis le 11/12");
    expect(texteAppel({ jour: "2026-12-15", motif: "rappel" })).toBe("Rappel prévu le 15/12");
    expect(texteAppel({ jour: "2026-12-15", motif: "verification" })).toBe("Vérification le 15/12");
  });
});
