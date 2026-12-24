import { createEvent, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { marquer } = vi.hoisted(() => ({ marquer: vi.fn() }));
vi.mock("@/server/actions/content-gen/marquer-alerte-seo", () => ({
  marquerAlerteSeoAction: (...a: unknown[]) => marquer(...a),
}));

import { AlertesSeoEtats } from "../_v2/AlertesSeoEtats";

const lignes = [
  {
    cle: "robots-txt-modifie:2026-12-15T08:00:00Z",
    titre: "robots.txt a changé",
    etat: "en_cours" as const,
    renvois: 2,
    derniereLe: "2026-12-16T10:00:00Z",
  },
];

describe("AlertesSeoEtats", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("« Vue » : un clic, confirmation visible", async () => {
    marquer.mockResolvedValue({ ok: true, fausses: 0 });
    render(<AlertesSeoEtats lignes={lignes} />);
    fireEvent.click(screen.getByRole("button", { name: "Vue" }));
    expect(await screen.findByRole("status")).toHaveTextContent("marquée « vue »");
    expect(marquer).toHaveBeenCalledWith(lignes[0]!.cle, "vue");
  });

  it("« Fausse alerte » demande une confirmation avant d'écrire", async () => {
    marquer.mockResolvedValue({ ok: true, fausses: 1 });
    render(<AlertesSeoEtats lignes={lignes} />);
    fireEvent.click(screen.getByRole("button", { name: "Fausse alerte" }));
    expect(marquer).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /Confirmer : fausse alerte/ }));
    await waitFor(() => expect(marquer).toHaveBeenCalledWith(lignes[0]!.cle, "fausse"));
    expect(await screen.findByRole("status")).toHaveTextContent("fausse alerte");
  });

  it("refus ou exception : l'erreur est affichée, rien n'est annoncé comme fait", async () => {
    marquer.mockResolvedValueOnce({ ok: false, status: 403, message: "Droits insuffisants" });
    render(<AlertesSeoEtats lignes={lignes} />);
    fireEvent.click(screen.getByRole("button", { name: "Vue" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Droits insuffisants");
    // Le bouton reste désactivé tant que le premier envoi n'est pas soldé : un clic trop tôt est perdu.
    await waitFor(() => expect(screen.getByRole("button", { name: "Vue" })).toBeEnabled());
    marquer.mockRejectedValueOnce(new Error("réseau"));
    fireEvent.click(screen.getByRole("button", { name: "Vue" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("a échoué"));
    expect(screen.queryByRole("status")).toBeNull();
  });
});

describe("double clic", () => {
  it("un double clic sur « Réglée » ne vaut pas confirmation : rien n'est envoyé", () => {
    marquer.mockClear();
    render(<AlertesSeoEtats lignes={lignes} />);
    const bouton = screen.getByRole("button", { name: "Réglée" });
    fireEvent.click(bouton, { detail: 1 });
    fireEvent.click(screen.getByRole("button", { name: "Confirmer : réglée" }), { detail: 2 });
    expect(marquer).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Confirmer : réglée" })).toBeDefined();
  });

  it("au doigt : un second appui trop rapproché (`detail` 1) ne confirme pas, un appui posé confirme", async () => {
    marquer.mockReset().mockResolvedValue({ ok: true, fausses: 0 });
    render(<AlertesSeoEtats lignes={lignes} />);
    const appui = (nom: string, instant: number) => {
      const ev = createEvent.click(screen.getByRole("button", { name: nom }), { detail: 1 });
      Object.defineProperty(ev, "timeStamp", { value: instant });
      fireEvent(screen.getByRole("button", { name: nom }), ev);
    };
    appui("Réglée", 1000);
    appui("Confirmer : réglée", 1200);
    expect(marquer).not.toHaveBeenCalled();
    appui("Confirmer : réglée", 1900);
    await waitFor(() => expect(marquer).toHaveBeenCalledWith(lignes[0]!.cle, "reglee"));
  });

  it("au clavier : Entrée gardée enfoncée ne confirme pas ; un nouvel appui confirme", async () => {
    marquer.mockReset().mockResolvedValue({ ok: true, fausses: 0 });
    render(<AlertesSeoEtats lignes={lignes} />);
    fireEvent.click(screen.getByRole("button", { name: "Réglée" }), { detail: 0 });
    const confirmer = screen.getByRole("button", { name: "Confirmer : réglée" });
    // `false` = action par défaut (le clic) empêchée.
    expect(fireEvent.keyDown(confirmer, { key: "Enter", repeat: true })).toBe(false);
    expect(fireEvent.keyDown(confirmer, { key: "Enter", repeat: false })).toBe(true);
    expect(fireEvent.keyDown(confirmer, { key: "Tab", repeat: true })).toBe(true);
    fireEvent.click(confirmer, { detail: 0 });
    await waitFor(() => expect(marquer).toHaveBeenCalledTimes(1));
  });
});
