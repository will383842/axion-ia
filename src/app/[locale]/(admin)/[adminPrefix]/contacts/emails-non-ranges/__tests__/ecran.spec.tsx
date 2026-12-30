/** L'écran « E-mails non rangés » : refus, états, onglets, gestes, clavier. Données fictives. */
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  acces: { autorise: true, role: "admin", peutEcrire: true } as Record<string, unknown>,
  lire: vi.fn(),
  traiter: vi.fn(),
  rouvrir: vi.fn(),
  remettre: vi.fn(),
  rafraichir: vi.fn(),
}));
vi.mock("@/server/auth/garde-page", () => ({
  gardePage: async () => m.acces,
  LIBELLE_ROLE: { reader: "lecteur", editor: "rédacteur" },
}));
vi.mock("@/features/emails-non-ranges/lecture", () => ({ lireEmailsNonRanges: m.lire }));
vi.mock("@/features/emails-non-ranges/actions", () => ({
  marquerTraitesAction: m.traiter,
  rouvrirAction: m.rouvrir,
  remettreATraiterAction: m.remettre,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: m.rafraichir }) }));

import { compteRenduVide, jourDeParis } from "@/features/emails-non-ranges/compte-rendu";
import Page from "../page";

const ligne = (n: number, plus: Record<string, unknown> = {}) => ({
  id: `id-${n}`,
  spam: false,
  recuLe: "20/12/2026 à 11:00",
  adresse: `personne${n}@exemple-fictif.fr`,
  nom: `Personne ${n}`,
  objet: `Objet ${n}`,
  extrait: `Extrait ${n}`,
  texteNonGarde: false,
  categorie: "Client ou prospect",
  dejaConnu: false,
  pieceJointe: false,
  traiteLe: null,
  rangement: null,
  ...plus,
});
const donnees = (plus: Record<string, unknown> = {}) => ({
  etat: "ok",
  lignes: [ligne(1), ligne(2, { dejaConnu: true, pieceJointe: true })],
  total: 2,
  page: 1,
  pages: 1,
  parOnglet: { "a-traiter": 2, traites: 5, ranges: 1, spam: 3 },
  parCategorie: [
    { valeur: "client-prospect", libelle: "Client ou prospect", nombre: 2 },
    { valeur: "autre", libelle: "Autre", nombre: 0 },
  ],
  releve: compteRenduVide(),
  ...plus,
});
const afficher = async (sp: Record<string, string> = {}) =>
  render(
    await Page({
      params: Promise.resolve({ adminPrefix: "p" }),
      searchParams: Promise.resolve(sp),
    }),
  );

beforeEach(() => {
  vi.clearAllMocks();
  m.acces = { autorise: true, role: "admin", peutEcrire: true };
  m.lire.mockResolvedValue(donnees());
  m.traiter.mockResolvedValue({ ok: true, nombre: 1, message: "1 message marqué comme traité." });
});

