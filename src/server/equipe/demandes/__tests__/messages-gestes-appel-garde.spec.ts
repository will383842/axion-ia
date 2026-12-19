/**
 * @vitest-environment node
 */
// Gardes des messages d'appel, sans base : le délai fini exige « reprise » ET « échue » ; une réservation du message
// posée dans la transaction est menée à son terme même si l'interrupteur s'éteint juste après.
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  ligne: vi.fn(),
  envoyer: vi.fn(),
  enfiler: vi.fn(),
  actif: vi.fn(),
  soumission: vi.fn(),
  apporteur: vi.fn(),
  maj: vi.fn(),
  rappel: vi.fn(),
}));

const ID = "11111111-2222-4333-8444-555555555555";
const SOUMISSION = "aaaaaaaa-2222-4333-8444-555555555555";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string) => v }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamMemberDemande: { findUnique: m.ligne, updateMany: m.maj },
    submission: { findUnique: m.soumission },
    apporteurReseau: { findUnique: m.apporteur },
  },
}));
vi.mock("@/features/apporteurs-reseau/envois", () => ({ envoyer: m.envoyer }));
vi.mock("@/server/queue/queues", () => ({ emailsQueue: null, enqueueEmail: m.enfiler }));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { appelReception: "equipe.appel_reception" },
  interrupteurEquipeActif: m.actif,
}));

import { emettreDelaiFini } from "../emetteurs-appel";
import { apresEssai } from "../messages-gestes-appel";

const ligne = (surcharge: Record<string, unknown>) => ({
  id: ID,
  submissionId: SOUMISSION,
  apporteurId: ID,
  regime: "appel_v4",
  appelEtat: "echue",
  appelJusquAt: new Date(),
  appelPrisAt: new Date(),
  gardeJusquAt: new Date(),
  repriseAt: new Date(),
  affectation: null,
  c2DemandeAt: null,
  c2EnvoyeAt: null,
  ...surcharge,
});

beforeEach(() => {
  for (const f of Object.values(m)) f.mockReset();
  m.envoyer.mockResolvedValue("envoye");
  m.soumission.mockResolvedValue({ companyName: "Atelier Démo", contactEmail: "c@exemple.test" });
  m.apporteur.mockResolvedValue({ email: "a@exemple.test", prenom: "Dominique" });
  m.maj.mockResolvedValue({ count: 1 });
  m.enfiler.mockResolvedValue({ id: "job" });
});

describe("e-mail « délai fini »", () => {
  it("reprise ET échue : un e-mail", async () => {
    m.ligne.mockResolvedValue(ligne({}));
    await emettreDelaiFini(ID);
    expect(m.envoyer).toHaveBeenCalledTimes(1);
  });

  it("reprise mais état « essai » : ignoré, aucun envoi", async () => {
    m.ligne.mockResolvedValue(ligne({ appelEtat: "essai" }));
    expect(await emettreDelaiFini(ID)).toBe("ignore");
    expect(m.envoyer).not.toHaveBeenCalled();
  });

  it("échue mais jamais reprise : ignoré, aucun envoi", async () => {
    m.ligne.mockResolvedValue(ligne({ repriseAt: null }));
    expect(await emettreDelaiFini(ID)).toBe("ignore");
    expect(m.envoyer).not.toHaveBeenCalled();
  });
});

describe("essai noté : interrupteur éteint juste après la transaction", () => {
  const entree = (messageReserveAt: Date | null) => ({
    demandeId: ID,
    apporteurId: ID,
    submissionId: SOUMISSION,
    numero: 1,
    limite: new Date(Date.now() + 3_600_000),
    maintenant: new Date(),
    messageReserveAt,
  });

  it("réservation posée : le message part quand même, sans rappel ni information", async () => {
    m.actif.mockResolvedValue(false);
    const reserve = new Date();
    m.ligne.mockResolvedValue(ligne({ appelEtat: "essai", repriseAt: null, c2DemandeAt: reserve }));
    await apresEssai(entree(reserve));
    expect(m.enfiler).toHaveBeenCalledTimes(1);
    expect(m.envoyer).not.toHaveBeenCalled();
  });

  it("aucune réservation : rien ne part", async () => {
    m.actif.mockResolvedValue(false);
    await apresEssai(entree(null));
    expect(m.enfiler).not.toHaveBeenCalled();
    expect(m.envoyer).not.toHaveBeenCalled();
  });
});
