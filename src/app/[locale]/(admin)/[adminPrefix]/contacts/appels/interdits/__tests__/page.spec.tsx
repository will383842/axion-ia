// Page « Adresses interdites » : masquage, bouton « Afficher », dialogue de levée.
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const lister = vi.fn();
const afficher = vi.fn();
const lever = vi.fn();
const refresh = vi.fn();
const gardeMock = vi.fn();
const authMock = vi.fn();

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }), redirect: vi.fn() }));
vi.mock("@/auth", () => ({ auth: () => authMock() }));
vi.mock("@/features/admin-calendly/acces", async (orig) => ({
  ...(await orig<typeof import("@/features/admin-calendly/acces")>()),
  gardeLectureAppels: (...a: unknown[]) => gardeMock(...a),
}));
vi.mock("@/features/admin-calendly/interdictions-actions", () => ({
  listerInterdictionsAction: (...a: unknown[]) => lister(...a),
  afficherAdresseInterditeAction: (...a: unknown[]) => afficher(...a),
  leverInterdictionAction: (...a: unknown[]) => lever(...a),
  interdireAdresseAction: vi.fn(),
}));

const LIGNE = {
  id: "00000000-0000-4000-8000-000000000001",
  adresseMasquee: "j***@d***.fr",
  motif: "abus répétés",
  creeLe: "2026-12-08T10:00:00.000Z",
  creePar: "Admin Test",
  leveLe: null,
  levePar: null,
  motifLevee: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  gardeMock.mockResolvedValue({ autorise: true, role: "admin", peutEcrire: true });
  authMock.mockResolvedValue({ user: { id: "u", role: "admin" } });
  lister.mockResolvedValue({ ok: true, lignes: [LIGNE], actives: 1, levees: 2 });
  // jsdom n'implémente pas showModal.
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
});

async function rendrePage(vue?: string) {
  const { default: Page } = await import("../page");
  const el = await Page({
    params: Promise.resolve({ locale: "fr", adminPrefix: "console" }),
    searchParams: Promise.resolve(vue ? { vue } : {}),
  });
  return render(el);
}

describe("page Adresses interdites", () => {
  it("affiche titre, onglets avec compteurs et adresse masquée", async () => {
    await rendrePage();
    expect(screen.getByRole("heading", { name: "Adresses interdites" })).toBeTruthy();
    expect(screen.getByText("Actives")).toBeTruthy();
    expect(screen.getByText("Levées")).toBeTruthy();
    expect(screen.getByText("j***@d***.fr")).toBeTruthy();
    expect(screen.getByText("abus répétés")).toBeTruthy();
    expect(screen.getByRole("form", { name: "Interdire une adresse" })).toBeTruthy();
  });

  it("« Afficher » montre l'adresse en clair, à la demande seulement", async () => {
    afficher.mockResolvedValue({ ok: true, adresse: "jeanne@exemple.example.com" });
    await rendrePage();
    expect(screen.queryByText("jeanne@exemple.example.com")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Afficher" }));
    await waitFor(() => expect(screen.getByText("jeanne@exemple.example.com")).toBeTruthy());
    expect(afficher).toHaveBeenCalledWith(LIGNE.id);
  });

  it("« Lever l'interdiction » ouvre un dialogue qui exige le motif", async () => {
    lever.mockResolvedValue({ ok: true, id: LIGNE.id });
    await rendrePage();
    await userEvent.click(screen.getByRole("button", { name: "Lever l'interdiction" }));
    expect(screen.getByRole("dialog", { name: "Lever l'interdiction" })).toBeTruthy();

    const confirmer = screen
      .getAllByRole("button", { name: "Lever l'interdiction" })
      .at(-1) as HTMLElement;
    await userEvent.click(confirmer);
    expect(screen.getByRole("alert").textContent).toContain("motif");
    expect(lever).not.toHaveBeenCalled();

    await userEvent.type(
      screen.getByLabelText("Motif de la levée (obligatoire)"),
      "erreur de saisie",
    );
    await userEvent.click(confirmer);
    await waitFor(() => expect(lever).toHaveBeenCalledWith(LIGNE.id, "erreur de saisie"));
    expect(refresh).toHaveBeenCalled();
  });

  it("un rôle non habilité à écrire ne voit ni formulaire ni bouton de levée", async () => {
    authMock.mockResolvedValue({ user: { id: "u", role: "editor" } });
    await rendrePage();
    expect(screen.queryByRole("form", { name: "Interdire une adresse" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Lever l'interdiction" })).toBeNull();
  });

  it("refuse l'accès sans interroger la liste", async () => {
    gardeMock.mockResolvedValue({ autorise: false, role: "reader", motif: "Rôle insuffisant." });
    await rendrePage();
    expect(lister).not.toHaveBeenCalled();
  });
});
