// @vitest-environment jsdom
/** Acompte : jamais 30 % remis en silence, et rien n'est émis sans confirmation chiffrée. */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ generer: vi.fn(), apercu: vi.fn(), refresh: vi.fn() }));

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: h.refresh }) }));
vi.mock("@/server/actions/qualiopi/facturation-hub", () => ({
  genererFactureDepuisDevisAction: (...a: unknown[]) => h.generer(...a),
  apercuFactureDepuisDevisAction: (...a: unknown[]) => h.apercu(...a),
}));

import { FacturerDevisButtons } from "./FacturerDevisButtons";

HTMLDialogElement.prototype.showModal = function showModal() {
  this.open = true;
};
HTMLDialogElement.prototype.close = function close() {
  this.open = false;
};

const props = { devisId: "d-1", dejaFactureHtCents: 0, totalDevisHtCents: 200000 };
const champ = () => screen.getByRole("textbox") as HTMLInputElement;
const acompte = () => fireEvent.click(screen.getByRole("button", { name: "Facturer l'acompte" }));

beforeEach(() => {
  h.refresh.mockReset();
  h.generer.mockReset().mockResolvedValue({ data: { numero: "F-1", chorusProRequis: false } });
  h.apercu.mockReset().mockResolvedValue({
    data: {
      pourcentage: 30,
      htCents: 60000,
      ttcCents: 72000,
      dejaFactureHtCents: 0,
      clientNom: "Société Essai",
    },
  });
});
afterEach(cleanup);

describe("FacturerDevisButtons — refus et confirmation", () => {
  it.each(["", "0", "-5", "150", "91", "30.5", "3,5", "90,5"])(
    "« %s » : refus clair, rien n'est émis",
    (v) => {
      render(<FacturerDevisButtons {...props} />);
      fireEvent.change(champ(), { target: { value: v } });
      expect(champ().value).toBe(v);
      acompte();
      expect(screen.getByText(/entre 1 et 90 %\. Aucune facture n'a été émise/)).toBeTruthy();
      expect(h.apercu).not.toHaveBeenCalled();
      expect(h.generer).not.toHaveBeenCalled();
    },
  );

  it("dit le pourcentage, le HT, le TTC et le client ; « Annuler » n'émet rien", async () => {
    render(<FacturerDevisButtons {...props} />);
    acompte();
    const dialogue = await screen.findByRole("dialog");
    const texte = (dialogue.textContent ?? "").replace(/\s/g, " ");
    expect(texte).toContain("Acompte de 30 %");
    expect(texte).toContain("600,00 € HT");
    expect(texte).toContain("720,00 € TTC");
    expect(texte).toContain("Société Essai");
    fireEvent.click(screen.getByRole("button", { name: "Annuler" }));
    expect(h.generer).not.toHaveBeenCalled();
  });

  it("la facture totale demande aussi confirmation", async () => {
    render(<FacturerDevisButtons {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "Facturer la totalité" }));
    expect(h.generer).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole("button", { name: "Émettre la facture" }));
    await vi.waitFor(() =>
      expect(h.generer).toHaveBeenCalledWith({
        devisId: "d-1",
        nature: "solde",
        montantHtConfirmeCents: 60000,
        montantTtcConfirmeCents: 72000,
        dejaFactureConfirmeCents: 0,
      }),
    );
  });
});

describe("FacturerDevisButtons — ce que dit la confirmation du solde", () => {
  const apercu = (pourcentage: number, totalite: boolean, dejaFactureHtCents = 0) =>
    h.apercu.mockResolvedValue({
      data: {
        pourcentage,
        totalite,
        htCents: 100,
        ttcCents: 120,
        dejaFactureHtCents,
        clientNom: "Société Essai",
      },
    });
  const texte = async (nom: string) => {
    fireEvent.click(screen.getByRole("button", { name: nom }));
    return ((await screen.findByRole("dialog")).textContent ?? "").replace(/\s/g, " ");
  };

  it("parts déjà facturées depuis les sessions : « Solde », pas « Totalité »", async () => {
    apercu(60, false);
    render(<FacturerDevisButtons {...props} partsDejaFacturees />);
    const dit = await texte("Facturer le solde");
    expect(dit).toContain("Solde, soit 60 % du devis");
    expect(dit).not.toContain("Totalité");
  });

  it("tout le devis : « Totalité »", async () => {
    apercu(100, true);
    render(<FacturerDevisButtons {...props} />);
    expect(await texte("Facturer la totalité")).toContain("Totalité, soit 100 % du devis");
  });

  it.each<[number, string]>([
    [0, "moins de 1 %"],
    [100, "plus de 99 %"],
  ])("reste partiel arrondi à %s : « %s »", async (pourcentage, attendu) => {
    apercu(pourcentage, false, 199999);
    render(<FacturerDevisButtons {...props} dejaFactureHtCents={199999} />);
    expect(await texte("Facturer le solde")).toContain(`Solde, soit ${attendu} du devis`);
  });
});

describe("FacturerDevisButtons — écran périmé (facture émise dans un autre onglet)", () => {
  const apercu = (dejaFactureHtCents: number) =>
    h.apercu.mockResolvedValue({
      data: {
        pourcentage: 30,
        totalite: false,
        htCents: 60000,
        ttcCents: 72000,
        dejaFactureHtCents,
        clientNom: "Société Essai",
      },
    });

  it("le total affiché n'est plus le bon : refus, écran mis à jour, puis l'acompte voulu passe", async () => {
    apercu(60000);
    const { rerender } = render(<FacturerDevisButtons {...props} />);
    acompte();
    expect(await screen.findByText(/ont changé.*Aucune facture n'a été émise/)).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(h.refresh).toHaveBeenCalledTimes(1);

    rerender(<FacturerDevisButtons {...props} dejaFactureHtCents={60000} />);
    acompte();
    fireEvent.click(await screen.findByRole("button", { name: "Émettre la facture" }));
    await vi.waitFor(() =>
      expect(h.generer).toHaveBeenCalledWith(
        expect.objectContaining({ dejaFactureConfirmeCents: 60000 }),
      ),
    );
  });

  it("refus du serveur à l'émission : le message reste et l'écran est mis à jour", async () => {
    h.generer.mockResolvedValue({ error: "Les factures de ce devis ont changé." });
    render(<FacturerDevisButtons {...props} />);
    acompte();
    fireEvent.click(await screen.findByRole("button", { name: "Émettre la facture" }));
    expect(await screen.findByText("Les factures de ce devis ont changé.")).toBeTruthy();
    expect(h.refresh).toHaveBeenCalledTimes(1);
  });

  it("refus du serveur à l'aperçu : l'écran est mis à jour", async () => {
    h.apercu.mockResolvedValue({ error: "Le palier affiché n'est plus le suivant." });
    render(<FacturerDevisButtons {...props} />);
    acompte();
    expect(await screen.findByText("Le palier affiché n'est plus le suivant.")).toBeTruthy();
    expect(h.refresh).toHaveBeenCalledTimes(1);
  });
});
