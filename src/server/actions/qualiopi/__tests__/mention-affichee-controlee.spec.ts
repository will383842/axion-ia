/**
 * Une signature scelle la version de la mention : elle doit être celle que la personne a LUE.
 *
 * Chaque parcours dont l'écran affiche la mention reçoit donc la version affichée. Page restée
 * ouverte pendant une mise en ligne (version ancienne) ou page d'avant ce contrôle (version
 * absente) : refus `mention_perimee`, rien n'est écrit, et le message dit de recharger.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    documentGenere: { findUnique: vi.fn() },
    trainingSession: { findUnique: vi.fn() },
  },
}));
vi.mock("@/server/formateur/guard", () => ({ requireFormateurAction: vi.fn() }));
vi.mock("@/server/actions/qualiopi/_guards", () => ({
  requireAdminWrite: vi.fn(),
  logQualiopiActivity: vi.fn(),
}));
vi.mock("@/server/qualiopi/documents/signature/document-signature-service", () => ({
  signerDocument: vi.fn(),
}));
vi.mock("@/server/qualiopi/documents/signature/apres-signature", () => ({
  apresSignature: vi.fn(),
}));
vi.mock("@/server/qualiopi/formateurs-independants/lettre-mission-perimee", () => ({
  objectionLettreMissionPerimee: vi.fn(async () => null),
}));
vi.mock("@/server/qualiopi/emargement/signature-service", () => ({ signerCreneau: vi.fn() }));
vi.mock("@/server/qualiopi/emargement/contresignature-service", () => ({
  contresignerDemiJournee: vi.fn(),
}));
vi.mock("@/server/qualiopi/emargement/token-service", () => ({ verifierToken: vi.fn() }));
vi.mock("@/server/qualiopi/sessions/verrou-dossier-garde", () => ({
  assertDossierOuvert: vi.fn(async () => ({ ok: true })),
}));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: vi.fn(async () => ({ allowed: true })) }));
vi.mock("next/headers", () => ({ headers: vi.fn(async () => new Headers()) }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));

import { prisma } from "@/lib/prisma";
import { requireFormateurAction } from "@/server/formateur/guard";
import { logQualiopiActivity, requireAdminWrite } from "@/server/actions/qualiopi/_guards";
import { signerDocument } from "@/server/qualiopi/documents/signature/document-signature-service";
import { apresSignature } from "@/server/qualiopi/documents/signature/apres-signature";
import { signerCreneau } from "@/server/qualiopi/emargement/signature-service";
import { contresignerDemiJournee } from "@/server/qualiopi/emargement/contresignature-service";
import { verifierToken } from "@/server/qualiopi/emargement/token-service";
import {
  contresignerLettreMissionAction,
  signerLettreMissionFormateurAction,
} from "../lettre-mission-signature";
import {
  signerReleveFormateurAction,
  viserReleveResponsablePedagogiqueAction,
} from "../releve-signature";
import {
  signerContratTravailEmployeurAction,
  signerContratTravailFormateurAction,
} from "../contrat-travail-signature";
import { contresignerDemiJourneeAction, signerPourStagiaireAction } from "../emargement-formateur";
import { signerDepuisPortailAction } from "../emargement-public";

type Mock = ReturnType<typeof vi.fn>;
const m = (f: unknown) => f as Mock;

const ID = "11111111-1111-4111-8111-111111111111";
const TRAINER = "33333333-3333-4333-8333-333333333333";
const PIECE = { documentGenereId: ID, methode: "confirmation_accessible" as const };
const NOM = { methode: "confirmation_accessible" as const, nomConfirme: "Noa Essai" };

/** `undefined` = la page n'envoie rien : c'est celle d'avant ce contrôle. */
type Version = string | undefined;
const avec = (v: Version) => (v === undefined ? {} : { mentionVersionAffichee: v });

interface Parcours {
  nom: string;
  /** Type de la pièce lue en base, pour les parcours de pièce. */
  type?: string;
  appel: (v: Version) => Promise<{ ok: boolean }>;
  service: unknown;
  /** Écrites en dur : la constante ne s'approuve pas elle-même. */
  aJour: string;
  perimees: string[];
}

