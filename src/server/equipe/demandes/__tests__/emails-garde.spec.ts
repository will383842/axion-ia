// Émetteurs des e-mails de l'offre de priorité (à l'apporteur) : interrupteur éteint = aucun envoi.
// Plus aucun e-mail au client (ni témoin, ni « Rien reçu ? », ni choix de créneau) : voir le test de non-régression.
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ actif: vi.fn(), envoyer: vi.fn() }));

vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { gardeDemandes: "equipe.garde_demandes" },
  interrupteurEquipeActif: m.actif,
}));
vi.mock("@/features/apporteurs-reseau/envois", () => ({ envoyer: m.envoyer }));

import { envoyerEmailApporteurGarde } from "../emails-garde";

const ID = "11111111-2222-4333-8444-555555555555";
const donnees = { entreprise: "Atelier Démo", contact: "Camille Démo", limite: "18 h 00" };

beforeEach(() => {
  for (const f of Object.values(m)) f.mockReset();
  m.envoyer.mockResolvedValue("envoye");
  m.actif.mockResolvedValue(true);
});

describe("e-mails à l'apporteur", () => {
  it("éteint : aucun e-mail", async () => {
    m.actif.mockResolvedValue(false);
    for (const gabarit of [
      "garde-collaborateur-arrivee",
      "garde-collaborateur-rappel",
      "garde-collaborateur-reprise",
    ] as const) {
      expect(
        await envoyerEmailApporteurGarde({
          gabarit,
          apporteurId: ID,
          destinataire: "a@b.fr",
          demandeId: ID,
          donnees,
        }),
      ).toBe("interrupteur-eteint");
    }
    expect(m.envoyer).not.toHaveBeenCalled();
  });

  it("allumé : un job par gabarit et par demande, sans donnée personnelle dans l'identifiant", async () => {
    const r = await envoyerEmailApporteurGarde({
      gabarit: "garde-collaborateur-arrivee",
      apporteurId: ID,
      destinataire: "a@b.fr",
      demandeId: ID,
      donnees,
    });
    expect(r).toBe("envoye");
    expect(m.envoyer.mock.calls[0]![0].jobId).toBe(`garde-collaborateur-arrivee-${ID}`);
  });

  it("données manquantes : rien ne part", async () => {
    expect(
      await envoyerEmailApporteurGarde({
        gabarit: "garde-collaborateur-rappel",
        apporteurId: ID,
        destinataire: "a@b.fr",
        demandeId: ID,
        donnees: { entreprise: "X" },
      }),
    ).toBe("donnees-manquantes");
    expect(m.envoyer).not.toHaveBeenCalled();
  });
});

describe("aucun contrôle envers le client", () => {
  it("l'émetteur ne sait plus écrire au client", () => {
    const src = readFileSync("src/server/equipe/demandes/emails-garde.ts", "utf8");
    expect(src).not.toMatch(/enqueueEmail|garde-client|rien_recu|clientTemoin/);
  });
});
