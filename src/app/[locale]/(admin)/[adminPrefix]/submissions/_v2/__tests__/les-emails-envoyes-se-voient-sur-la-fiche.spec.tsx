/* eslint-disable @typescript-eslint/no-explicit-any -- double de base en mémoire */
/**
 * **LES E-MAILS ENVOYÉS À LA PERSONNE SE LISENT SUR SA FICHE.**
 *
 * La fiche candidat ne montrait qu'un LIEN vers le journal, filtré sur la seule
 * adresse de la candidature. Deux défauts en découlaient :
 *
 *  1. l'e-mail « apporteur-issue-retenu » part sur la clé de la CANDIDATURE et un
 *     courrier de dossier sur celle de l'`ApporteurReseau` : une personne a donc
 *     DEUX adresses connues, et n'en lire qu'une fait disparaître des envois ;
 *  2. un lien ne dit pas s'il y a quelque chose à voir — on clique une fois, puis
 *     plus jamais. Le bloc, lui, compte et montre.
 *
 * Les adresses sont CHIFFRÉES en base (`enc:v1:`) : le test vérifie qu'elles sont
 * déchiffrées AVANT d'être comparées, et qu'aucun chiffré ne part dans le HTML.
 *
 * Trois verrous, dont deux qui manqueraient à un test complaisant : un rôle sans
 * droit ne voit RIEN et ne LIT rien ; un journal injoignable dit « illisible »
 * sans faire tomber la fiche.
 *
 * Aucune adresse réelle : domaine `.test` (RFC 2606).
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import type { ReactElement } from "react";

type Ligne = Record<string, any>;

const bd = vi.hoisted(() => ({
  logs: [] as Ligne[],
  apporteurs: [] as Ligne[],
  dernierAppel: null as any,
  /** Le journal ne répond pas (base injoignable). */
  panneJournal: false,
  role: "admin" as string | null,
}));

const captureException = vi.hoisted(() => vi.fn());

vi.mock("server-only", () => ({}));
// Le chiffrement est simulé : `enc:v1:` préfixe le clair, comme le vrai format.
vi.mock("@/lib/pii-crypto", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/pii-crypto")>()),
  decryptPii: (v: string | null) =>
    typeof v === "string" && v.startsWith("enc:v1:") ? v.slice("enc:v1:".length) : v,
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: {
      findUnique: async ({ where }: any) =>
        bd.apporteurs.find((a) => a.submissionId === where.submissionId) ?? null,
    },
    emailLog: {
      findMany: async (arg: any) => {
        bd.dernierAppel = arg;
        if (bd.panneJournal) throw new Error("journal injoignable");
        const { where, take } = arg;
        return bd.logs
          .filter((l) => where.recipient.in.includes(String(l.recipient).toLowerCase()))
          .filter((l) => !where.template.notIn.includes(l.template))
          .filter((l) =>
            where.OR.some((c: any) =>
              c.entityType === null ? l.entityType === null : l.entityType !== c.entityType.not,
            ),
          )
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
          .slice(0, take);
      },
    },
  },
}));
vi.mock("@/auth", () => ({
  auth: () => Promise.resolve({ user: { id: "admin-1", role: bd.role } }),
}));
vi.mock("@sentry/nextjs", () => ({
  captureException: (...a: unknown[]) => captureException(...a),
}));
vi.mock("@/features/admin-submissions/actions", () => ({
  getSubmissionDetailAction: () => Promise.resolve(soumissionCourante()),
}));
vi.mock("@/server/qualiopi/crm/entrees", () => ({
  findClientById: () => Promise.resolve(null),
  fichesDeLAdresse: () => Promise.resolve([]),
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
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => undefined }),
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  },
}));
// Les blocs voisins ont leurs propres tests : ici, seul le bloc des e-mails
// compte. Ceux qui sont des composants SERVEUR asynchrones DOIVENT être
// remplacés — React ne lève pas sur un enfant asynchrone non résolu, il ne rend
// rien, et toutes les assertions d'absence passeraient au vert.
vi.mock("@/components/admin/contacts/ReplyComposer", () => ({ ReplyComposer: () => null }));
vi.mock("@/components/admin/contacts/ReplyHistory", () => ({ ReplyHistory: () => null }));
vi.mock("@/components/admin/contacts/BlocInvitationApporteur", () => ({
  BlocInvitationApporteur: () => null,
}));
vi.mock("@/components/admin/contacts/RendezVousApporteur", () => ({
  RendezVousApporteur: () => null,
}));
vi.mock("@/components/admin/contacts/AppelsRelanceApporteur", () => ({
  AppelsRelanceApporteur: () => null,
}));
vi.mock("@/components/admin/contacts/ReponsesRecuesApporteur", () => ({
  ReponsesRecuesApporteur: () => null,
}));
vi.mock("@/components/admin/contacts/PiecesJointesMessage", () => ({
  PiecesJointesMessage: () => null,
}));
vi.mock("@/components/admin/contacts/BandeauProchaineEtape", () => ({
  BandeauProchaineEtape: () => null,
}));
vi.mock("@/components/admin/contacts/ApresEchangeApporteur", () => ({
  ApresEchangeApporteur: () => null,
}));
vi.mock("@/components/admin/contacts/GestesApporteur", () => ({ GestesApporteur: () => null }));
vi.mock("@/components/admin/accuse/AccuseReceptionAuto", () => ({ BlocAccuse: () => null }));
vi.mock("../CandidatureCommercialeDetail", () => ({ CandidatureCommercialeDetail: () => null }));
vi.mock("../../[id]/SubmissionUpdateForm", () => ({ SubmissionUpdateForm: () => null }));

import { SubmissionDetailContent } from "../SubmissionDetailContent";

