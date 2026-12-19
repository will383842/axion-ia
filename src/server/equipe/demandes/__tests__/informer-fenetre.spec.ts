/**
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  envoyer: vi.fn(),
  apporteur: vi.fn(),
  maj: vi.fn(),
  evenement: vi.fn(),
  interrupteur: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: { findUnique: h.apporteur },
    teamMemberDemande: { updateMany: h.maj, findUnique: async () => ({ regime: null }) },
    teamMemberEvent: { create: h.evenement },
  },
}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string) => v }));
vi.mock("@/features/apporteurs-reseau/envois", () => ({ envoyer: h.envoyer }));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { fenetreRappel: "equipe.fenetre_rappel" },
  interrupteurEquipeActif: h.interrupteur,
}));

import { informerCollaborateur, type DemandeAInformer, type DonneesDemande } from "../informer";

// Lundi 07/12/2026 10 h 05 à Paris.
const MAINTENANT = new Date("2026-12-07T09:05:00Z");
const demande = (sur: Partial<DemandeAInformer> = {}): DemandeAInformer => ({
  id: "demande-1",
  memberId: "22222222-2222-4222-8222-222222222222",
  apporteurId: "33333333-3333-4333-8333-333333333333",
  siret: "73282932000074",
  informe: "avec_coordonnees",
  avenantPageId: null,
  ...sur,
});
const donnees = (): DonneesDemande => ({
  contact: { nom: "Paul Martin", email: "paul@example.invalid", telephone: "0600000000" },
  message: "Bonjour, un projet.",
  ville: "Lyon",
  entreprise: "Martin SARL",
  rappelSouhaite: true,
  recueAt: MAINTENANT,
});
const reprises = () =>
  h.maj.mock.calls.filter(([a]) => (a as { data?: { repriseMotif?: string } }).data?.repriseMotif);

beforeEach(() => {
  vi.clearAllMocks();
  h.interrupteur.mockResolvedValue(true);
  h.envoyer.mockResolvedValue("envoye");
  h.apporteur.mockResolvedValue({ prenom: "Marie", email: "marie@example.invalid" });
  h.maj.mockResolvedValue({ count: 1 });
  h.evenement.mockResolvedValue({});
});

describe("informerCollaborateur : fenêtre de rappel [DEM-1f]", () => {
  it("interrupteur éteint → comportement d'E4b à l'identique (aucune colonne, aucune phrase)", async () => {
    h.interrupteur.mockResolvedValue(false);
    await informerCollaborateur(demande(), donnees(), MAINTENANT);
    expect(h.envoyer.mock.calls[0]![0].payload).not.toHaveProperty("fenetreRappelFin");
    expect(h.maj).toHaveBeenCalledTimes(1);
    expect(h.maj).toHaveBeenCalledWith({
      where: { id: "demande-1", transmiseAt: null },
      data: { transmiseAt: MAINTENANT },
    });
  });

  it("allumé + #7 → fenêtre posée avec transmiseAt, et phrase dans la charge", async () => {
    await informerCollaborateur(demande(), donnees(), MAINTENANT);
    expect(h.envoyer.mock.calls[0]![0].payload.fenetreRappelFin).toBe("aujourd'hui à 14 h 05");
    expect(h.maj).toHaveBeenCalledTimes(1);
    expect(h.maj).toHaveBeenCalledWith({
      where: { id: "demande-1", transmiseAt: null },
      data: { transmiseAt: MAINTENANT, fenetreRappelFinAt: new Date("2026-12-07T13:05:00Z") },
    });
    expect(reprises()).toHaveLength(0);
  });

  it("allumé + #7 « en-validation » → fenêtre posée aussi (transmiseAt posé)", async () => {
    h.envoyer.mockResolvedValue("en-validation");
    await informerCollaborateur(demande(), donnees(), MAINTENANT);
    expect(h.maj.mock.calls[0]![0].data).toHaveProperty("fenetreRappelFinAt");
  });

  it("allumé + #17 → pas de fenêtre ; reprise tout de suite, motif sans_fenetre", async () => {
    await informerCollaborateur(
      demande({ informe: "sans_coordonnees_deja_suivie" }),
      donnees(),
      MAINTENANT,
    );
    expect(h.envoyer.mock.calls[0]![0].payload).not.toHaveProperty("fenetreRappelFin");
    expect(h.maj).toHaveBeenCalledWith({
      where: { id: "demande-1", transmiseAt: null },
      data: { transmiseAt: MAINTENANT },
    });
    expect(reprises()).toHaveLength(1);
    expect(reprises()[0]![0]).toEqual({
      where: {
        id: "demande-1",
        repriseAt: null,
        rappelPersonneAt: null,
        rappelAxionAt: null,
        AND: [{ OR: [{ regime: null }, { regime: { not: "appel_v4" } }] }],
      },
      data: { repriseAt: MAINTENANT, repriseMotif: "sans_fenetre", reprisePar: "systeme" },
    });
  });

  it.each([["retenu"], ["fiche-retiree"], ["indisponible"]])(
    "allumé + envoi %s → pas de fenêtre ; reprise sans_fenetre",
    async (resultat) => {
      h.envoyer.mockResolvedValue(resultat);
      await informerCollaborateur(demande(), donnees(), MAINTENANT);
      expect(reprises()).toHaveLength(1);
      expect(reprises()[0]![0].data.repriseMotif).toBe("sans_fenetre");
    },
  );

  it("allumé + sans dossier apporteur → reprise sans_fenetre", async () => {
    await informerCollaborateur(demande({ apporteurId: null }), donnees(), MAINTENANT);
    expect(reprises()).toHaveLength(1);
  });

  it("allumé + envoi qui lève → reprise sans_fenetre, sans propager", async () => {
    h.envoyer.mockRejectedValue(new Error("boom"));
    await expect(informerCollaborateur(demande(), donnees(), MAINTENANT)).resolves.toMatchObject({
      informe: false,
    });
    expect(reprises()).toHaveLength(1);
  });

  it("éteint + échec d'envoi → aucune reprise", async () => {
    h.interrupteur.mockResolvedValue(false);
    h.envoyer.mockResolvedValue("retenu");
    await informerCollaborateur(demande(), donnees(), MAINTENANT);
    expect(reprises()).toHaveLength(0);
  });

  it("la charge ne porte aucune coordonnée de plus et le journal aucune donnée de contact", async () => {
    await informerCollaborateur(demande(), donnees(), MAINTENANT);
    const j = JSON.stringify(h.evenement.mock.calls);
    for (const secret of ["73282932000074", "paul@example", "0600000000", "Martin"]) {
      expect(j).not.toContain(secret);
    }
  });
});
