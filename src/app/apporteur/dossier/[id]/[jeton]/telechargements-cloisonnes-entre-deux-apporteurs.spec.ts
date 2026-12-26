/**
 * @vitest-environment node
 */
// Téléchargements de l'espace avec DEUX apporteurs : le contrôle du lien est le VRAI (jetons signés), la fausse
// base applique le `where`. L'identifiant de B avec le jeton de A : 404, aucune donnée de B.
import { beforeEach, describe, expect, it, vi } from "vitest";

import { fausseBase } from "../../../../../../tests/helpers/fausse-base";

const h = vi.hoisted(() => ({ tables: {} as Record<string, Record<string, unknown>[]> }));
vi.mock("server-only", () => ({}));
// Aucun Redis ici : la file n'est pas ouverte.
vi.hoisted(() => void (process.env.BULLMQ_DISABLED = "true"));
vi.mock("@/lib/prisma", () => ({ prisma: fausseBase(() => h.tables) }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: async () => ({ allowed: true }) }));
vi.mock("@/lib/client-ip", () => ({ getClientIp: async () => "203.0.113.9" }));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-espace", () => ({
  challengesEspaceActifs: () => true,
}));
vi.mock("@/features/apporteurs-reseau/challenge-donnees", () => ({
  lireAfficheChallenge: async () => ({
    id: "44444444-4444-4444-8444-444444444444",
    titre: "Challenge de test",
    produit: "journee-ia",
    seuil: 10,
    primeHtCents: 200000,
    debutLe: "2026-12-01",
    finLe: "2026-12-31",
    paiementJusquAu: "2027-03-31",
    affiche: null,
  }),
}));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { accesDemandesContact: "equipe.acces_demandes_contact" },
  interrupteurEquipeActif: async () => true,
}));

vi.mock("@/server/rgpd/ecarter-au-lieu-d-effacer", () => ({
  ecarterPourDemandeEffacement: vi.fn(),
}));

import { jetonDossier } from "@/features/apporteurs-reseau/jeton";

import { GET as affiche } from "./challenge/affiche/[challengeId]/route";
import { GET as charte } from "./charte/route";
import { GET as demandes } from "./ma-page/demandes-contact/export/route";

const ID_A = "11111111-1111-4111-8111-111111111111";
const ID_B = "22222222-2222-4222-8222-222222222222";
const le = new Date("2026-12-01T10:00:00Z");

const apporteur = (id: string) => ({
  id,
  versionLien: 1,
  statut: "signe",
  prenom: "prenom-fictif",
  nom: "nom-fictif",
  email: "personne@exemple.invalid",
  signeParApporteurAt: le,
  creeAt: le,
  pieces: [],
});
const demande = (apporteurId: string, lettre: string) => ({
  apporteurId,
  submissionId: `demande-${lettre}`,
  creeAt: le,
  transmiseAt: le,
  informe: "avec_coordonnees",
  rappelSouhaite: true,
});
const client = (lettre: string) => ({
  id: `demande-${lettre}`,
  companyName: `Entreprise CLIENT-${lettre}`,
  contactEmail: `client-${lettre}@exemple.invalid`,
  details: {},
});

beforeEach(() => {
  h.tables = {
    apporteurReseau: [apporteur(ID_A), apporteur(ID_B)],
    teamMemberDemande: [demande(ID_A, "A"), demande(ID_B, "B")],
    submission: [client("A"), client("B")],
  };
});

const jetonA = jetonDossier(ID_A, 1)!;
const jetonB = jetonDossier(ID_B, 1)!;
const appel = (get: typeof demandes | typeof charte | typeof affiche, id: string, jeton: string) =>
  get(new Request("https://exemple.invalid/"), {
    params: Promise.resolve({ id, jeton, challengeId: "44444444-4444-4444-8444-444444444444" }),
  });

describe("téléchargements de l'espace : le jeton de l'un n'ouvre pas le dossier de l'autre", () => {
  it.each([
    ["charte", charte],
    ["affiche", affiche],
    ["demandes de contact", demandes],
  ] as const)("%s : servi avec son propre jeton, 404 avec celui d'autrui", async (_n, get) => {
    expect((await appel(get, ID_A, jetonA)).status).toBe(200);
    expect((await appel(get, ID_B, jetonB)).status).toBe(200);
    for (const [id, jeton] of [
      [ID_B, jetonA],
      [ID_A, jetonB],
    ] as const) {
      const refus = await appel(get, id, jeton);
      expect(refus.status).toBe(404);
      expect(await refus.text()).not.toMatch(/CLIENT-|client-/);
    }
  });

  it.each([
    [ID_A, jetonA, "A", "B"],
    [ID_B, jetonB, "B", "A"],
  ])("export des demandes de %s : ses clients, aucun de l'autre", async (id, jeton, moi, lui) => {
    const texte = await (await appel(demandes, id, jeton)).text();
    expect(texte).toContain(`Entreprise CLIENT-${moi}`);
    expect(texte).not.toMatch(new RegExp(`CLIENT-${lui}|client-${lui}`));
  });
});