const CANDIDATURE = "camille@exemple.test";
const DOSSIER = "dossier@exemple.test";

/** Détails d'une candidature d'apporteur — la branche qui porte les deux adresses. */
const DETAILS_APPORTEUR = { unifiedType: "recrutement", subType: "candidature-commerciale" };
const DETAILS_MESSAGE = { unifiedType: "audit" };

let detailsCourants: Record<string, unknown> = DETAILS_APPORTEUR;

function soumissionCourante() {
  return {
    id: "sub-1",
    type: "contact",
    status: "new",
    locale: "fr",
    companyName: "Atelier Martin",
    sector: null,
    employeesCount: null,
    address: null,
    contactName: "Camille Martin",
    // Déjà DÉCHIFFRÉE : c'est ce que rend `getSubmissionDetailAction`.
    contactEmail: CANDIDATURE,
    contactPhone: null,
    contactRole: null,
    internalNotes: null,
    assignedTo: null,
    ipAddress: null,
    userAgent: null,
    archivedAt: null,
    submittedAt: new Date("2026-09-19T10:00:00Z"),
    details: detailsCourants,
  };
}

const log = (id: string, minutes: number, extra: Ligne = {}): Ligne => ({
  id,
  entityType: "Submission",
  entityId: "sub-1",
  template: "apporteur-issue-retenu",
  recipient: CANDIDATURE,
  status: "sent",
  bounceType: null,
  createdAt: new Date(Date.UTC(2026, 10, 1, 10, minutes)),
  sentAt: null,
  dueAt: null,
  error: null,
  contenu: { subject: `Objet ${id}`, attachmentNames: [] },
  ...extra,
});

async function afficher(): Promise<void> {
  const el = (await SubmissionDetailContent({
    adminPrefix: "p",
    id: "sub-1",
    backHref: "/fr/p/contacts/messages",
  })) as ReactElement;
  render(el);
}

beforeEach(() => {
  bd.logs = [];
  bd.apporteurs = [];
  bd.dernierAppel = null;
  bd.panneJournal = false;
  bd.role = "admin";
  detailsCourants = DETAILS_APPORTEUR;
  captureException.mockReset();
});
afterEach(cleanup);

describe("fiche candidat — les e-mails envoyés à la personne", () => {
  it("montre les envois des DEUX adresses, déchiffrées (jamais le chiffré dans le HTML)", async () => {
    bd.apporteurs = [{ submissionId: "sub-1", email: `enc:v1:${DOSSIER}` }];
    bd.logs = [
      // L'e-mail de bienvenue part sur la clé de la CANDIDATURE…
      log("bienvenue", 1, { template: "apporteur-issue-retenu" }),
      // …et un courrier de dossier sur celle de l'apporteur, qui n'a PAS la
      // même adresse : n'en lire qu'une ferait disparaître celui-ci.
      log("espace", 2, {
        entityType: "ApporteurReseau",
        entityId: "app-1",
        template: "apporteur-lien-espace",
        recipient: DOSSIER,
      }),
      // Un courrier à quelqu'un d'autre ne doit jamais apparaître.
      log("autre", 3, { recipient: "quelqu-un@exemple.test" }),
    ];

    await afficher();

    expect(screen.getByRole("heading", { name: "E-mails envoyés (2)" })).toBeTruthy();
    expect(screen.getByText("Objet bienvenue")).toBeTruthy();
    expect(screen.getByText("Objet espace")).toBeTruthy();
    expect(screen.queryByText("Objet autre")).toBeNull();
    // Les adresses lues sont DITES, et déchiffrées.
    expect(screen.getByText(`E-mails adressés à : ${CANDIDATURE}, ${DOSSIER}`)).toBeTruthy();
    expect(document.body.innerHTML).not.toContain("enc:v1:");
    // La lecture a bien porté les deux adresses — c'est tout l'objet du bloc.
    expect(bd.dernierAppel.where.recipient.in).toEqual([CANDIDATURE, DOSSIER]);
  });

  it("un message ordinaire (sans dossier apporteur) montre aussi ses envois", async () => {
    detailsCourants = DETAILS_MESSAGE;
    bd.logs = [log("accuse", 1, { template: "contact-accuse-reception" })];

    await afficher();

    expect(screen.getByRole("heading", { name: "E-mails envoyés (1)" })).toBeTruthy();
    expect(screen.getByText("Objet accuse")).toBeTruthy();
    expect(bd.dernierAppel.where.recipient.in).toEqual([CANDIDATURE]);
  });

  it("un rôle sans droit ne voit rien — et ne lit rien", async () => {
    bd.role = "editor";
    bd.logs = [log("bienvenue", 1)];

    await afficher();

    expect(screen.queryByRole("heading", { name: /E-mails envoyés/ })).toBeNull();
    expect(screen.queryByText("Objet bienvenue")).toBeNull();
    // Le verrou n'est pas seulement d'affichage : le journal n'est pas interrogé.
    expect(bd.dernierAppel).toBeNull();
    // Témoin : la fiche est bien rendue (sans lui, « tout casser » passerait au vert).
    expect(screen.getByRole("heading", { name: "Contact" })).toBeTruthy();
  });

  it("journal injoignable : le bloc dit « illisible », la fiche s'affiche quand même", async () => {
    bd.panneJournal = true;

    await afficher();

    expect(screen.getByText(/Le journal des e-mails est illisible/)).toBeTruthy();
    expect(screen.queryByText(/Aucun e-mail envoyé/)).toBeNull();
    expect(captureException).toHaveBeenCalled();
    // Témoin : la panne d'un bloc accessoire ne fait pas tomber la fiche.
    expect(screen.getByRole("heading", { name: "Contact" })).toBeTruthy();
  });
});
