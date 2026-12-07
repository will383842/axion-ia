// L'échange que le bandeau et la liste ouvrent pour un retenu sans contrat :
// celui noté « retenu » d'abord ; sinon le premier échange apporteur non annulé ; sinon rien.

import { describe, it, expect, vi } from "vitest";

import { echangeDuBandeau } from "../echange-a-ouvrir";

type Rdv = Parameters<typeof echangeDuBandeau>[1] extends () => Promise<infer R> ? R : never;

const rdvs: Rdv = [
  {
    source: "calendly",
    status: "canceled",
    typeRendezVous: "apporteur",
    sourceRecordId: "evt_annule",
  },
  {
    source: "calendly",
    status: "scheduled",
    typeRendezVous: "diagnostic",
    sourceRecordId: "evt_client",
  },
  {
    source: "calendly",
    status: "scheduled",
    typeRendezVous: "apporteur",
    sourceRecordId: "evt_premier",
  },
  {
    source: "calendly",
    status: "scheduled",
    typeRendezVous: "apporteur",
    sourceRecordId: "evt_second",
  },
];

describe("echangeDuBandeau", () => {
  it("retenu sans contrat : l'échange retenu de la liste, sans relire les rendez-vous", async () => {
    const charger = vi.fn(async () => rdvs);
    expect(await echangeDuBandeau("evt_retenu", charger)).toBe("evt_retenu");
    expect(charger).not.toHaveBeenCalled();
  });

  it("sans échange retenu : repli sur le premier échange apporteur non annulé", async () => {
    expect(await echangeDuBandeau(null, async () => rdvs)).toBe("evt_premier");
  });

  it("aucun échange apporteur : null", async () => {
    expect(await echangeDuBandeau(undefined, async () => [])).toBeNull();
    expect(await echangeDuBandeau(null, async () => [rdvs[0]!, rdvs[1]!])).toBeNull();
  });
});
