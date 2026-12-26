/** Relecture 534, défaut 1 : un passage coupé en route n'est jamais affiché comme un passage complet. */
import { describe, expect, it } from "vitest";

import { construireFeuxSante } from "../../lecture-unique/feux-sante";
import { construireAujourdhui, type EntreeAujourdhui } from "../aujourdhui";
import { passagesDepuisTravaux, type TravailFile } from "../aujourdhui-lecture";

const MAINTENANT = "2026-12-25T09:00:00.000Z";
const passage = (heure: string, plus: object = {}): TravailFile => ({
  name: "inspection",
  finishedOn: Date.parse(`2026-12-25T${heure}:00Z`),
  returnvalue: { issue: "fait", tache: "inspection", ...plus },
});
const vue = (travaux: TravailFile[], maintenant = MAINTENANT) =>
  construireAujourdhui({
    maintenant,
    source: { etat: "disponible", donneesJusquAu: "2026-12-22", explication: "" },
    changements: [],
    propositions: 0,
    majArticles: 0,
    taches: passagesDepuisTravaux(travaux, []),
    indexation: null,
    depenses: [],
  } satisfies EntreeAujourdhui);
const ligne = (v: ReturnType<typeof vue>) => {
  if (v.taches.etat !== "ok") throw new Error("tâches attendues");
  return v.taches.lignes.find((l) => l.cle === "inspection")!;
};

describe("passage interrompu par l'arrêt du worker", () => {
  it("dit « incomplet : interrompu après N pages », et le feu Santé n'est pas vert", () => {
    const v = vue([passage("06:19", { interrompuApres: 111 })]);
    expect(ligne(v)).toMatchObject({
      etat: "interrompu",
      phrase: "Passage du 25/12 incomplet : interrompu après 111 pages contrôlées.",
    });
    const feu = construireFeuxSante(v, MAINTENANT).find((f) => f.constat.includes("interrompu"));
    expect(feu?.etat).toBe("attention");
  });

  it("singulier, et zéro page", () => {
    expect(ligne(vue([passage("06:19", { interrompuApres: 1 })])).phrase).toContain(
      "1 page contrôlée.",
    );
    expect(ligne(vue([passage("06:19", { interrompuApres: 0 })])).phrase).toContain(
      "0 page contrôlée.",
    );
  });

  it("la suite allée au bout efface l'interruption", () => {
    const v = vue([passage("06:19", { interrompuApres: 111 }), passage("06:40")]);
    expect(ligne(v)).toMatchObject({ etat: "fait", phrase: "Dernier passage le 25/12." });
  });

  it("aucune suite depuis plus de deux jours : la tâche est signalée arrêtée", () => {
    const v = vue([passage("06:19", { interrompuApres: 111 })], "2026-12-28T09:00:00.000Z");
    expect(v.problemes.map((p) => p.id)).toContain("arret-inspection");
  });

  it("une valeur qui n'est pas un nombre de pages est ignorée", () => {
    for (const interrompuApres of ["111", -1, 1.5, null]) {
      expect(ligne(vue([passage("06:19", { interrompuApres })])).etat).toBe("fait");
    }
  });
});
