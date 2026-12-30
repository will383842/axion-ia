// @vitest-environment jsdom
// Lot 6-H7 : le nouveau dessin des Entreprises présentées. Éteint : rien de ce dessin ne sort.
// Allumé : mêmes gestes, rangés dans des tiroirs, et boutons refusés absents.
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  aTraiter: true,
  ecrit: true,
  etat: "active" as string | null,
  lectures: [] as string[][],
}));
vi.mock("@/features/apporteurs-reseau/registre-presentation", () => ({
  lireRegistres: async (ids: string[]) => {
    h.lectures.push(ids);
    return new Map(h.etat ? ids.map((id) => [id, { etat: h.etat }]) : []);
  },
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
  ActionsPresentation: () => <p data-testid="gestes" />,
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

const element = (sp: Record<string, string> = {}) =>
  Page({
    params: Promise.resolve({ adminPrefix: "console" }),
    searchParams: Promise.resolve(sp),
  });

beforeAll(() => {
  // jsdom ne sait pas ouvrir un <dialog>.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});
beforeEach(() => {
  h.aTraiter = true;
  h.ecrit = true;
  h.etat = "active";
  h.lectures = [];
  vi.stubEnv("APPORTEUR_CONSOLE_V10_ENABLED", "true");
  vi.stubEnv("APPORTEUR_CONSOLE_DESSIN_ENABLED", "true");
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

describe("interrupteur du dessin éteint", () => {
  it("console V10 seule : ni carte à liseré, ni bouton de tiroir", async () => {
    vi.stubEnv("APPORTEUR_CONSOLE_DESSIN_ENABLED", "false");
    const html = renderToStaticMarkup(await element());
    expect(html).not.toContain("Toute la fiche");
    expect(html).not.toContain("<dialog");
    expect(html).toContain("<details");
  });
});

describe("interrupteur du dessin allumé", () => {
  it("à traiter : « Répondre » ouvre un tiroir qui réemploie le formulaire de réponse", async () => {
    render(await element());
    expect(screen.queryByTestId("reponse")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Répondre à Entreprise Test" }));
    expect(screen.getByTestId("reponse")).toBeTruthy();
    expect(screen.getByText("Présentée par Camille Durand")).toBeTruthy();
    expect(screen.getByText("Rien de connu sur cet établissement")).toBeTruthy();
  });

  it("sans droit d'écriture : ni « Répondre », ni « Rattraper », ni gestes", async () => {
    h.ecrit = false;
    render(await element());
    expect(screen.queryByRole("button", { name: /Répondre/ })).toBeNull();
    expect(screen.queryByText(/Rattraper une déclaration/)).toBeNull();
    expect(screen.queryByTestId("gestes")).toBeNull();
  });

  it("toutes : une ligne ouvre la fiche et les gestes de la présentation traitée", async () => {
    h.aTraiter = false;
    render(await element({ onglet: "toutes" }));
    fireEvent.click(screen.getByRole("button", { name: /Entreprise Test/ }));
    expect(screen.getByTestId("gestes")).toBeTruthy();
    expect(screen.getByText("Toute la fiche")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Répondre/ })).toBeNull();
  });
});

describe.each([
  ["écran actuel", "false"],
  ["nouveau dessin", "true"],
])("constat du registre (%s)", (_nom, dessin) => {
  const html = async () => {
    vi.stubEnv("APPORTEUR_CONSOLE_DESSIN_ENABLED", dessin);
    render(await element());
    return document.body.textContent ?? "";
  };

  it.each([
    ["fermee", "Établissement fermé au registre"],
    ["introuvable", "Établissement introuvable au registre"],
    ["indisponible", "Registre pas encore vérifié"],
    [null, "Registre pas encore vérifié"],
  ])("constat %s : la carte le dit, jamais « rien de connu »", async (etat, attendu) => {
    h.etat = etat;
    const texte = await html();
    expect(texte).toContain(attendu);
    expect(texte).not.toContain("Rien de connu");
    expect(h.lectures).toEqual([["p1"]]);
  });

  it("établissement actif et sans signalement : « rien de connu » reste", async () => {
    const texte = await html();
    expect(texte).toContain("Rien de connu sur cet établissement");
    expect(texte).not.toContain("au registre");
  });
});