describe("accès et états", () => {
  it.each(["reader", "editor"])("%s : refus nommé, rien n'est lu", async (role) => {
    m.acces = { autorise: true, role, peutEcrire: false };
    await afficher();
    expect(screen.getByRole("heading", { name: "Cet écran ne vous est pas ouvert" })).toBeTruthy();
    expect(m.lire).not.toHaveBeenCalled();
  });
  it("table absente : « pas encore disponible »", async () => {
    m.lire.mockResolvedValue({ etat: "indisponible" });
    await afficher();
    expect(screen.getByText("Pas encore disponible")).toBeTruthy();
  });
  it.each(["admin", "secretaire"])(
    "relevé jamais allumé (%s) : écran vide, sans alerte ni geste",
    async (role) => {
      m.acces = { autorise: true, role, peutEcrire: true };
      const parOnglet = { "a-traiter": 0, traites: 0, ranges: 0, spam: 0 };
      m.lire.mockResolvedValue(donnees({ lignes: [], total: 0, parOnglet, parCategorie: [] }));
      const { container } = await afficher();
      expect(screen.getByText("Aucun message à traiter.")).toBeTruthy();
      expect(screen.getByText(/Aucun passage pour l'instant/)).toBeTruthy();
      expect(container.querySelector(".admin-alert")).toBeNull();
      expect(screen.queryByRole("button")).toBeNull();
      expect(screen.queryByRole("checkbox")).toBeNull();
    },
  );
  it("aucun passage ; compte rendu illisible", async () => {
    const vue = await afficher();
    expect(screen.getByText(/Aucun passage pour l'instant/)).toBeTruthy();
    vue.unmount();
    m.lire.mockResolvedValue(donnees({ releve: null }));
    await afficher();
    expect(screen.getByText(/n'a pas pu être lu/)).toBeTruthy();
  });
  it("compte rendu du relevé : passage en retard, blocage, exclusions du dossier de l'onglet", async () => {
    const jour = jourDeParis(new Date());
    const etat = {
      passeLe: "2026-12-20T08:00:00Z",
      curseur: "2026-12-20T07:00:00Z",
      complet: true,
      plafond: false,
      bloque: true,
      illisibles: 2,
      enAttente: 0,
    };
    m.lire.mockResolvedValue(
      donnees({
        releve: {
          reception: etat,
          spam: { ...etat, passeLe: new Date().toISOString(), bloque: false, complet: false },
          exclusions: { [jour]: { reception: { robot: 2 }, spam: { "spam-autre": 7 } } },
        },
      }),
    );
    const vue = await afficher();
    expect(screen.getByText(/20\/12\/2026 à 09:00/)).toBeTruthy();
    expect(screen.getByText(/plus d'une heure/)).toBeTruthy();
    expect(screen.getByText(/n'avance plus pour la boîte de réception/)).toBeTruthy();
    expect(screen.getByText(/2 messages n'ont pas pu être lus/)).toBeTruthy();
    expect(screen.getByText("Messages automatiques : 2")).toBeTruthy();
    expect(vue.container.textContent).not.toContain("Autres messages du dossier Spam");
    vue.unmount();
    const spam = await afficher({ onglet: "spam" });
    expect(screen.getByText("Autres messages du dossier Spam : 7")).toBeTruthy();
    expect(screen.getByText(/Tout n'a pas encore été lu dans le dossier spam/)).toBeTruthy();
    expect(spam.container.textContent).not.toMatch(/plus d'une heure|n'avance plus|automatiques/);
  });
  it("les boîtes réservées ne sont citées qu'aux administrateurs", async () => {
    const vue = await afficher();
    for (const boite of ["dpo@", "handicap@", "accessibilite@"]) {
      expect(vue.container.textContent, boite).toContain(boite);
    }
    vue.unmount();
    m.acces = { autorise: true, role: "secretaire", peutEcrire: true };
    expect((await afficher()).container.textContent).not.toMatch(/dpo|handicap|accessibilit/i);
  });
});

describe("liste", () => {
  it("montre l'expéditeur, l'objet, l'extrait, la pièce jointe et « déjà connu »", async () => {
    await afficher();
    const l = within(
      screen.getAllByRole("listitem").find((e) => e.textContent?.includes("Objet 2"))!,
    );
    expect(l.getByRole("heading", { name: "Objet 2" })).toBeTruthy();
    expect(l.getByText(/personne2@exemple-fictif\.fr/)).toBeTruthy();
    expect(l.getByText("Expéditeur déjà connu")).toBeTruthy();
    expect(l.getByText("Pièce jointe")).toBeTruthy();
    const lien = l.getByRole("link", { name: /Ouvrir dans Zoho/ });
    expect(lien.getAttribute("href")).toBe("/fr/p/contacts/emails-non-ranges/id-2/ouvrir");
    expect(lien.getAttribute("rel")).toContain("noreferrer");
  });
  it("pagination : les liens gardent l'onglet et la catégorie", async () => {
    m.lire.mockResolvedValue(donnees({ page: 2, pages: 3, total: 120 }));
    await afficher({ onglet: "spam", categorie: "candidature", page: "2" });
    const cible = (nom: RegExp): [string, Record<string, string>] => {
      const u = new URL(screen.getByRole("link", { name: nom }).getAttribute("href")!, "http://x");
      return [u.pathname, Object.fromEntries(u.searchParams)];
    };
    const base = "/fr/p/contacts/emails-non-ranges";
    const garde = { onglet: "spam", categorie: "candidature" };
    expect(cible(/Précédent/)).toEqual([base, { ...garde, page: "1" }]);
    expect(cible(/Suivant/)).toEqual([base, { ...garde, page: "3" }]);
  });
  it("ni « Répondre » ni « Créer une fiche »", async () => {
    const { container } = await afficher();
    expect(screen.queryByRole("button", { name: /répondre|créer/i })).toBeNull();
    expect(screen.queryByRole("link", { name: /répondre|créer/i })).toBeNull();
    expect(container.innerHTML).not.toContain("mailto:");
  });
  it("spam : l'avertissement précède le lien", async () => {
    m.lire.mockResolvedValue(donnees({ lignes: [ligne(1, { spam: true })], total: 1 }));
    await afficher({ onglet: "spam" });
    const avis = screen.getByText(/N'ouvrez aucune pièce jointe/);
    const lien = screen.getByRole("link", { name: /Ouvrir dans Zoho/ });
    expect(avis.compareDocumentPosition(lien) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(lien.getAttribute("aria-describedby")).toBe(avis.id);
  });
  it("le filtre garde l'onglet, et l'onglet ouvert est annoncé", async () => {
    await afficher({ onglet: "traites" });
    expect(screen.getByRole("link", { name: /^Traités/ }).getAttribute("aria-current")).toBe(
      "page",
    );
    expect(screen.getByRole("link", { name: /Client ou prospect/ }).getAttribute("href")).toBe(
      "/fr/p/contacts/emails-non-ranges?onglet=traites&categorie=client-prospect",
    );
  });
});

describe("gestes", () => {
  it("« Traité » à l'unité : résultat annoncé et visible sur place, sans remonter la page", async () => {
    const focus = vi.spyOn(HTMLElement.prototype, "focus");
    await afficher();
    fireEvent.click(screen.getByRole("button", { name: "Traité : Objet 1" }));
    await waitFor(() => expect(m.traiter).toHaveBeenCalledWith(["id-1"]));
    const statut = await screen.findByText(/1 message marqué comme traité/);
    await waitFor(() => expect(document.activeElement?.contains(statut)).toBe(true));
    expect(focus).toHaveBeenLastCalledWith({ preventScroll: true });
    expect(document.activeElement?.className).toContain("sticky");
    expect(m.rafraichir).toHaveBeenCalledTimes(1);
    focus.mockRestore();
  });
  it("« Traité » par sélection", async () => {
    await afficher();
    expect(screen.queryByRole("toolbar")).toBeNull();
    fireEvent.click(screen.getByRole("checkbox", { name: "Tout sélectionner sur cette page" }));
    fireEvent.click(
      within(screen.getByRole("toolbar")).getByRole("button", { name: "Marquer comme traités" }),
    );
    await waitFor(() => expect(m.traiter).toHaveBeenCalledWith(["id-1", "id-2"]));
  });
  it("décocher une ligne la retire de la sélection", async () => {
    await afficher();
    fireEvent.click(screen.getByRole("checkbox", { name: "Tout sélectionner sur cette page" }));
    fireEvent.click(screen.getByRole("checkbox", { name: /Objet 1/ }));
    fireEvent.click(screen.getByRole("button", { name: "Marquer comme traités" }));
    await waitFor(() => expect(m.traiter).toHaveBeenCalledWith(["id-2"]));
  });
  it("un refus se lit, et la sélection reste", async () => {
    m.traiter.mockResolvedValue({ ok: false, erreur: "Rien n'a été modifié." });
    await afficher();
    fireEvent.click(screen.getByRole("checkbox", { name: /Objet 1/ }));
    fireEvent.click(screen.getByRole("button", { name: "Marquer comme traités" }));
    expect((await screen.findByRole("alert")).textContent).toContain("Rien n'a été modifié.");
    expect(screen.getByRole<HTMLInputElement>("checkbox", { name: /Objet 1/ }).checked).toBe(true);
  });
  it("une coupure du réseau se dit, sans rafraîchir : le navigateur quitterait la console", async () => {
    m.traiter.mockRejectedValue(new Error("réseau"));
    await afficher();
    fireEvent.click(screen.getByRole("checkbox", { name: /Objet 1/ }));
    fireEvent.click(screen.getByRole("button", { name: "Marquer comme traités" }));
    expect((await screen.findByRole("alert")).textContent).toContain("n'a pas répondu");
    expect(m.rafraichir).not.toHaveBeenCalled();
    expect(screen.getByRole<HTMLInputElement>("checkbox", { name: /Objet 1/ }).checked).toBe(true);
  });
  it("Traités : « Rouvrir », sans case à cocher", async () => {
    m.rouvrir.mockResolvedValue({ ok: true, nombre: 1, message: "Message rouvert." });
    m.lire.mockResolvedValue(donnees({ lignes: [ligne(1, { traiteLe: "21/12/2026 à 09:00" })] }));
    await afficher({ onglet: "traites" });
    expect(screen.queryByRole("checkbox")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Rouvrir : Objet 1" }));
    await waitFor(() => expect(m.rouvrir).toHaveBeenCalledWith("id-1"));
  });
  it("Rangés : « Remettre à traiter » et le motif, quel que soit ce motif", async () => {
    m.remettre.mockResolvedValue({ ok: true, nombre: 1, message: "Message remis à traiter." });
    m.lire.mockResolvedValue(
      donnees({
        lignes: [
          ligne(1, { rangement: { le: "21/12/2026 à 09:00", motif: "Une fiche existe" } }),
          ligne(2, { rangement: { le: "21/12/2026 à 09:00", motif: "Message rangé" } }),
        ],
      }),
    );
    await afficher({ onglet: "ranges" });
    fireEvent.click(screen.getByRole("button", { name: "Remettre à traiter : Objet 1" }));
    await waitFor(() => expect(m.remettre).toHaveBeenCalledWith("id-1"));
    expect(screen.getByRole("button", { name: "Remettre à traiter : Objet 2" })).toBeTruthy();
    expect(screen.getByText("Rangé le 21/12/2026 à 09:00. Message rangé.")).toBeTruthy();
  });
});
