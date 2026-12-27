// Lot 7 : l'action pleine de l'en-tête est « Rattraper une déclaration » (un lien, sans JavaScript),
// les liens vers la file d'attente et les annulations sont atteignables, plus d'émoji ni de bleu.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/features/apporteurs-reseau/completer/actions", () => ({}));
vi.mock("@/server/auth/garde-page", () => ({
  gardePage: async () => ({ autorise: true, role: "admin", peutEcrire: true }),
}));
vi.mock("next/navigation", () => ({ redirect: vi.fn(), notFound: vi.fn() }));
const presentation = {
  id: "p1",
  apporteurId: "a1",
  apporteur: "Camille Durand",
  siren: "123456789",
  denomination: "Entreprise Test",
  personneNom: "Claire Martin",
  personneFonction: null,
  personneEmail: null,
  personneTelephone: null,
  besoin: "Un besoin",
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
  aTraiter: false,
  adresseACorriger: false,
  etablissement: { siret: "12345678900011", entreprise: false, exclus: [] },
};
vi.mock("@/features/apporteurs-reseau/presentations", () => ({
  compterParOnglet: async () => ({ "a-traiter": 0, protegees: 0, toutes: 1 }),
  lirePresentationsPage: async () => ({
    lignes: [presentation],
    suite: false,
    curseurSuivant: null,
  }),
  lireApporteursSignes: async () => [],
  lireSignalements: async () => [],
  libelleSignalement: () => "",
  dateCourte: (d: Date) => d.toISOString().slice(0, 10),
  nomFamilleDe: (n: string) => n,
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
vi.mock("@/features/admin-emails/emails-de-la-personne", () => ({
  peutVoirEmailsDesFiches: () => false,
}));
vi.mock("@/components/admin/apporteurs/entreprises/ActionsPresentation", () => ({
  ActionsPresentation: () => null,
}));
vi.mock("@/components/admin/apporteurs/entreprises/ConfirmerAttribution", () => ({
  ConfirmerAttribution: () => null,
}));
vi.mock("@/components/admin/apporteurs/entreprises/EtendreALEntreprise", () => ({
  EtendreALEntreprise: () => null,
}));
vi.mock("@/components/admin/apporteurs/entreprises/PrestationFiche", () => ({
  PrestationFiche: () => null,
}));
vi.mock("@/components/admin/apporteurs/entreprises/ReponsePresentation", () => ({
  ReponsePresentation: () => null,
}));
vi.mock("@/components/admin/apporteurs/entreprises/ValidationRendezVous", () => ({
  ActionsProposition: () => null,
  SaisirRendezVous: () => null,
}));
vi.mock("@/components/admin/apporteurs/entreprises/NouvellePresentationForm", () => ({
  NouvellePresentationForm: () => <form data-testid="rattrapage" />,
}));

import Page from "@/app/[locale]/(admin)/[adminPrefix]/apporteurs/entreprises/page";

async function rendre(sp: Record<string, string> = {}): Promise<string> {
  return renderToStaticMarkup(
    await Page({
      params: Promise.resolve({ adminPrefix: "console" }),
      searchParams: Promise.resolve(sp),
    }),
  );
}

describe("entreprises présentées (lot 7)", () => {
  it("l'en-tête porte « Rattraper une déclaration », la file d'attente et les annulations", async () => {
    const html = await rendre();
    expect(html).toContain("Rattraper une déclaration");
    expect(html).toContain("/fr/console/apporteurs/entreprises?onglet=a-traiter&amp;rattrapage=1");
    expect(html).toContain('href="/fr/console/apporteurs/entreprises/file-attente"');
    expect(html).toContain('href="/fr/console/apporteurs/entreprises/annulations"');
    expect(html).toContain("← Apporteurs");
  });

  it("le formulaire n'apparaît qu'avec ?rattrapage=1, et le bouton devient « Fermer »", async () => {
    expect(await rendre()).not.toContain("data-testid");
    const ouvert = await rendre({ rattrapage: "1" });
    expect(ouvert).toContain('data-testid="rattrapage"');
    expect(ouvert).toContain("Fermer le rattrapage");
  });

  it("ni émoji, ni bleu : le badge « En attente de l'entreprise » n'est plus en ton info", async () => {
    const html = await rendre();
    expect(html).toContain("En attente de l&#x27;entreprise");
    expect(html).not.toMatch(/[\u{1F300}-\u{1FAFF}✉⚠]/u);
    expect(html).not.toContain("admin-info");
    expect(html).toContain("Actions sur cette présentation");
  });
});
