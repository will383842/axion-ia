/**
 * Page « Entreprises présentées » : chaque carte porte les e-mails envoyés à
 * l'entreprise — ceux rattachés à SA présentation et adressés au contact de
 * l'entreprise (adresse déchiffrée). Réservé aux administrateurs, et jamais
 * fatal : un journal illisible se dit dans le bloc, la page reste consultable.
 *
 * VRAIE page, VRAIE `gardePage`, VRAI lecteur du journal (`lireEmailsDesEntites`) :
 * seuls la session, la base et les composants d'action sont doublés.
 *
 * Aucune adresse réelle : domaine `.test` (RFC 2606).
 */

/* eslint-disable @typescript-eslint/no-explicit-any -- double de base en mémoire */
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const PRESENTATION = "11111111-2222-4333-8444-555555555555";
const CONTACT = "contact@entreprise.test";
const AUTRE_PERSONNE = "apporteur@exemple.test";
const LOG = "eeeeeeee-1111-4222-8333-444455556666";

const bd = vi.hoisted(() => ({
  session: null as unknown,
  logs: [] as any[],
  panne: false,
}));

vi.mock("@/features/apporteurs-reseau/completer/actions", () => ({}));
vi.mock("@/auth", () => ({ auth: () => Promise.resolve(bd.session) }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  },
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

// Le journal : une seule table suffit, et c'est la vraie lecture qui l'interroge.
vi.mock("@/lib/prisma", () => ({
  prisma: {
    emailLog: {
      findMany: async (arg: any) => {
        if (bd.panne) throw new Error("base absente");
        const { where } = arg;
        return bd.logs
          .filter((l) => l.entityType === where.entityType)
          .filter((l) => where.entityId.in.includes(l.entityId))
          .filter((l) => where.recipient.in.includes(String(l.recipient).toLowerCase()))
          .filter((l) => !where.template.notIn.includes(l.template));
      },
    },
  },
}));

const presentation = {
  id: PRESENTATION,
  apporteurId: "app-1",
  apporteur: "Camille Durand",
  siren: "123456789",
  denomination: "Entreprise Test",
  personneNom: "Claire Martin",
  personneFonction: null,
  personneEmail: CONTACT,
  personneTelephone: null,
  besoin: null,
  dateEchange: null,
  recueAt: new Date("2026-11-01T09:00:00Z"),
  statut: "reservee",
  contactEnvoyeAt: null,
  confirmeeAt: null,
  confirmationTacite: false,
  protegeeJusquAt: null,
  prolongeeAt: null,
  motifProlongation: null,
  note: null,
  aTraiter: true,
  adresseACorriger: false,
  etablissement: { siret: "12345678900011", entreprise: false, exclus: [] },
};

vi.mock("@/features/apporteurs-reseau/presentations", () => ({
  compterParOnglet: async () => ({ "a-traiter": 1, protegees: 0, toutes: 1 }),
  lirePresentationsPage: async () => ({
    lignes: [presentation],
    suite: false,
    curseurSuivant: null,
  }),
  lireApporteursSignes: async () => [],
  lireSignalements: async () => [],
  libelleSignalement: () => "Signalement",
  dateCourte: (d: Date) => d.toISOString().slice(0, 10),
  nomFamilleDe: (nom: string) => nom,
}));
vi.mock("@/features/apporteurs-reseau/prestation-presentation", () => ({
  lireCommissionsDesPresentations: async () => new Map(),
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-rendez-vous", () => ({
  validationParRendezVousActive: () => false,
}));
vi.mock("@/features/apporteurs-reseau/requetes-console", () => ({
  LIMITE_PROPOSITIONS: 10,
  LIBELLE_RESERVATION_ECHUE: (d: string) => d,
  lirePropositionsATraiter: async () => [],
  lireReservationsOuvertes: async () => [],
}));
vi.mock("@/features/apporteurs-reseau/reservation-presentation", () => ({
  lireReservations: async () => new Map(),
  suitLaRegleRendezVous: () => false,
}));

// Composants d'action (clients, actions serveur) : hors du sujet de ce test.
vi.mock("@/components/admin/apporteurs/entreprises/ActionsPresentation", () => ({
  ActionsPresentation: () => null,
}));
vi.mock("@/components/admin/apporteurs/entreprises/ConfirmerAttribution", () => ({
  ConfirmerAttribution: () => null,
}));
vi.mock("@/components/admin/apporteurs/entreprises/ValidationRendezVous", () => ({
  ActionsProposition: () => null,
  SaisirRendezVous: () => null,
}));
vi.mock("@/components/admin/apporteurs/entreprises/EtendreALEntreprise", () => ({
  EtendreALEntreprise: () => null,
}));
vi.mock("@/components/admin/apporteurs/entreprises/NouvellePresentationForm", () => ({
  NouvellePresentationForm: () => null,
}));
vi.mock("@/components/admin/apporteurs/entreprises/PrestationFiche", () => ({
  PrestationFiche: () => null,
}));
vi.mock("@/components/admin/apporteurs/entreprises/ReponsePresentation", () => ({
  ReponsePresentation: () => null,
}));

import Page from "@/app/[locale]/(admin)/[adminPrefix]/apporteurs/entreprises/page";

const log = (extra: Record<string, unknown> = {}) => ({
  id: LOG,
  entityType: "PresentationEntreprise",
  entityId: PRESENTATION,
  template: "entreprise-prise-de-contact-apporteur",
  recipient: CONTACT,
  status: "sent",
  bounceType: null,
  createdAt: new Date("2026-11-02T08:30:00Z"),
  sentAt: new Date("2026-11-02T08:30:00Z"),
  dueAt: null,
  error: null,
  contenu: { subject: "Prise de contact : Entreprise Test", attachmentNames: [] },
  ...extra,
});

beforeEach(() => {
  bd.session = null;
  bd.panne = false;
  bd.logs = [log()];
  vi.clearAllMocks();
});

async function rendre(role: string): Promise<string> {
  bd.session = { user: { id: "u1", role } };
  const element = await Page({
    params: Promise.resolve({ adminPrefix: "console" }),
    searchParams: Promise.resolve({}),
  });
  return renderToStaticMarkup(element);
}

describe("entreprises présentées : e-mails envoyés à l'entreprise", () => {
  it("un administrateur voit le bloc, l'objet, l'adresse du contact et la copie", async () => {
    const html = await rendre("admin");
    expect(html).toContain("E-mails envoyés (1)");
    expect(html).toContain("Prise de contact : Entreprise Test");
    expect(html).toContain(`E-mails adressés à : ${CONTACT}`);
    expect(html).toContain(`/fr/console/emails-envoyes/${LOG}`);
  });

  it("l'accusé parti à une AUTRE adresse ne figure pas sur la carte de l'entreprise", async () => {
    bd.logs = [log({ id: "accuse", recipient: AUTRE_PERSONNE })];
    const html = await rendre("admin");
    expect(html).toContain("E-mails envoyés (0)");
    expect(html).not.toContain(AUTRE_PERSONNE);
  });

  it("un compte lecteur est refusé : ni entreprise, ni objet, ni adresse du contact", async () => {
    const html = await rendre("reader");
    expect(html).toContain("n&#x27;est pas ouverte à votre rôle");
    expect(html).not.toContain("Entreprise Test");
    expect(html).not.toContain("Prise de contact");
    expect(html).not.toContain(CONTACT);
  });

  it("un compte secrétaire ne voit ni le bloc, ni l'objet", async () => {
    const html = await rendre("secretaire");
    expect(html).not.toContain("E-mails envoyés");
    expect(html).not.toContain("Prise de contact : Entreprise Test");
    // La page reste rendue, et l'entreprise est bien là.
    expect(html).toContain("Entreprise Test");
  });

  it("journal illisible : la page tient, le bloc dit « illisible »", async () => {
    bd.panne = true;
    const html = await rendre("admin");
    expect(html).toContain("Le journal des e-mails est illisible");
    expect(html).not.toContain("Aucun e-mail envoyé");
    expect(html).toContain("Entreprise Test");
  });

  it("sans aucun e-mail : le bloc le dit, sans inventer d'envoi", async () => {
    bd.logs = [];
    const html = await rendre("admin");
    expect(html).toContain("E-mails envoyés (0)");
    expect(html).toContain("Aucun e-mail envoyé");
  });
});
