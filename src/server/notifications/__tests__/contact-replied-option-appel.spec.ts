// Alerte interne « réponse reçue » : sous une option d'appel en cours, elle dit de ne pas rappeler avant l'heure.
import { describe, expect, it } from "vitest";

import { lignesContactReplied } from "../format";

const base = {
  submissionId: "11111111-2222-4333-8444-555555555555",
  typeDemande: "Contact",
  recueLe: "2026-12-17T08:00:00.000Z",
  receivedAt: "2026-12-17T09:30:00.000Z",
  etat: "prospect" as const,
};

describe("lignesContactReplied : option d'appel", () => {
  it("sans option : texte inchangé", () => {
    const l = lignesContactReplied(base);
    expect(l.join("\n")).not.toMatch(/option|rappeler/i);
    expect(l).toHaveLength(4);
  });

  it("option en cours : une ligne précise l'heure avant laquelle ne pas rappeler (heure de Paris)", () => {
    const l = lignesContactReplied({ ...base, pasRappelerAvant: "2026-12-17T11:00:00.000Z" });
    expect(l).toHaveLength(5);
    expect(l.join("\n")).toMatch(
      /Une option d.appel est en cours : ne pas rappeler avant le 17\/12 à 12:00/,
    );
  });

  it("heure illisible : aucune ligne, jamais « Invalid Date »", () => {
    const l = lignesContactReplied({ ...base, pasRappelerAvant: "pas une date" });
    expect(l).toHaveLength(4);
    expect(l.join("\n")).not.toMatch(/Invalid|NaN/);
  });
});
