// Déclaration d'entreprise (2026-12-10) : la fiche de l'entreprise présentée montre l'adresse, le poste et le vrai
// nom de famille ; une déclaration d'avant garde son nom d'origine, jamais découpé.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const opposition = vi.hoisted(() => ({ opposees: new Set<string>() }));
vi.mock("@/features/apporteurs-reseau/opposition-adresse", () => ({
  presentationsOpposees: async () => opposition.opposees,
}));
vi.mock("@/features/apporteurs-reseau/completer/actions", () => ({}));
vi.mock("@/server/auth/garde-page", () => ({
  gardePage: async () => ({ autorise: true, role: "admin", peutEcrire: true }),
}));
vi.mock("next/navigation", () => ({ redirect: vi.fn(), notFound: vi.fn() }));
const presentation: Record<string, unknown> = {
  id: "p1",
  apporteurId: "a1",
  apporteur: "Camille Durand",
  siren: "123456789",
  denomination: "Entreprise Test",
  personneNom: "Claire de la Martinière",
  personneFonction: "Directrice générale",
  personnePrenom: "Claire",
  personneNomFamille: "de la Martinière",
  adresse: "12 rue des Fleurs, 75001 Paris",
  adresseOrigine: "modifiee",
  personneEmail: "c@exemple.fr",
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
  aTraiter: true,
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
  nomFamilleDe: (n: string) => `DEVINE:${n}`,
}));
vi.mock("@/features/apporteurs-reseau/fenetre-page", () => ({
  lireFenetrePage: async () => null,
}));
vi.mock("@/features/apporteurs-reseau/reception-appel", () => ({
  lireReceptionAppel: async () => null,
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
  ReponsePresentation: (p: { nomFamilleSuggere: string }) => (
    <i data-suggere={p.nomFamilleSuggere} />
  ),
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

describe("console : coordonnées d'une entreprise présentée", () => {
  it("montre l'adresse, son origine, le poste et le nom d'affichage", async () => {
    const html = await rendre({ onglet: "toutes" });
    expect(html).toContain("12 rue des Fleurs, 75001 Paris");
    expect(html).toContain("reprise du registre, corrigée par l&#x27;apporteur");
    expect(html).toContain("Directrice générale");
    expect(html).toContain("Claire de la Martinière");
    // Le VRAI nom de famille (composé) sert à « Madame … », pas le dernier mot deviné.
    expect(html).toContain('data-suggere="de la Martinière"');
  });

  it("une déclaration d'avant : nom d'origine, aucune ligne Adresse, jamais découpé", async () => {
    Object.assign(presentation, {
      personneNom: "Jean Pierre Dupont",
      personnePrenom: null,
      personneNomFamille: null,
      adresse: null,
      adresseOrigine: null,
      personneFonction: null,
    });
    const html = await rendre({ onglet: "toutes" });
    expect(html).toContain("Jean Pierre Dupont");
    expect(html).not.toContain(">Adresse<");
    // Sans ligne neuve : le repli d'avant, inchangé.
    expect(html).toContain('data-suggere="DEVINE:Jean Pierre Dupont"');
  });
});

describe("console : repère « Personne opposée »", () => {
  it("absent sans opposition, présent avec", async () => {
    expect(await rendre({ onglet: "toutes" })).not.toContain("Personne opposée");
    opposition.opposees = new Set(["p1"]);
    const html = await rendre({ onglet: "toutes" });
    expect(html).toContain("Personne opposée");
    // La consigne s'accorde à l'e-mail « Sans suite », qui dit la catégorie (art. 3.3 bis).
    expect(html).toContain("dites seulement la catégorie du");
    expect(html).not.toContain("Ne parlez pas");
    opposition.opposees = new Set();
  });
});
