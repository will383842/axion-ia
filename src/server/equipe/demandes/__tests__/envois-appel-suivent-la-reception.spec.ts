/**
 * @vitest-environment node
 *
 * Les envois du régime appel suivent TOUS l'interrupteur de réception (`equipe.appel_reception`) : le rattrapage des
 * courriers et le courrier « attribuée » ne partent pas quand il est éteint.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  etats: {} as Record<string, boolean>,
  envoyer: vi.fn(),
  lu: [] as string[],
}));

vi.mock("server-only", () => ({}));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { gardeDemandes: "equipe.garde_demandes", appelReception: "equipe.appel_reception" },
  interrupteurEquipeActif: async (cle: string) => {
    h.lu.push(cle);
    return h.etats[cle] === true;
  },
}));
vi.mock("@/features/apporteurs-reseau/envois", () => ({
  envoyer: (...a: unknown[]) => h.envoyer(...a),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamMemberDemande: {
      findUnique: async () => ({
        id: "d1",
        regime: "appel_v4",
        submissionId: "s1",
        apporteurId: "a1",
        appelJusquAt: null,
        gardeJusquAt: null,
      }),
    },
    apporteurReseau: { findUnique: async () => ({ email: "x@example.invalid" }) },
    submission: { findUnique: async () => ({ companyName: "Atelier Démo" }) },
  },
}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string) => v }));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: vi.fn() }));
vi.mock("@/features/apporteurs-reseau/alerte-telegram", () => ({ alerterUrgent: vi.fn() }));

import { emettreAttribuee } from "../emetteurs-appel";
import { passerRattrapageEmailsAppel } from "../rattrapage-emails-appel";

const DEMANDE = "22222222-2222-4222-8222-222222222222";
const APPORTEUR = "11111111-1111-4111-8111-111111111111";

beforeEach(() => {
  h.etats = {};
  h.lu = [];
  h.envoyer.mockReset();
  h.envoyer.mockResolvedValue({ etat: "envoye" });
});

describe("courrier « attribuée »", () => {
  it("réception éteinte : rien ne part", async () => {
    h.etats = { "equipe.garde_demandes": true };
    expect(await emettreAttribuee(DEMANDE, APPORTEUR)).toBe("ignore");
    expect(h.envoyer).not.toHaveBeenCalled();
    expect(h.lu).toContain("equipe.appel_reception");
  });
  it("réception allumée : le courrier part", async () => {
    h.etats = { "equipe.appel_reception": true };
    await emettreAttribuee(DEMANDE, APPORTEUR);
    expect(h.envoyer).toHaveBeenCalledTimes(1);
  });
});

describe("rattrapage des courriers d'appel", () => {
  const dbQuiNeDoitPasEtreLue = new Proxy(
    {},
    {
      get() {
        throw new Error("la base ne doit pas être lue");
      },
    },
  ) as never;
  it("réception éteinte (même avec l'offre de priorité allumée) : le passage sort sans rien lire", async () => {
    h.etats = { "equipe.garde_demandes": true };
    const r = await passerRattrapageEmailsAppel(new Date(), dbQuiNeDoitPasEtreLue);
    expect(r).toMatchObject({ rattrapes: 0, abandons: 0, alertes: 0, echecs: [] });
  });
});
