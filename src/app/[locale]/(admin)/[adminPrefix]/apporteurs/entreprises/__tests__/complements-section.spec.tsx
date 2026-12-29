// « Compléter » : la section n'existe que réglage allumé et pour un administrateur ; sinon aucune lecture.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  lire: vi.fn(),
  compter: vi.fn(),
  vide: false,
  suite: false,
  role: "admin",
  complements: vi.fn(),
  nonTransmis: vi.fn(),
}));

vi.mock("@/features/apporteurs-reseau/completer/actions", () => ({
  validerComplementAction: vi.fn(),
  refuserComplementAction: vi.fn(),
}));
vi.mock("@/server/auth/garde-page", () => ({
  gardePage: async () => ({ autorise: true, role: h.role, peutEcrire: true }),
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
  compterParOnglet: h.compter,
  lirePresentationsPage: h.lire,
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

vi.mock("@/features/apporteurs-reseau/completer/complements", () => ({
  LIMITE_COMPLEMENTS: 50,
  lireComplementsATraiter: h.complements,
  lireComplementsNonTransmis: h.nonTransmis,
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

beforeEach(() => {
  h.role = "admin";
  h.lire.mockResolvedValue({ lignes: [presentation], suite: false, curseurSuivant: null });
  h.compter.mockResolvedValue({ "a-traiter": 1, protegees: 0, toutes: 1 });
  h.complements.mockReset().mockResolvedValue({
    lignes: [
      {
        id: "c1",
        entreprise: "Entreprise Test",
        siren: "123456789",
        type: "ville",
        valeur: "Grenoble-témoin",
        proposeLe: new Date("2026-11-02T09:00:00Z"),
      },
    ],
    illisibles: [],
  });
  h.nonTransmis.mockReset().mockResolvedValue([]);
  vi.stubEnv("APPORTEUR_COMPLETER_ENABLED", "true");
});

describe("console : compléments proposés", () => {
  it("vide puis rempli pour un administrateur", async () => {
    expect(await rendre()).toContain("Grenoble-témoin");
    h.complements.mockResolvedValue({ lignes: [], illisibles: [] });
    expect(await rendre()).toContain("Aucun complément à examiner.");
  });

  it("portable signalé, et propositions illisibles comptées avec le seul refus", async () => {
    h.complements.mockResolvedValue({
      lignes: [
        {
          id: "c2",
          entreprise: "Entreprise Test",
          siren: "123456789",
          type: "telephone",
          valeur: "+33612345678",
          proposeLe: new Date("2026-11-02T09:00:00Z"),
        },
      ],
      illisibles: ["c8", "c9"],
    });
    const html = await rendre();
    expect(html).toContain("Numéro de portable");
    expect(html).toContain("2 illisibles");
    expect(html.match(/>Valider</g)).toHaveLength(1);
    expect(html.match(/>Refuser</g)).toHaveLength(3);
  });

  it("validés non rangés dans le CRM : montrés avec leur motif", async () => {
    expect(await rendre()).not.toContain("non rangés dans le CRM");
    const commun = { entreprise: "Entreprise Test", siren: "123456789", abandon: false };
    h.nonTransmis.mockResolvedValue([
      { ...commun, id: "n1", type: "ville", valeur: "Voiron-témoin", motif: "etablissement" },
      {
        ...commun,
        id: "n2",
        type: "page_linkedin",
        valeur: null,
        motif: "entreprise_inconnue",
        abandon: true,
      },
    ]);
    const html = await rendre();
    expect(html).toContain("non rangés dans le CRM (2)");
    expect(html).toContain("Voiron-témoin");
    expect(html).toContain("SIRET de l&#x27;établissement présenté invalide");
    expect(html).toContain("trois essais, plus aucun envoi");
  });

  it.each(["editor", "reader", "viewer"])("rôle « %s » : rien, aucune lecture", async (role) => {
    h.role = role;
    expect(await rendre()).not.toContain("Compléments proposés");
    expect(h.complements).not.toHaveBeenCalled();
  });

  it("la phrase sur l'envoi au CRM ne change qu'avec l'envoi allumé", async () => {
    expect(await rendre()).toContain("n&#x27;envoie encore rien au CRM");
    vi.stubEnv("APPORTEUR_COMPLETER_ENVOI_ENABLED", "true");
    // Envoi allumé mais synchronisation éteinte : rien ne part, la phrase ne change pas.
    for (const eteint of ["CRM_SYNC_ENABLED", "CRM_SYNC_RESEAU_ENABLED"]) {
      vi.stubEnv("CRM_SYNC_ENABLED", "true");
      vi.stubEnv("CRM_SYNC_RESEAU_ENABLED", "true");
      vi.stubEnv(eteint, "");
      expect(await rendre()).toContain("n&#x27;envoie encore rien au CRM");
    }
    vi.stubEnv("CRM_SYNC_ENABLED", "true");
    vi.stubEnv("CRM_SYNC_RESEAU_ENABLED", "true");
    const html = await rendre();
    expect(html).not.toContain("encore rien au CRM");
    expect(html).toContain("ensuite envoyé au CRM");
  });

  it("éteint : rien, aucune lecture", async () => {
    vi.stubEnv("APPORTEUR_COMPLETER_ENABLED", "");
    expect(await rendre()).not.toContain("Compléments proposés");
    expect(h.complements).not.toHaveBeenCalled();
  });
});

describe("console : qui propose le complément", () => {
  it("la ligne nomme l'apporteur", async () => {
    h.complements.mockResolvedValue({
      lignes: [
        {
          id: "c3",
          entreprise: "Entreprise Test",
          siren: "123456789",
          apporteur: "Alice Témoin",
          type: "ville",
          valeur: "Lyon",
          proposeLe: new Date("2026-11-02T09:00:00Z"),
        },
      ],
      illisibles: [],
    });
    expect(await rendre()).toContain("par Alice Témoin");
  });
});
