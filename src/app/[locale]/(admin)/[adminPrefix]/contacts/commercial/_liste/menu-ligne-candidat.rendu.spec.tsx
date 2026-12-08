// Le menu ⋯ d'une ligne : ce qui est PROPOSÉ et ce qui s'affiche quand le serveur refuse.
// Rendu réel (testing-library), pas une lecture de source.

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { dossierOuvert } from "@/lib/commercial-application/dossier-ouvert";

const refresh = vi.fn();
const classer = vi.fn();
const archiver = vi.fn();
const corbeille = vi.fn();

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/features/admin-submissions/reply-actions", () => ({
  archiveSubmissionAction: (...a: unknown[]) => archiver(...a),
  unarchiveSubmissionAction: vi.fn(),
  classerSansSuiteAction: (...a: unknown[]) => classer(...a),
  remettreATraiterAction: vi.fn(),
  softDeleteSubmissionAction: (...a: unknown[]) => corbeille(...a),
  restoreSubmissionAction: vi.fn(),
}));
vi.mock("@/features/admin-submissions/actions", () => ({ eraseSubmissionAction: vi.fn() }));

import { MenuLigneCandidat } from "./MenuLigneCandidat";

function monter(props: Partial<React.ComponentProps<typeof MenuLigneCandidat>> = {}) {
  return render(
    <MenuLigneCandidat
      id="s1"
      nom="Marie Durand"
      archive={false}
      sansSuite={false}
      corbeille={false}
      peutEffacer
      {...props}
    />,
  );
}
const ouvrir = () => fireEvent.click(screen.getByRole("button", { name: /Plus d'actions/ }));

beforeEach(() => {
  archiver.mockResolvedValue({ ok: true });
  classer.mockResolvedValue({ ok: true });
  corbeille.mockResolvedValue({ ok: true });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("menu d'une ligne", () => {
  it("dossier ouvert : ni corbeille, ni effacement, ni « classer sans suite »", () => {
    monter({ dossierOuvert: true });
    ouvrir();
    expect(screen.getByRole("button", { name: "Archiver" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /corbeille/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /Classer sans suite/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Supprimer|effacer/i })).toBeNull();
    expect(screen.getByText("Dossier ouvert : archiver seulement")).toBeTruthy();
  });

  it("dossier ouvert dans la corbeille : pas de suppression définitive", () => {
    monter({ dossierOuvert: true, corbeille: true });
    expect(screen.getByRole("button", { name: "Restaurer" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Supprimer définitivement/ })).toBeNull();
  });

  it("une personne retenue sans contrat n'a pas de corbeille (même règle que le serveur)", () => {
    const ouvertPourRetenu = dossierOuvert({ type: "retenu-sans-contrat" }, null);
    expect(ouvertPourRetenu).toBe(true);
    monter({ dossierOuvert: ouvertPourRetenu });
    ouvrir();
    expect(screen.queryByRole("button", { name: /corbeille/i })).toBeNull();
  });

  it("sans dossier : corbeille et « classer sans suite » sont proposés", () => {
    monter();
    ouvrir();
    expect(screen.getByRole("button", { name: /Mettre à la corbeille/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Classer sans suite/ })).toBeTruthy();
  });

  it("un refus {ok:false, message} du serveur s'affiche tel quel", async () => {
    classer.mockResolvedValue({ ok: false, message: "Candidat retenu : archivez la fiche" });
    monter();
    ouvrir();
    fireEvent.click(screen.getByRole("button", { name: /Classer sans suite/ }));
    const alerte = await screen.findByRole("alert");
    expect(alerte.textContent).toContain("Candidat retenu : archivez la fiche");
  });

  it("le menu se ferme après une action, avec Échap et au clic extérieur", async () => {
    monter();
    ouvrir();
    fireEvent.click(screen.getByRole("button", { name: "Archiver" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Archiver" })).toBeNull());
    expect(archiver).toHaveBeenCalledWith("s1");

    ouvrir();
    expect(screen.getByRole("button", { name: "Archiver" })).toBeTruthy();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("button", { name: "Archiver" })).toBeNull();

    ouvrir();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole("button", { name: "Archiver" })).toBeNull();
  });

  it("pas de rôle menu/menuitem (aucune navigation aux flèches n'est promise)", () => {
    monter();
    ouvrir();
    expect(screen.queryByRole("menu")).toBeNull();
    expect(screen.queryAllByRole("menuitem")).toHaveLength(0);
  });
});
