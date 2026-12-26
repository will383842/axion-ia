/**
 * Sur la fiche d'un apporteur, aucun geste de CLIENT.
 *
 * La fiche d'un message est partagée par tous les canaux. Elle proposait donc,
 * sur un apporteur d'affaires, « Convertir en client » (ou « Créer le devis »
 * quand l'adresse était déjà connue) et une carte « Identité société » vide :
 * trois invitations à traiter comme un prospect quelqu'un qui recommande
 * Axion-IA. Au mieux du bruit ; au pire une fiche client créée pour un
 * apporteur, et un devis qui n'a aucun sens.
 *
 * Le test vérifie les DEUX sens : absents pour un apporteur, présents pour une
 * demande client. Sans le second, supprimer ces boutons partout passerait au
 * vert.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import type { ReactElement } from "react";

const getSubmissionDetailAction = vi.fn();
const findClientByEmail = vi.fn();
const findClientById = vi.fn();
const fichesDeLAdresse = vi.fn();

// Un rôle d'écriture : les gestes de classement ne se montrent qu'à lui.
vi.mock("@/auth", () => ({
  auth: () => Promise.resolve({ user: { id: "admin-1", role: "editor" } }),
}));
vi.mock("@/features/admin-submissions/actions", () => ({
  getSubmissionDetailAction: (...a: unknown[]) => getSubmissionDetailAction(...a),
}));
vi.mock("@/server/qualiopi/crm/entrees", () => ({
  findClientByEmail: (...a: unknown[]) => findClientByEmail(...a),
  findClientById: (...a: unknown[]) => findClientById(...a),
  fichesDeLAdresse: (...a: unknown[]) => fichesDeLAdresse(...a),
}));
vi.mock("@/features/personne/fiche-personne", () => ({
  lireFichePersonne: () => Promise.resolve({ traces: [{}] }),
}));
vi.mock("@/features/admin-submissions/reads", () => ({
  lireStatutDernierEnvoi: () => Promise.resolve(null),
}));
vi.mock("../GestesClassement", () => ({
  GestesClassement: () => <div>gestes-classement</div>,
}));
vi.mock("@/features/admin-submissions/accuse-reception", () => ({
  lireAccuseMessage: () => Promise.resolve(null),
}));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => undefined }),
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  },
}));
// Les blocs voisins ont leurs propres tests ; ici seuls les gestes comptent.
vi.mock("@/components/admin/contacts/ReplyComposer", () => ({ ReplyComposer: () => null }));
vi.mock("@/components/admin/contacts/ReplyHistory", () => ({ ReplyHistory: () => null }));
vi.mock("@/components/admin/contacts/BlocInvitationApporteur", () => ({
  BlocInvitationApporteur: () => <p>bloc-invitation</p>,
}));
// 🔑 DEUX VOISINS, DEUX CAUSES DIFFERENTES, UN SEUL SYMPTOME — et les deux ont
// casse ce fichier le meme jour.
//
// Le bloc des echanges reserves lit `calendly_events` : composant SERVEUR
// asynchrone. React ne leve pas sur un enfant asynchrone non resolu, il ne rend
// RIEN — la fiche devient un ecran blanc, et les assertions d'ABSENCE passent
// toutes. Seul le temoin rougit.
vi.mock("@/components/admin/contacts/RendezVousApporteur", () => ({
  RendezVousApporteur: () => null,
}));
vi.mock("@/components/admin/contacts/AppelsRelanceApporteur", () => ({
  AppelsRelanceApporteur: () => null,
}));
// Même cause, troisième voisin (2026-09-27) : les réponses reçues par e-mail
// sont lues par un composant SERVEUR asynchrone.
vi.mock("@/components/admin/contacts/ReponsesRecuesApporteur", () => ({
  ReponsesRecuesApporteur: () => null,
}));
// Quatrième voisin (2026-10-15) : les pièces jointes du formulaire de contact,
// lues par un composant SERVEUR asynchrone. Leurs tests vivent à côté de la route.
vi.mock("@/components/admin/contacts/PiecesJointesMessage", () => ({
  PiecesJointesMessage: () => null,
}));
// Cinquième voisin (2026-11-27) : le bandeau « Prochaine étape », composant SERVEUR asynchrone
// (même cause). Ses règles ont leur test : `prochaine-etape-apporteur.spec.ts`.
vi.mock("@/components/admin/contacts/BandeauProchaineEtape", () => ({
  BandeauProchaineEtape: () => null,
}));
// Les gestes de la fiche, eux, sont un composant CLIENT : ils appellent
// `useRouter`, que ce fichier ne fournit pas (son mock de `next/navigation` ne
// porte que `notFound` et `redirect`). Leurs tests vivent a cote d'eux.
vi.mock("@/components/admin/contacts/ApresEchangeApporteur", () => ({
  ApresEchangeApporteur: () => null,
}));
vi.mock("@/components/admin/contacts/GestesApporteur", () => ({
  GestesApporteur: () => null,
}));
vi.mock("@/components/admin/accuse/AccuseReceptionAuto", () => ({ BlocAccuse: () => null }));
vi.mock("../CandidatureCommercialeDetail", () => ({ CandidatureCommercialeDetail: () => null }));
// Le fil des échanges (lot L5b) lit la base : ce test ne regarde pas le fil.
vi.mock("@/features/echanges/fil-conversation", () => ({
  lireFilConversation: async () => ({ entrees: [], enPanne: [] }),
  filAReponseRecue: () => false,
}));
vi.mock("../../[id]/SubmissionUpdateForm", () => ({ SubmissionUpdateForm: () => null }));

import { SubmissionDetailContent } from "../SubmissionDetailContent";

function soumission(details: Record<string, unknown>, extra: Record<string, unknown> = {}) {
  return {
    ficheClientId: null,
    ...extra,
    id: "sub-1",
    type: "contact",
    status: "new",
    replyCount: 0,
    archivedAt: null,
    deletedAt: null,
    locale: "fr",
    companyName: "Atelier Martin",
    sector: "industrie",
    employeesCount: "10-49",
    address: null,
    contactName: "Camille Martin",
    contactEmail: "camille@exemple.invalid",
    contactPhone: null,
    contactRole: null,
    internalNotes: null,
    assignedTo: null,
    ipAddress: null,
    userAgent: null,
    submittedAt: new Date("2026-09-19T10:00:00Z"),
    details,
  };
}

async function afficher(): Promise<void> {
  const el = (await SubmissionDetailContent({
    adminPrefix: "p",
    id: "sub-1",
    backHref: "/fr/p/contacts/messages",
  })) as ReactElement;
  render(el);
}

const GESTES_CLIENT = ["Convertir en client", /Créer le devis/, "Identité société"] as const;

beforeEach(() => {
  getSubmissionDetailAction.mockReset();
  findClientByEmail.mockReset();
  findClientById.mockReset();
  fichesDeLAdresse.mockReset();
  findClientById.mockResolvedValue(null);
  fichesDeLAdresse.mockResolvedValue([]);
});
afterEach(cleanup);

describe("fiche d'un message — gestes clients", () => {
  it("un apporteur : ni « Convertir en client », ni « Créer le devis », ni « Identité société »", async () => {
    getSubmissionDetailAction.mockResolvedValue(
      soumission({ unifiedType: "recrutement", subType: "candidature-commerciale" }),
    );
    // Même quand l'adresse est déjà celle d'un client : le devis ne doit pas
    // apparaître pour autant.
    findClientByEmail.mockResolvedValue({ id: "cli-1", raisonSociale: "Atelier Martin" });

    await afficher();

    for (const geste of GESTES_CLIENT) {
      expect(screen.queryByText(geste), String(geste)).toBeNull();
    }
    // Ni badge de statut ni gestes de message : la fiche apporteur a les siens.
    expect(screen.queryByText("À traiter")).toBeNull();
    expect(screen.queryByText("gestes-classement")).toBeNull();
    // Témoin : la fiche est bien rendue, avec le bloc propre aux apporteurs.
    expect(screen.getByText("bloc-invitation")).toBeTruthy();
  });

  it("une demande client sans fiche : plus de « Convertir en client », mais « Fiche de la personne »", async () => {
    getSubmissionDetailAction.mockResolvedValue(soumission({ unifiedType: "audit" }));

    await afficher();

    expect(screen.queryByText("Convertir en client")).toBeNull();
    expect(screen.getByText("Identité société")).toBeTruthy();
    expect(screen.queryByText("bloc-invitation")).toBeNull();
    expect(screen.getByText(/Fiche de la personne/)).toBeTruthy();
    // Un seul badge de statut, et les gestes pour classer.
    expect(screen.getAllByText("À traiter")).toHaveLength(1);
    expect(screen.getByText("gestes-classement")).toBeTruthy();
  });

  it("une fiche prospect : pastille « Prospect », jamais « Client », et la phrase d'explication", async () => {
    getSubmissionDetailAction.mockResolvedValue(
      soumission({ unifiedType: "audit" }, { ficheClientId: "cli-1" }),
    );
    findClientById.mockResolvedValue({
      id: "cli-1",
      numero: "N1",
      raisonSociale: "Atelier Martin",
      statut: "prospect",
    });

    await afficher();

    expect(screen.getByText("Prospect")).toBeTruthy();
    expect(screen.queryByText("Client")).toBeNull();
    expect(
      screen.getByText(/Devient client automatiquement quand un devis est accepté/),
    ).toBeTruthy();
    expect(screen.getByText(/Créer le devis/)).toBeTruthy();
  });

  it("la fiche liée passe avant l'adresse : l'adresse n'est même pas cherchée", async () => {
    getSubmissionDetailAction.mockResolvedValue(
      soumission({ unifiedType: "audit" }, { ficheClientId: "cli-1" }),
    );
    findClientById.mockResolvedValue({
      id: "cli-1",
      numero: "N1",
      raisonSociale: "Atelier Martin",
      statut: "client_actif",
    });

    await afficher();

    expect(fichesDeLAdresse).not.toHaveBeenCalled();
    expect(screen.getByText("Client")).toBeTruthy();
  });

  it("sans lien, une seule fiche à cette adresse : on la retrouve par l'adresse", async () => {
    getSubmissionDetailAction.mockResolvedValue(soumission({ unifiedType: "audit" }));
    fichesDeLAdresse.mockResolvedValue([
      { id: "cli-1", numero: "N1", raisonSociale: "Atelier Martin", statut: "devis_envoye" },
    ]);

    await afficher();

    expect(screen.getByText("Devis envoyé")).toBeTruthy();
    expect(screen.getByText(/Créer le devis/)).toBeTruthy();
  });

  it("plusieurs fiches à cette adresse : « à trancher », aucun devis proposé", async () => {
    getSubmissionDetailAction.mockResolvedValue(soumission({ unifiedType: "audit" }));
    fichesDeLAdresse.mockResolvedValue([
      { id: "a", numero: "N1", raisonSociale: "A", statut: "prospect" },
      { id: "b", numero: "N2", raisonSociale: "B", statut: "client_actif" },
    ]);

    await afficher();

    expect(screen.getByText(/à trancher/i)).toBeTruthy();
    expect(screen.queryByText(/Créer le devis/)).toBeNull();
  });

  it("le bloc de suivi s'appelle « Suivi », plus « Workflow admin »", async () => {
    getSubmissionDetailAction.mockResolvedValue(soumission({ unifiedType: "audit" }));
    findClientByEmail.mockResolvedValue(null);

    await afficher();

    expect(screen.getByRole("heading", { name: "Suivi" })).toBeTruthy();
    expect(screen.queryByText("Workflow admin")).toBeNull();
  });
});
