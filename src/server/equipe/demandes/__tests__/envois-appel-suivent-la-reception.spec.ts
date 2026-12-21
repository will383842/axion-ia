/**
 * @vitest-environment node
 *
 * Les envois du régime appel suivent UNE règle (`emissionAppelPermise`) : réception en service (`equipe.garde_demandes`
 * ET `equipe.appel_reception`) OU offre réellement posée sur la demande. Réception éteinte et aucune offre posée :
 * le courrier « attribuée » et le rattrapage ne partent pas ; une offre déjà posée garde son courrier.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  etats: {} as Record<string, boolean>,
  /** État d'appel de la demande : « option » = une offre est réellement posée. */
  appelEtat: null as string | null,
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
  lireValeur: (v: { actif?: boolean }) => ({ actif: v.actif === true }),
}));
vi.mock("@/features/apporteurs-reseau/envois", () => ({
  envoyer: (...a: unknown[]) => h.envoyer(...a),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    // Lecture des interrupteurs sans cache, dans la base (`receptionAppelEnService`).
    siteSetting: {
      findUnique: async ({ where }: { where: { key: string } }) => {
        h.lu.push(where.key);
        return h.etats[where.key] === true
          ? { value: { actif: true, depuis: "2026-12-01" } }
          : null;
      },
    },
    teamMemberDemande: {
      findUnique: async () => ({
        id: "d1",
        regime: "appel_v4",
        submissionId: "s1",
        apporteurId: "a1",
        appelJusquAt: null,
        gardeJusquAt: null,
        appelEtat: h.appelEtat,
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
  h.appelEtat = null;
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
  it("réception éteinte mais offre déjà posée : le courrier part", async () => {
    h.etats = { "equipe.garde_demandes": true };
    h.appelEtat = "option";
    await emettreAttribuee(DEMANDE, APPORTEUR);
    expect(h.envoyer).toHaveBeenCalledTimes(1);
  });
  it("réception allumée : le courrier part", async () => {
    h.etats = { "equipe.garde_demandes": true, "equipe.appel_reception": true };
    await emettreAttribuee(DEMANDE, APPORTEUR);
    expect(h.envoyer).toHaveBeenCalledTimes(1);
  });
});

describe("rattrapage des courriers d'appel", () => {
  /** Une base où la réception est éteinte et où l'unique demande candidate ne porte aucune offre ; le reste est vide. */
  function baseSansOffre(trace: string[]) {
    const vide = {
      findMany: async () => [],
      findFirst: async () => null,
      findUnique: async () => null,
      count: async () => 0,
    };
    const lecture: Record<string, unknown> = {
      siteSetting: {
        findUnique: async ({ where }: { where: { key: string } }) =>
          where.key === "equipe.garde_demandes"
            ? { value: { actif: true, depuis: "2026-12-01" } }
            : null,
      },
      teamMemberDemande: {
        ...vide,
        findMany: async (a: { cursor?: unknown }) =>
          a.cursor
            ? []
            : [{ id: DEMANDE, siren: null, appelEtat: null, gardeJusquAt: null, repriseAt: null }],
      },
    };
    return new Proxy(lecture, {
      get(cible, cle: string) {
        if (cle === "$transaction") {
          return async () => {
            trace.push("transaction");
            throw new Error("aucune transaction attendue");
          };
        }
        return cible[cle] ?? vide;
      },
    }) as never;
  }
  it("réception éteinte et aucune offre posée : le passage ne traite rien (aucune transaction, aucun courrier)", async () => {
    h.etats = { "equipe.garde_demandes": true };
    const trace: string[] = [];
    const r = await passerRattrapageEmailsAppel(new Date(), baseSansOffre(trace));
    expect(r).toMatchObject({ rattrapes: 0, abandons: 0, alertes: 0, echecs: [] });
    expect(trace).toEqual([]);
    expect(h.envoyer).not.toHaveBeenCalled();
  });
});
