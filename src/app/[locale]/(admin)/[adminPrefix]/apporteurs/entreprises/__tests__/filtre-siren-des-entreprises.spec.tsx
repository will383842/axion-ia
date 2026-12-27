// CRM5 : filtre `?siren=` de la console des entreprises présentées.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  lire: vi.fn(),
  compter: vi.fn(),
  vide: false,
  suite: false,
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

import Page from "@/app/[locale]/(admin)/[adminPrefix]/apporteurs/entreprises/page";

async function rendre(sp: Record<string, string> = {}): Promise<string> {
  return renderToStaticMarkup(
    await Page({
      params: Promise.resolve({ adminPrefix: "console" }),
      searchParams: Promise.resolve(sp),
    }),
  );
}

const BASE = "/fr/console/apporteurs/entreprises";
const liens = (html: string) =>
  [...html.matchAll(/href="([^"]*)"/g)].map((m) => m[1]!.replaceAll("&amp;", "&"));
const LIGNE = "Entreprise filtrée : SIREN 123 456 789";
const VIDE = "Aucune présentation pour ce SIREN dans cet onglet.";

beforeEach(() => {
  h.vide = false;
  h.suite = false;
  h.lire.mockReset().mockImplementation(async () => ({
    lignes: h.vide ? [] : [presentation],
    suite: h.suite,
    curseurSuivant: h.suite ? "suivant" : null,
  }));
  h.compter.mockReset().mockResolvedValue({ "a-traiter": 0, protegees: 0, toutes: 1 });
});

describe("console : filtre par SIREN", () => {
  it("sans onglet (ou inconnu) : « toutes », lecture et compteurs filtrés", async () => {
    for (const sp of [{ siren: "123456789" }, { siren: "123456789", onglet: "inconnu" }]) {
      h.lire.mockClear();
      h.compter.mockClear();
      const html = await rendre(sp);
      expect(h.lire).toHaveBeenCalledWith("toutes", expect.anything(), { siren: "123456789" });
      expect(h.compter).toHaveBeenCalledWith({ siren: "123456789" });
      expect(html).toContain(LIGNE);
      expect(html).toContain("Voir toutes les entreprises");
      expect(liens(html)).toContain(`${BASE}?onglet=toutes`);
    }
  });

  it("respecte un onglet valide", async () => {
    await rendre({ siren: "123456789", onglet: "a-traiter" });
    expect(h.lire).toHaveBeenCalledWith("a-traiter", expect.anything(), { siren: "123456789" });
  });

  it("les onglets, la suite et le début gardent le filtre", async () => {
    h.suite = true;
    const html = await rendre({ siren: "123456789", curseur: "abc" });
    for (const href of [
      `${BASE}?onglet=a-traiter&siren=123456789`,
      `${BASE}?onglet=protegees&siren=123456789`,
      `${BASE}?onglet=toutes&siren=123456789`,
      `${BASE}?onglet=toutes&siren=123456789&curseur=suivant`,
    ])
      expect(liens(html)).toContain(href);
    // « Retour au début » est distinct de l'onglet courant : deux liens identiques.
    expect(liens(html).filter((l) => l === `${BASE}?onglet=toutes&siren=123456789`)).toHaveLength(
      2,
    );
    expect(html).toContain("1 ligne affichée sur 1");
  });

  it("console V10 allumée : le filtre et ses onglets sont gardés", async () => {
    process.env["APPORTEUR_CONSOLE_V10_ENABLED"] = "true";
    try {
      const html = await rendre({ siren: "123456789" });
      expect(html).toContain(LIGNE);
      expect(liens(html)).toContain(`${BASE}?onglet=protegees&siren=123456789`);
      expect(h.lire).toHaveBeenCalledWith("toutes", expect.anything(), { siren: "123456789" });
    } finally {
      delete process.env["APPORTEUR_CONSOLE_V10_ENABLED"];
    }
  });

  it("liste vide : message propre au filtre", async () => {
    h.vide = true;
    const html = await rendre({ siren: "123456789" });
    expect(html).toContain(VIDE);
    expect(html).not.toContain("Rien ici.");
  });

  it.each([
    "",
    "12345678",
    "12345678900011",
    "123 456 789",
    "abcdefghi",
    ["123456789", "123456789"] as unknown as string,
  ])("paramètre invalide %j : page strictement inchangée", async (siren) => {
    h.vide = true;
    h.suite = true;
    const sans = await rendre();
    h.lire.mockClear();
    h.compter.mockClear();
    expect(await rendre({ siren })).toBe(sans);
    expect(sans).toContain("Rien ici.");
    expect(sans).not.toContain("Entreprise filtrée");
    expect(h.lire.mock.calls[0]![0]).toBe("a-traiter");
    expect(h.lire.mock.calls[0]![2]).toBeUndefined();
    expect(h.compter.mock.calls[0]![0]).toBeUndefined();
  });
});