const PARCOURS: Parcours[] = [
  {
    nom: "lettre de mission, formateur",
    type: "lettre_mission",
    appel: (v) => signerLettreMissionFormateurAction({ ...PIECE, ...avec(v) }),
    service: signerDocument,
    aJour: "doc-v4",
    perimees: ["doc-v3", "devis-v1"],
  },
  {
    nom: "lettre de mission, organisme",
    type: "lettre_mission",
    appel: (v) => contresignerLettreMissionAction({ ...PIECE, ...avec(v) }),
    service: signerDocument,
    aJour: "doc-v4",
    perimees: ["doc-v3"],
  },
  {
    nom: "relevé de connexion, formateur",
    type: "releve_connexion",
    appel: (v) => signerReleveFormateurAction({ ...PIECE, ...avec(v) }),
    service: signerDocument,
    aJour: "doc-v4",
    perimees: ["doc-v3"],
  },
  {
    nom: "relevé de connexion, visa",
    type: "releve_connexion",
    appel: (v) => viserReleveResponsablePedagogiqueAction({ ...PIECE, ...avec(v) }),
    service: signerDocument,
    aJour: "doc-v4",
    perimees: ["doc-v3"],
  },
  {
    nom: "contrat de travail, salarié",
    type: "contrat_travail",
    appel: (v) => signerContratTravailFormateurAction({ ...PIECE, ...avec(v) }),
    service: signerDocument,
    aJour: "doc-v4",
    perimees: ["doc-v3"],
  },
  {
    nom: "contrat de travail, employeur",
    type: "contrat_travail",
    appel: (v) => signerContratTravailEmployeurAction({ ...PIECE, ...avec(v) }),
    service: signerDocument,
    aJour: "doc-v4",
    perimees: ["doc-v3"],
  },
  {
    nom: "émargement, stagiaire sur le poste du formateur",
    appel: (v) => signerPourStagiaireAction({ sessionId: ID, creneauId: ID, ...NOM, ...avec(v) }),
    service: signerCreneau,
    aJour: "v3",
    // « cs-v2 » est à jour, mais c'est le texte du FORMATEUR.
    perimees: ["v2", "cs-v2"],
  },
  {
    nom: "émargement, contresignature du formateur",
    appel: (v) =>
      contresignerDemiJourneeAction({
        sessionId: ID,
        date: "2026-12-23",
        demiJournee: "matin",
        ...NOM,
        ...avec(v),
      }),
    service: contresignerDemiJournee,
    aJour: "cs-v2",
    // « v3 » est à jour, mais c'est le texte du STAGIAIRE.
    perimees: ["cs-v1", "v3"],
  },
  {
    nom: "émargement, portail du stagiaire",
    appel: (v) => signerDepuisPortailAction({ token: "jeton", creneauId: ID, ...NOM, ...avec(v) }),
    service: signerCreneau,
    aJour: "v3",
    perimees: ["v2", "cs-v2"],
  },
];

beforeEach(() => {
  vi.clearAllMocks();
  m(requireFormateurAction).mockResolvedValue({ trainerId: TRAINER });
  m(requireAdminWrite).mockResolvedValue({ userId: ID, role: "super_admin" });
  m(prisma.trainingSession.findUnique).mockResolvedValue({
    formateurPrincipalId: TRAINER,
    coFormateurs: [],
    sessionFormateurs: [],
  });
  m(signerDocument).mockResolvedValue({
    ok: true,
    signatureId: "s",
    statutSignature: "partielle",
  });
  m(signerCreneau).mockResolvedValue({ ok: true, signatureId: "s" });
  m(contresignerDemiJournee).mockResolvedValue({ ok: true, contresignatureId: "c" });
  m(verifierToken).mockResolvedValue({ ok: true, enrollmentId: "e", tokenId: "t" });
});

describe.each(PARCOURS)("$nom", ({ type, appel, service, aJour, perimees }) => {
  beforeEach(() => {
    m(prisma.documentGenere.findUnique).mockResolvedValue({
      type,
      numero: "AXI-1",
      sessionId: ID,
      trainerId: TRAINER,
      metadata: {},
    });
  });

  it("version à jour : la signature est posée", async () => {
    expect(await appel(aJour)).toMatchObject({ ok: true });
    expect(service).toHaveBeenCalledTimes(1);
  });

  it.each([...perimees, "", undefined])(
    "version affichée %j : refus, rien n'est écrit",
    async (v) => {
      const res = await appel(v);

      expect(res).toMatchObject({ ok: false, raison: "mention_perimee" });
      // Le message dit quoi faire, et que l'on peut signer ensuite.
      expect((res as unknown as { message: string }).message).toMatch(/Rechargez.*puis signez/);
      for (const ecriture of [
        signerDocument,
        signerCreneau,
        contresignerDemiJournee,
        apresSignature,
        logQualiopiActivity,
      ]) {
        expect(ecriture).not.toHaveBeenCalled();
      }
    },
  );
});
