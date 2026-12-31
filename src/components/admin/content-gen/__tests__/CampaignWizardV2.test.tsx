/**
 * CONTENT-GEN-UX 2026 — Tests CampaignWizardV2 (nouvelle structure 4 étapes).
 *
 * Le wizard est devenu le POINT D'ENTRÉE unique de génération (blueprint §4.c) :
 *   Étape 1 — Quoi générer ?            (cartes de types ; « Mix équilibré » par défaut)
 *   Étape 2 — Pour qui / où ?           (verticale + villes)
 *   Étape 3 — Combien / à quel rythme ? (nom + volume + estimation coût/durée en direct)
 *   Étape 4 — Vérifier & lancer         (récap + brouillon / lancer)
 *
 * Le payload de `createCampaignFromWizard` (serviceSector/name/action/mixMode) est
 * INCHANGÉ par rapport à l'ancienne structure — seule l'UX d'étapes a évolué.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { fireEvent } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";

const createCampaignMock = vi.fn();
// Mock de la server action seule (elle chaîne next-auth → next/server, non
// importable en jsdom). Les constantes WIZARD_SECTIONS viennent de
// `campaign-wizard-constants` (module pur, pas besoin de mock).
vi.mock("@/server/actions/content-gen/campaign-wizard", () => ({
  createCampaignFromWizard: (input: unknown) => createCampaignMock(input),
}));

const toastSuccessMock = vi.fn();
const toastErrorMock = vi.fn();
vi.mock("sonner", () => ({
  toast: {
    success: (msg: string) => toastSuccessMock(msg),
    error: (msg: string) => toastErrorMock(msg),
  },
}));

const routerPushMock = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: routerPushMock }),
}));

import { CampaignWizardV2 } from "@/app/[locale]/(admin)/[adminPrefix]/content-gen/campaigns/new/_v2/CampaignWizardV2";

beforeEach(() => {
  vi.clearAllMocks();
  createCampaignMock.mockResolvedValue({ ok: true, campaignId: "camp_123", status: "draft" });
  vi.spyOn(window, "confirm").mockReturnValue(true);
});

describe("CampaignWizardV2 — CONTENT-GEN-UX 2026 (4 étapes)", () => {
  it("1 — étape 1 « Quoi générer ? » : cartes de types + bouton Suivant", () => {
    render(<CampaignWizardV2 adminPrefix="admin" />);

    expect(screen.getByText("Étape 1 — Quoi générer ?")).toBeTruthy();
    // « Pages villes » renommé « Contenu local » (landing_ville CLI-only retiré du wizard).
    expect(screen.getByText("Contenu local")).toBeTruthy();
    expect(screen.getByText("Articles de blog")).toBeTruthy();
    expect(screen.getByText("Guides piliers")).toBeTruthy();
    expect(screen.getByText("Q-R / FAQ")).toBeTruthy();
    expect(screen.getByText("Mix équilibré")).toBeTruthy();
    expect(screen.getByText("Suivant →")).toBeTruthy();
  });

  it("2 — étape 1 → 2 (mix équilibré par défaut) affiche les verticales", async () => {
    const user = userEvent.setup();
    render(<CampaignWizardV2 adminPrefix="admin" />);

    // Aucun clic requis : « Mix équilibré » (somme = 100) est l'état par défaut.
    await user.click(screen.getByText("Suivant →"));

    expect(screen.getByText("Étape 2 — Pour qui / où ?")).toBeTruthy();
    expect(screen.getByText("Audits IA")).toBeTruthy();
    expect(screen.getByText("Interventions & Formations")).toBeTruthy();
  });

  it("3 — sélection verticale → étape 3 (nom + volume)", async () => {
    const user = userEvent.setup();
    render(<CampaignWizardV2 adminPrefix="admin" />);

    await user.click(screen.getByText("Suivant →")); // 1 → 2
    await user.click(screen.getByText("Audits IA"));
    await user.click(screen.getByText("Suivant →")); // 2 → 3

    expect(screen.getByText("Étape 3 — Combien / à quel rythme ?")).toBeTruthy();
    expect(screen.getByLabelText("Nom de la campagne")).toBeTruthy();
    expect(screen.getByLabelText("Contenus par jour")).toBeTruthy();
  });

  it("4 — étape 3 affiche l'estimation coût/horizon en direct (M7)", async () => {
    const user = userEvent.setup();
    render(<CampaignWizardV2 adminPrefix="admin" />);

    await user.click(screen.getByText("Suivant →"));
    await user.click(screen.getByText("Audits IA"));
    await user.click(screen.getByText("Suivant →"));

    expect(screen.getByText("Estimation en direct")).toBeTruthy();
    expect(screen.getByText("Coût estimé")).toBeTruthy();
    // 🔴 La tuile s'appelait « Durée estimée » et affichait une CONSTANTE :
    // le volume vaut « par jour × 30 », la durée le redivisait par « par jour »,
    // donc 30 quoi qu'on saisisse. Elle nomme désormais ce qu'elle est.
    expect(screen.getByText("Horizon")).toBeTruthy();
  });

  it("5 — étape 4 « Enregistrer en brouillon » → createCampaignFromWizard + redirection", async () => {
    const user = userEvent.setup();
    render(<CampaignWizardV2 adminPrefix="admin" />);

    await user.click(screen.getByText("Suivant →")); // 1 → 2
    await user.click(screen.getByText("Audits IA"));
    await user.click(screen.getByText("Suivant →")); // 2 → 3
    await user.type(screen.getByLabelText("Nom de la campagne"), "Test campagne audits");
    await user.click(screen.getByText("Suivant →")); // 3 → 4

    expect(screen.getByText("Étape 4 — Vérifier & lancer")).toBeTruthy();

    await user.click(screen.getByText("Enregistrer en brouillon"));

    expect(createCampaignMock).toHaveBeenCalledOnce();
    const call = createCampaignMock.mock.calls[0]![0] as {
      serviceSector: string;
      name: string;
      action: string;
      mixMode: string;
    };
    expect(call.serviceSector).toBe("audits");
    expect(call.name).toBe("Test campagne audits");
    expect(call.action).toBe("draft");
    expect(call.mixMode).toBe("percentage");

    await vi.waitFor(() => {
      expect(toastSuccessMock).toHaveBeenCalled();
      expect(routerPushMock).toHaveBeenCalled();
    });
  });

  async function versEtape3(user: ReturnType<typeof userEvent.setup>, nom?: string) {
    await user.click(screen.getByText("Suivant →"));
    await user.click(screen.getByText("Audits IA"));
    await user.click(screen.getByText("Suivant →"));
    if (nom) await user.type(screen.getByLabelText("Nom de la campagne"), nom);
  }

  it("6 — le nombre par jour proposé par défaut est 5", async () => {
    const user = userEvent.setup();
    render(<CampaignWizardV2 adminPrefix="admin" />);
    await versEtape3(user);
    expect((screen.getByLabelText("Contenus par jour") as HTMLInputElement).value).toBe("5");
  });

  it("7 — 200 par jour : 9 000 $ affichés (200 x 30 x 1,50) ; 4 par jour : 180 $", async () => {
    const user = userEvent.setup();
    render(<CampaignWizardV2 adminPrefix="admin" />);
    await versEtape3(user);
    const champ = screen.getByLabelText("Contenus par jour");
    fireEvent.change(champ, { target: { value: "200" } });
    expect(screen.getAllByText(/9[\s\u202f\u00a0]000 \$/).length).toBeGreaterThan(0);
    fireEvent.change(champ, { target: { value: "4" } });
    expect(screen.getAllByText(/180 \$/).length).toBeGreaterThan(0);
    expect(screen.getByText(/Environ 1,50 \$ par contenu : estimation prudente/)).toBeTruthy();
  });

  it("8 — « Lancer » : confirmation refusée, l'action n'est pas appelée", async () => {
    const user = userEvent.setup();
    vi.spyOn(window, "confirm").mockReturnValue(false);
    render(<CampaignWizardV2 adminPrefix="admin" />);
    await versEtape3(user, "Test campagne");
    await user.click(screen.getByText("Suivant →"));
    await user.click(screen.getByText("Lancer la campagne"));
    expect(window.confirm).toHaveBeenCalledOnce();
    expect(createCampaignMock).not.toHaveBeenCalled();
  });

  it("9 — « Lancer » : confirmation acceptée, phrase entière avec nom, volume (150) et coût (225 $)", async () => {
    const user = userEvent.setup();
    render(<CampaignWizardV2 adminPrefix="admin" />);
    await versEtape3(user, "Test campagne");
    await user.click(screen.getByText("Suivant →"));
    await user.click(screen.getByText("Lancer la campagne"));
    const texte = String(
      (window.confirm as unknown as { mock: { calls: unknown[][] } }).mock.calls[0]![0],
    ).replace(/[\u202f\u00a0]/g, " ");
    // 5 par jour x 30 jours = 150 contenus ; 150 x 1,50 $ = 225 $.
    expect(texte).toBe(
      'Lancer "Test campagne" ? 5 contenus par jour, environ 150 en 30 jours, soit environ 225 $ si tout est produit. Le plafond de dépense du jour s\'applique.',
    );
    expect(createCampaignMock).toHaveBeenCalledOnce();
  });

  it("10 — date de fin avant le début : message, aucune création", async () => {
    const user = userEvent.setup();
    createCampaignMock.mockResolvedValue({
      ok: false,
      message: "La date de fin doit être après la date de début.",
    });
    render(<CampaignWizardV2 adminPrefix="admin" />);
    await versEtape3(user, "Test campagne");
    await user.click(screen.getByText("Suivant →"));
    await user.click(screen.getByText("Enregistrer en brouillon"));
    await vi.waitFor(() => {
      expect(toastErrorMock).toHaveBeenCalledWith(
        "La date de fin doit être après la date de début.",
      );
    });
    expect(routerPushMock).not.toHaveBeenCalled();
    // la saisie est gardée : on peut revenir et le nom est toujours là
    await user.click(screen.getByText("← Précédent"));
    expect((screen.getByLabelText("Nom de la campagne") as HTMLInputElement).value).toBe(
      "Test campagne",
    );
  });

  it("11 — campagne programmée : date saisie, phrase entière « elle démarrera le … » (fuseau Paris)", async () => {
    const user = userEvent.setup();
    // Fuseau du navigateur à l'ouest de Paris : la date saisie ne doit pas reculer d'un jour.
    const tzAvant = process.env.TZ;
    process.env.TZ = "America/Los_Angeles";
    try {
      createCampaignMock.mockResolvedValue({ ok: true, campaignId: "c1", status: "scheduled" });
      render(<CampaignWizardV2 adminPrefix="admin" />);
      await versEtape3(user, "Test campagne");
      fireEvent.change(screen.getByLabelText("Date de début"), { target: { value: "2027-01-15" } });
      await user.click(screen.getByText("Suivant →"));
      await user.click(screen.getByText("Lancer la campagne"));
      await vi.waitFor(() => {
        expect(toastSuccessMock).toHaveBeenCalledWith(
          "Campagne programmée : elle démarrera le 15 janvier 2027.",
        );
      });
    } finally {
      if (tzAvant === undefined) delete process.env.TZ;
      else process.env.TZ = tzAvant;
    }
  });

  it.each([
    ["Contenus par jour", "1001", "Contenus par jour : saisissez un nombre de 1 à 1000."],
    ["Contenus par jour", "-5", "Contenus par jour : saisissez un nombre de 1 à 1000."],
    ["Nom de la campagne", "x".repeat(121), "Nom de la campagne : 120 caractères au plus."],
  ])(
    "12 — %s hors bornes : refus expliqué, on reste à l'étape 3",
    async (libelle, valeur, message) => {
      const user = userEvent.setup();
      render(<CampaignWizardV2 adminPrefix="admin" />);
      await versEtape3(user, "Test campagne");
      fireEvent.change(screen.getByLabelText(libelle), { target: { value: valeur } });
      await user.click(screen.getByText("Suivant →"));
      expect(toastErrorMock).toHaveBeenCalledWith(message);
      expect(screen.getByText("Étape 3 — Combien / à quel rythme ?")).toBeTruthy();
    },
  );

  it("13 — le coût montré au récapitulatif est enregistré avec la campagne", async () => {
    const user = userEvent.setup();
    render(<CampaignWizardV2 adminPrefix="admin" />);
    await versEtape3(user, "Test campagne");
    await user.click(screen.getByText("Suivant →"));
    await user.click(screen.getByText("Enregistrer en brouillon"));
    expect(createCampaignMock.mock.calls[0]![0]).toMatchObject({ estimatedCostUsd: 225 });
  });

  it("11 — sans limite : le coût et le volume disent qu'ils portent sur 30 jours", async () => {
    const user = userEvent.setup();
    render(<CampaignWizardV2 adminPrefix="admin" />);
    await versEtape3(user, "Test campagne");
    await user.click(screen.getByLabelText(/Sans limite/i));
    expect(screen.getByText(/225 \$ pour 30 jours/)).toBeTruthy();
    expect(screen.getByText("Sans limite (estimation sur 30 jours)")).toBeTruthy();
    await user.click(screen.getByText("Suivant →"));
    expect(screen.getByText(/225 \$ pour 30 jours/)).toBeTruthy();
    expect(screen.getByText(/150 contenus sur 30 jours/)).toBeTruthy();
    await user.click(screen.getByText("Lancer la campagne"));
    expect(String(vi.mocked(window.confirm).mock.calls[0]![0])).toContain("n'a pas de limite");
  });

  it("12 — un seul contenu par jour : « 1 contenu », au singulier", async () => {
    const user = userEvent.setup();
    render(<CampaignWizardV2 adminPrefix="admin" />);
    await versEtape3(user, "Test campagne");
    fireEvent.change(screen.getByLabelText("Contenus par jour"), { target: { value: "1" } });
    await user.click(screen.getByText("Suivant →"));
    await user.click(screen.getByText("Lancer la campagne"));
    expect(String(vi.mocked(window.confirm).mock.calls[0]![0])).toContain("1 contenu par jour");
  });

  it("14 — le choix de l'étape 2 s'appelle « activité », jamais « verticale »", async () => {
    const user = userEvent.setup();
    const { container } = render(<CampaignWizardV2 adminPrefix="admin" />);
    await user.click(screen.getByText("Suivant →")); // 1 → 2
    expect(screen.getByRole("radiogroup", { name: "Activité Axion-IA" })).toBeTruthy();
    expect(screen.getByText("Activité Axion-IA *")).toBeTruthy();
    expect(container.textContent).not.toMatch(/verticale/i);
    await user.click(screen.getByText("Suivant →"));
    expect(toastErrorMock).toHaveBeenCalledWith("Choisissez une activité");
    await user.click(screen.getByText("Audits IA"));
    await user.click(screen.getByText("Suivant →")); // 2 → 3
    await user.type(screen.getByLabelText("Nom de la campagne"), "Test campagne");
    await user.click(screen.getByText("Suivant →")); // 3 → 4
    expect(screen.getByText("Activité principale")).toBeTruthy();
    expect(container.textContent).not.toMatch(/verticale/i);
  });

  it("15 — erreur inattendue : phrase simple, et la saisie est bien gardée", async () => {
    const user = userEvent.setup();
    vi.spyOn(console, "error").mockImplementation(() => {});
    createCampaignMock.mockRejectedValue(new Error("rate_limited:campaign-wizard-create:11/10"));
    render(<CampaignWizardV2 adminPrefix="admin" />);
    await versEtape3(user, "Test campagne");
    await user.click(screen.getByText("Suivant →"));
    await user.click(screen.getByText("Enregistrer en brouillon"));
    await vi.waitFor(() => {
      expect(toastErrorMock).toHaveBeenCalledWith(
        "La création n'a pas abouti. Votre saisie est gardée. Regardez la liste des campagnes avant de réessayer.",
      );
    });
    await user.click(screen.getByText("← Précédent"));
    expect((screen.getByLabelText("Nom de la campagne") as HTMLInputElement).value).toBe(
      "Test campagne",
    );
  });
});
