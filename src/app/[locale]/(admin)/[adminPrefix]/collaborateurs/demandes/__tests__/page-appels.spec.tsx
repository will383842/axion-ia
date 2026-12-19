/**
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  consoleAppels: false,
  fenetre: false,
  lireFileRappel: vi.fn(async () => ({
    cartes: [],
    tuiles: { maintenant: 0, nonRecontactes: 0, fenetres: 0 },
  })),
  lireDemandesPages: vi.fn(async () => ({ lignes: [], nombrePastille: 0 })),
  teamMemberFindMany: vi.fn(async () => []),
}));

vi.mock("@/features/dossier-client/acces", () => ({
  gardeLectureEchanges: async () => ({ autorise: true, role: "super_admin" }),
}));
vi.mock("@/lib/prisma", () => ({ prisma: { teamMember: { findMany: h.teamMemberFindMany } } }));
vi.mock("@/server/equipe/demandes/console", () => ({
  hhMm: () => "",
  jjmm: () => "",
  LIBELLES_ISSUE: {},
  lireDemandesPages: h.lireDemandesPages,
}));
vi.mock("@/server/equipe/demandes/file-rappel", () => ({ lireFileRappel: h.lireFileRappel }));
vi.mock("@/server/actions/equipe/demandes", () => ({
  changerIssueForm: vi.fn(),
  noterRappelForm: vi.fn(),
}));
vi.mock("@/server/auth/habilitations", () => ({ peutEngager: () => false }));
vi.mock("@/features/apporteurs-reseau/affectations-console", () => ({
  lireCollaborateursAffectables: async () => [],
}));
vi.mock("@/components/admin/apporteurs/fiche/AffecterDeForce", () => ({
  AffecterDeForce: () => null,
}));
vi.mock("@/components/admin/collaborateurs/RafraichirFile", () => ({ RafraichirFile: () => null }));
vi.mock("@/components/admin/collaborateurs/FileRappel", () => ({ FileRappel: () => null }));
vi.mock("@/components/admin/collaborateurs/FileAppels", () => ({
  EcranAppels: function EcranAppels() {
    return null;
  },
}));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: {
    fenetreRappel: "equipe.fenetre_rappel",
    consoleAppels: "equipe.console_appels",
    gardeDemandes: "equipe.garde_demandes",
    affectationForcee: "equipe.affectation_forcee",
  },
  interrupteurEquipeActif: async () => false,
  lireInterrupteursEquipe: async (cles: string[]) =>
    Object.fromEntries(
      cles.map((c) => [
        c,
        {
          actif:
            (c === "equipe.console_appels" && h.consoleAppels) ||
            (c === "equipe.fenetre_rappel" && h.fenetre),
        },
      ]),
    ),
}));

import { EcranAppels } from "@/components/admin/collaborateurs/FileAppels";
import Page from "../page";

const params = Promise.resolve({ locale: "fr" as const, adminPrefix: "admin" });

beforeEach(() => {
  h.consoleAppels = false;
  h.fenetre = false;
  vi.clearAllMocks();
});

describe("page des demandes : choix de l'écran selon l'interrupteur", () => {
  it("éteint : l'écran d'aujourd'hui, aucune lecture de la file d'appels", async () => {
    const page = await Page({ params });
    expect(page.type).not.toBe(EcranAppels);
    expect(h.lireDemandesPages).toHaveBeenCalledTimes(1);
    expect(h.teamMemberFindMany).toHaveBeenCalledTimes(1);
  });

  it("éteint, fenêtre de rappel allumée : la file de rappel d'aujourd'hui", async () => {
    h.fenetre = true;
    const page = await Page({ params });
    expect(page.type).not.toBe(EcranAppels);
    expect(h.lireFileRappel).toHaveBeenCalledTimes(1);
  });

  it("allumé : l'écran « À appeler maintenant », aucune lecture de l'ancien écran", async () => {
    h.consoleAppels = true;
    const page = await Page({ params });
    expect(page.type).toBe(EcranAppels);
    expect(page.props).toMatchObject({ base: "/fr/admin/collaborateurs" });
    expect(h.lireDemandesPages).not.toHaveBeenCalled();
    expect(h.lireFileRappel).not.toHaveBeenCalled();
    expect(h.teamMemberFindMany).not.toHaveBeenCalled();
  });
});
