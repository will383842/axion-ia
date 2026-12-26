/** La page « E-mails à valider » : ce que le menu « Nature d'email » propose réellement. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

const h = vi.hoisted(() => ({
  reglages: [] as { id: string; scope: string; template: string; mode: string; client: null }[],
  supprimer: vi.fn(async () => ({ data: { id: "r" } })),
}));

vi.mock("@/env", () => ({ env: {} }));
vi.mock("next/navigation", () => ({ redirect: vi.fn(), useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "u-1", role: "super_admin" } }) }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    emailOutbox: { findMany: async () => [] },
    emailAutomationSetting: { findMany: async () => h.reglages },
    client: { findMany: async () => [{ id: "c-1", raisonSociale: "Client fictif" }] },
  },
}));
vi.mock("@/server/actions/qualiopi/email-outbox", () => ({
  apercuEmailEnAttenteAction: vi.fn(),
  approuverEmailAction: vi.fn(),
  refuserEmailAction: vi.fn(),
  definirReglageEmailAction: vi.fn(),
  supprimerReglageEmailAction: h.supprimer,
}));
vi.mock("@/components/admin/qualiopi/EmailsIssueInconnue", () => ({
  EmailsIssueInconnue: () => null,
}));
vi.mock("@/server/relances/reponse-relance-garee", () => ({
  lireReponsesSurRelancesGarees: async () => new Map(),
}));
vi.mock("@/components/admin/qualiopi/emails-devis-details", () => ({
  estEnvoiDevis: () => false,
  construireApercu: () => [],
  lireDetailsDevis: async () => new Map(),
  messageDejaSaisi: () => "",
  presenterDevis: () => null,
}));

import EmailsAValiderPage from "../page";
import { TEMPLATES_AJOUTES, TEMPLATES_REGLABLES } from "@/server/email/templates-reglables";

afterEach(() => {
  cleanup();
  h.reglages = [];
});

async function afficher(): Promise<void> {
  render(await EmailsAValiderPage({ params: Promise.resolve({ locale: "fr", adminPrefix: "x" }) }));
}

const nature = () => screen.getByLabelText(/Nature d/) as HTMLSelectElement;
const proposes = () =>
  Array.from(nature().options)
    .map((o) => o.value)
    .filter((v) => v !== "");

describe("menu « Nature d'email »", () => {
  it("portée « Tous les clients » : la liste finale, ajouts compris", async () => {
    await afficher();
    expect(proposes()).toEqual([...TEMPLATES_REGLABLES]);
    expect(proposes()).toEqual(
      expect.arrayContaining([
        "avis-recu",
        "chatbot-demande-transmise",
        "podcast-demande-recue",
        "roi-report",
      ]),
    );
    expect(proposes()).not.toContain("devis-code-signature");
  });

  it("portée « Un client précis » : aucun ajout, et un ajout déjà choisi est oublié", async () => {
    await afficher();
    fireEvent.change(nature(), { target: { value: "avis-recu" } });
    fireEvent.change(screen.getByLabelText("Portée"), { target: { value: "client" } });
    expect(nature().value).toBe("");
    expect(proposes()).toEqual(TEMPLATES_REGLABLES.filter((t) => !TEMPLATES_AJOUTES.includes(t)));
  });

  it.each(["devis-code-signature", "apporteur-email-a-confirmer", "audit-confirmed"])(
    "règle déjà enregistrée sur %s, retiré du menu : visible et supprimable",
    async (template) => {
      h.reglages = [{ id: "r", scope: "global", template, mode: "validation", client: null }];
      await afficher();
      const retirer = screen.getByRole("button", { name: /^Retirer la règle/ });
      expect(retirer.getAttribute("aria-label")).not.toContain(template);
      fireEvent.click(retirer);
      await vi.waitFor(() => expect(h.supprimer).toHaveBeenCalledWith({ id: "r" }));
    },
  );
});
