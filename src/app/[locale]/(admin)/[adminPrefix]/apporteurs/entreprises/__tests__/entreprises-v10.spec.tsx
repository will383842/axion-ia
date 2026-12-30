// DS-21 (écran C-05) : Entreprises présentées en console V10.
// ÉTEINT = l'ancien rendu, au caractère près (instantané de main). ALLUMÉ = les pages sœurs
// passent par la barre de section (plus de boutons en double), tiroir « Répondre ».
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ aTraiter: true, ecrit: true }));

// Établissement actif au registre : la carte « à traiter » reste celle de l'instantané.
vi.mock("@/features/apporteurs-reseau/registre-presentation", () => ({
  lireRegistres: async (ids: string[]) => new Map(ids.map((id) => [id, { etat: "active" }])),
}));
vi.mock("@/features/apporteurs-reseau/completer/actions", () => ({}));
vi.mock("@/server/auth/garde-page", () => ({
  gardePage: async () => ({ autorise: true, role: "admin", peutEcrire: h.ecrit }),
}));
vi.mock("next/navigation", () => ({ redirect: vi.fn(), notFound: vi.fn() }));
const base = {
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
  adresseACorriger: false,
  etablissement: { siret: "12345678900011", entreprise: false, exclus: [] },
};
vi.mock("@/features/apporteurs-reseau/presentations", () => ({
  compterParOnglet: async () => ({ "a-traiter": 1, protegees: 0, toutes: 2 }),
  lirePresentationsPage: async () => ({
    lignes: [{ ...base, aTraiter: h.aTraiter }],
    suite: false,
    curseurSuivant: null,
  }),
  lireApporteursSignes: async () => [],
  lireSignalements: async () => [],
  libelleSignalement: () => "",
  dateCourte: (d: Date) => d.toISOString().slice(0, 10),
  nomFamilleDe: (n: string) => n,
}));
vi.mock("@/features/apporteurs-reseau/fenetre-page", () => ({ lireFenetrePage: async () => null }));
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
  ReponsePresentation: () => <form action="/repondre" data-testid="reponse" />,
}));
vi.mock("@/components/admin/apporteurs/entreprises/ValidationRendezVous", () => ({
  ActionsProposition: () => null,
  SaisirRendezVous: () => null,
}));
vi.mock("@/components/admin/apporteurs/entreprises/NouvellePresentationForm", () => ({
  NouvellePresentationForm: () => <form data-testid="rattrapage" />,
}));

import Page from "../page";

const rendre = async (sp: Record<string, string> = {}) =>
  renderToStaticMarkup(
    await Page({
      params: Promise.resolve({ adminPrefix: "console" }),
      searchParams: Promise.resolve(sp),
    }),
  );
const formulaires = (html: string) => [...html.matchAll(/<form\b[^>]*>/g)].map((m) => m[0]);

beforeEach(() => {
  h.aTraiter = true;
  h.ecrit = true;
  vi.stubEnv("APPORTEUR_CONSOLE_V10_ENABLED", undefined as unknown as string);
});
afterEach(() => vi.unstubAllEnvs());

describe("entreprises présentées : interrupteur ÉTEINT", () => {
  it("rend l'ancien HTML au caractère près (instantané de main)", async () => {
    expect(await rendre()).toMatchSnapshot("a-traiter");
    expect(await rendre({ rattrapage: "1" })).toMatchSnapshot("rattrapage");
    h.aTraiter = false;
    expect(await rendre({ onglet: "toutes" })).toMatchSnapshot("toutes");
  });
});

describe("entreprises présentées : interrupteur ALLUMÉ", () => {
  beforeEach(() => vi.stubEnv("APPORTEUR_CONSOLE_V10_ENABLED", "true"));

  it("l'en-tête ne double plus la barre de section : ni retour, ni boutons File d'attente / Annulations", async () => {
    const html = await rendre();
    expect(html).toContain("Entreprises présentées");
    expect(html).not.toContain("← Apporteurs");
    expect(html).not.toContain("/apporteurs/entreprises/file-attente");
    expect(html).not.toContain("/apporteurs/entreprises/annulations");
  });

  it("garde « Rattraper une déclaration » (même adresse, même droit) et les filtres d'onglets", async () => {
    const html = await rendre();
    expect(html).toContain("/fr/console/apporteurs/entreprises?onglet=a-traiter&amp;rattrapage=1");
    expect(html).toContain('href="/fr/console/apporteurs/entreprises?onglet=protegees"');
    h.ecrit = false;
    expect(await rendre()).not.toContain("Rattraper une déclaration");
    h.ecrit = true;
    expect(await rendre({ rattrapage: "1" })).toContain("Fermer le rattrapage");
  });

  it("tiroir « Répondre » : un <details> fermé qui réemploie ReponsePresentation", async () => {
    const html = await rendre();
    const tiroir =
      /<details(?![^>]*\sopen)[^>]*>\s*<summary[^>]*>Répondre<\/summary>([\s\S]*?)<\/details>/.exec(
        html,
      );
    expect(tiroir?.[1]).toContain('data-testid="reponse"');
    expect(formulaires(html)).toEqual(formulaires(await ancien()));
  });

  it("sans droit d'écriture, ou présentation déjà traitée : pas de tiroir « Répondre »", async () => {
    h.ecrit = false;
    expect(await rendre()).not.toContain(">Répondre<");
    h.ecrit = true;
    h.aTraiter = false;
    const html = await rendre();
    expect(html).not.toContain(">Répondre<");
    expect(html).toContain("Actions sur cette présentation");
  });

  it("aucun texte interdit", async () => {
    const texte = (await rendre())
      .replace(/<script[\s\S]*?<\/script>/g, "")
      .replace(/<[^>]+>/g, " ");
    for (const m of [
      /depuis 2023/i,
      /Grenoble/i,
      /Aucun gain garanti/i,
      /!/,
      /il vous reste/i,
      /plus que/i,
    ])
      expect(texte).not.toMatch(m);
  });
});

async function ancien(): Promise<string> {
  vi.stubEnv("APPORTEUR_CONSOLE_V10_ENABLED", undefined as unknown as string);
  const r = await rendre();
  vi.stubEnv("APPORTEUR_CONSOLE_V10_ENABLED", "true");
  return r;
}
