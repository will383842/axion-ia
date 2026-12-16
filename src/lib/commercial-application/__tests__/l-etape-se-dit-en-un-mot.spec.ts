// Le badge de la liste dit l'étape en UN mot, avec une icône : jamais la couleur seule.

import { describe, expect, it } from "vitest";

import { etapeEnUnMot } from "../etape-en-un-mot";
import type { EtapeSuivi } from "../etape-suivi-apporteur";

describe("l'étape en un mot", () => {
  it("un mot court et une icône pour chaque étape", () => {
    const etapes: EtapeSuivi[] = [
      { type: "candidat", motif: null },
      { type: "lien-envoye", le: new Date(), annule: false },
      { type: "echange-reserve", le: null },
      { type: "echange-fait", aRevoir: false },
      { type: "absent" },
      { type: "echange-reporte" },
      { type: "retenu" },
      { type: "retenu-sans-contrat" },
      { type: "contrat-envoye", le: new Date() },
      { type: "dossier-a-completer" },
      { type: "dossier-signe" },
      { type: "contrat-contresigne", le: null },
      { type: "non-retenu" },
      { type: "dossier-refuse" },
      { type: "contrat-termine" },
      { type: "sans-suite" },
    ];
    for (const e of etapes) {
      const r = etapeEnUnMot(e, "nouveaux");
      expect(r.mot.split(" ").length).toBeLessThanOrEqual(3);
      expect(r.icone).toBeTruthy();
    }
  });

  it("un lien parti depuis longtemps se lit « Sans nouvelles »", () => {
    const e: EtapeSuivi = { type: "lien-envoye", le: new Date(), annule: false };
    expect(etapeEnUnMot(e, "sans-nouvelles").mot).toBe("Sans nouvelles");
    expect(etapeEnUnMot(e, "lien-envoye").mot).toBe("Lien envoyé");
  });

  it("à contresigner : orange, avec la plume", () => {
    expect(etapeEnUnMot({ type: "dossier-signe" }, "a-contresigner")).toEqual({
      mot: "À contresigner",
      ton: "warning",
      icone: "plume",
    });
  });
});
