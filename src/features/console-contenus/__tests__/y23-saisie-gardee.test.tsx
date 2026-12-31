// @vitest-environment jsdom
/**
 * G4 : après un refus du serveur, la saisie reste à l'écran.
 * G3 : les champs anglais ne sont pas obligatoires ; un champ refusé dans l'onglet caché l'ouvre.
 */
/* eslint-disable no-restricted-imports -- l'essai vérifie le rendu des écrans, il doit les importer */
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { CaseStudyForm } from "@/app/[locale]/(admin)/[adminPrefix]/case-studies/CaseStudyForm";
import { CategoryForm } from "@/app/[locale]/(admin)/[adminPrefix]/categories/CategoryForm";
import { FAQForm } from "@/app/[locale]/(admin)/[adminPrefix]/faq/FAQForm";
import { HelpForm } from "@/app/[locale]/(admin)/[adminPrefix]/help/HelpForm";
import { JobOfferForm } from "@/app/[locale]/(admin)/[adminPrefix]/offres-emploi/JobOfferForm";

const refus = async () => ({ ok: false, error: "Refus du serveur." });
vi.mock("@/features/admin-faq/actions", () => ({ upsertFAQAction: () => refus() }));
vi.mock("@/features/admin-categories/actions", () => ({ upsertCategoryAction: () => refus() }));
vi.mock("@/features/admin-help/actions", () => ({ upsertHelpArticleAction: () => refus() }));
vi.mock("@/features/admin-case-studies/actions", () => ({ upsertCaseStudyAction: () => refus() }));
vi.mock("@/features/admin-job-offers/actions", () => ({ upsertJobOfferAction: () => refus() }));
vi.mock("@/components/admin/TiptapEditor", () => ({ TiptapEditor: () => null }));
vi.mock("next/dynamic", () => ({ default: () => () => null }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  useParams: () => ({}),
}));

const champ = (id: string) => document.getElementById(id) as HTMLInputElement;

describe("G4 : la saisie reste après un refus", () => {
  it.each([
    ["FAQ", () => <FAQForm />, "questionFr"],
    ["catégorie", () => <CategoryForm parents={[]} />, "nameFr"],
    ["offre d'emploi", () => <JobOfferForm />, "titleFr"],
    ["aide", () => <HelpForm categories={[]} />, "fr_title"],
    ["cas concret", () => <CaseStudyForm />, "sector"],
  ])("%s", async (_nom, ecran, id) => {
    render(ecran());
    fireEvent.change(champ(id), { target: { value: "Ma saisie" } });
    fireEvent.submit(champ(id).closest("form")!);
    await screen.findByText("Refus du serveur.");
    // La remise à zéro de React arrive après le rendu du refus.
    await new Promise((r) => setTimeout(r, 50));
    expect(champ(id).value).toBe("Ma saisie");
  });
});

describe("G3 : version anglaise éteinte", () => {
  it.each([
    ["aide", () => <HelpForm categories={[]} />],
    ["cas concret", () => <CaseStudyForm />],
  ])("%s : aucun champ anglais n'est obligatoire", (_nom, ecran) => {
    const { container } = render(ecran());
    expect(container.querySelectorAll('[name^="en_"][required]')).toHaveLength(0);
    expect(container.querySelectorAll('[name^="fr_"][required]').length).toBeGreaterThan(0);
  });

  it.each([
    ["aide", () => <HelpForm categories={[]} />],
    ["cas concret", () => <CaseStudyForm />],
  ])("%s : un champ refusé dans l'onglet caché ouvre l'onglet", (_nom, ecran) => {
    const { container } = render(ecran());
    // Tout ce qui précède les onglets est rempli : le premier refus est le titre français.
    for (const el of container.querySelectorAll<HTMLInputElement>("input[required]")) {
      if (!el.name.startsWith("fr_")) el.value = "valeur";
    }
    fireEvent.click(screen.getByRole("button", { name: /Contenu EN/ }));
    const panneau = champ("fr_title").closest("[data-onglet]")!;
    expect(panneau.className).toBe("admin-tab-content-hidden");
    fireEvent.invalid(champ("fr_title"));
    expect(panneau.className).toBe("admin-tab-content");
  });
});
