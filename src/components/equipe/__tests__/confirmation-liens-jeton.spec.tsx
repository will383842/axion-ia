/**
 * COR-AU11 : après une action réussie par lien personnel, Next redessine la page alors que le jeton vient
 * d'être consommé. La personne doit lire la CONFIRMATION, pas « Ce lien n'est plus valable ».
 * On monte les vraies pages, puis on rejoue ce second rendu serveur dans les deux ordres possibles.
 */
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  lireLienRetrait: vi.fn(),
  lireInvitation: vi.fn(),
  retirer: vi.fn(),
  envoyer: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("next-intl/server", () => ({ setRequestLocale: vi.fn() }));
vi.mock("@/i18n/routing", () => ({ routing: { locales: ["fr", "en"] } }));
vi.mock("next/dynamic", () => ({ default: () => () => null }));
vi.mock("@/server/equipe/retrait/retrait", () => ({
  SUITE_MESSAGE_NEUTRE_RETRAIT: "Suite neutre retrait.",
  lireLienRetrait: m.lireLienRetrait,
}));
vi.mock("@/server/equipe/questionnaire/questionnaire", () => ({
  MESSAGE_NEUTRE: "Message neutre questionnaire.",
  SUITE_MESSAGE_NEUTRE: "Suite neutre questionnaire.",
  lireInvitation: m.lireInvitation,
}));
vi.mock("@/server/actions/equipe/retrait", () => ({ retirerParLienAction: m.retirer }));
vi.mock("@/server/actions/equipe/questionnaire", () => ({
  envoyerQuestionnaireAction: m.envoyer,
}));

import QuestionnaireEquipePage from "@/app/[locale]/equipe/questionnaire/[jeton]/page";
import RetraitEquipePage from "@/app/[locale]/equipe/retrait/[jeton]/page";

const JETON = "j".repeat(43);
const props = { params: Promise.resolve({ locale: "fr", jeton: JETON }) };
const LIEN_MORT = "Ce lien n'est plus valable.";

const CAS = [
  {
    nom: "retrait total",
    page: () => RetraitEquipePage(props) as Promise<ReactElement>,
    lecture: m.lireLienRetrait,
    ouverte: { etat: "ok", peutRetirerPhoto: true, peutRetirerLinkedin: true },
    action: m.retirer,
    reussite: { etat: "fait", portee: "total" },
    confirmation: "Votre page web est retirée du site. Elle n'est plus visible.",
  },
  {
    nom: "questionnaire",
    page: () => QuestionnaireEquipePage(props) as Promise<ReactElement>,
    lecture: m.lireInvitation,
    ouverte: {
      etat: "ok",
      invitation: { id: "i", categorie: "apporteur", version: "v1", questions: [] },
    },
    action: m.envoyer,
    reussite: { etat: "recu", photo: "aucune" },
    confirmation: "Merci, votre fiche sera relue avant sa mise en ligne.",
  },
] as const;

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe.each(CAS)("lien personnel, $nom", (c) => {
  /** Ouvre la page, envoie le formulaire ; l'action reste en attente jusqu'à `repondre`. */
  async function ouvrirEtEnvoyer() {
    let repondre: (etat: unknown) => void = () => undefined;
    c.action.mockReturnValue(new Promise((r) => (repondre = r)));
    c.lecture.mockResolvedValue(c.ouverte);
    const vue = render(await c.page());
    await act(async () => {
      fireEvent.submit(vue.container.querySelector("form")!);
    });
    expect(c.action).toHaveBeenCalledTimes(1);
    return {
      vue,
      repondre: (etat: unknown) => act(async () => repondre(etat)),
      /** Second rendu serveur : le jeton vient d'être consommé. */
      redessiner: async () => {
        c.lecture.mockResolvedValue({ etat: "neutre" });
        const suite = await c.page();
        await act(async () => vue.rerender(suite));
      },
    };
  }

  it("la page redessinée APRÈS la réponse garde la confirmation", async () => {
    const { repondre, redessiner } = await ouvrirEtEnvoyer();
    await repondre(c.reussite);
    await redessiner();
    expect(screen.getByRole("status").textContent).toContain(c.confirmation);
    expect(screen.queryByText(LIEN_MORT)).toBeNull();
    expect(document.querySelector("form")).toBeNull();
  });

  it("la page redessinée AVANT la réponse ne montre jamais « plus valable », puis confirme", async () => {
    const { repondre, redessiner } = await ouvrirEtEnvoyer();
    await redessiner();
    expect(screen.queryByText(LIEN_MORT)).toBeNull();
    await repondre(c.reussite);
    expect(screen.getByRole("status").textContent).toContain(c.confirmation);
    expect(screen.queryByText(LIEN_MORT)).toBeNull();
  });

  it("un échec sur un lien mort entre-temps dit « plus valable », sans confirmation", async () => {
    const { repondre, redessiner } = await ouvrirEtEnvoyer();
    await repondre({ etat: "erreur", message: "Réessayez." });
    await redessiner();
    expect(screen.getByRole("heading", { name: LIEN_MORT })).toBeTruthy();
    expect(screen.queryByText(c.confirmation)).toBeNull();
  });

  it("ouvrir ou recharger un lien consommé : message neutre, ni formulaire ni confirmation ni jeton", async () => {
    c.lecture.mockResolvedValue({ etat: "neutre" });
    const { container } = render(await c.page());
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(LIEN_MORT);
    expect(container.querySelector("form")).toBeNull();
    expect(screen.queryByText(c.confirmation)).toBeNull();
    expect(container.innerHTML).not.toContain(JETON);
  });
});
