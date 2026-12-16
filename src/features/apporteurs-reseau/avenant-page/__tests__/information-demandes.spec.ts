/** [E9a] `informationDemandes` de l'e-mail « Votre page est en ligne » : les trois cas. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ interrupteur: vi.fn(), accepte: vi.fn() }));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: {
    informerCollaborateur: "equipe.informer_collaborateur",
    fenetreDeclarationPage: "equipe.fenetre_declaration_page",
  },
  interrupteurEquipeActif: m.interrupteur,
}));
vi.mock("../depot", () => ({ avenantPageAccepte: m.accepte }));

import { informationDemandesDe } from "../information";

const etat = (informer: boolean, fenetre: boolean) =>
  m.interrupteur.mockImplementation(async (cle: string) =>
    cle === "equipe.informer_collaborateur" ? informer : fenetre,
  );

beforeEach(() => {
  vi.clearAllMocks();
  m.accepte.mockResolvedValue(null);
});

describe("informationDemandesDe", () => {
  it("information éteinte : « aucune », même avec un avenant accepté", async () => {
    etat(false, true);
    m.accepte.mockResolvedValue({ id: "a" });
    expect(await informationDemandesDe("app-1")).toBe("aucune");
  });
  it("information allumée, fenêtre allumée, avenant accepté : « avec_avenant »", async () => {
    etat(true, true);
    m.accepte.mockResolvedValue({ id: "a" });
    expect(await informationDemandesDe("app-1")).toBe("avec_avenant");
  });
  it("information allumée, avenant non accepté : « sans_avenant »", async () => {
    etat(true, true);
    expect(await informationDemandesDe("app-1")).toBe("sans_avenant");
  });
  it("information allumée, avenant accepté mais fenêtre éteinte : « sans_avenant »", async () => {
    etat(true, false);
    m.accepte.mockResolvedValue({ id: "a" });
    expect(await informationDemandesDe("app-1")).toBe("sans_avenant");
  });
});
