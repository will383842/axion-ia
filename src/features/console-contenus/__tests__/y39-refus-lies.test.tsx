// @vitest-environment jsdom
/** Y39 : un refus du serveur est relié à son champ (aria, focus) ; anglais gardé annoncé. */
/* eslint-disable no-restricted-imports -- l'essai vérifie le rendu des écrans, il doit les importer */
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { BlogForm } from "@/app/[locale]/(admin)/[adminPrefix]/blog/BlogForm";
import { CaseStudyForm } from "@/app/[locale]/(admin)/[adminPrefix]/case-studies/CaseStudyForm";
import { CategoryForm } from "@/app/[locale]/(admin)/[adminPrefix]/categories/CategoryForm";
import { FAQForm } from "@/app/[locale]/(admin)/[adminPrefix]/faq/FAQForm";
import { HelpForm } from "@/app/[locale]/(admin)/[adminPrefix]/help/HelpForm";
import { JobOfferForm } from "@/app/[locale]/(admin)/[adminPrefix]/offres-emploi/JobOfferForm";

const reponse = vi.hoisted(() => ({ valeur: {} as Record<string, unknown> }));
const repondre = async () => reponse.valeur;
vi.mock("@/features/admin-blog/actions", () => ({ upsertArticleAction: () => repondre() }));
vi.mock("@/features/admin-faq/actions", () => ({ upsertFAQAction: () => repondre() }));
vi.mock("@/features/admin-categories/actions", () => ({ upsertCategoryAction: () => repondre() }));
vi.mock("@/features/admin-help/actions", () => ({ upsertHelpArticleAction: () => repondre() }));
vi.mock("@/features/admin-case-studies/actions", () => ({
  upsertCaseStudyAction: () => repondre(),
}));
vi.mock("@/features/admin-job-offers/actions", () => ({
  upsertJobOfferAction: () => repondre(),
}));
vi.mock("@/components/admin/TiptapEditor", () => ({
  TiptapEditor: ({ name }: { name: string }) => (
    <div className="tiptap-wrapper">
      <input type="hidden" name={`${name}_html`} />
      <div role="textbox" tabIndex={0} data-editeur={name} />
    </div>
  ),
}));
vi.mock("next/dynamic", () => ({ default: () => () => null }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  useParams: () => ({}),
}));

const par = (selecteur: string) => () => document.querySelector<HTMLElement>(selecteur)!;

async function envoyer(container: HTMLElement) {
  fireEvent.submit(container.querySelector("form")!);
  return screen.findByRole("alert");
}

async function verifierLien(cible: HTMLElement, message: HTMLElement) {
  await waitFor(() => expect(document.activeElement).toBe(cible));
  expect(cible.getAttribute("aria-invalid")).toBe("true");
  // Le message est repris sous le champ : c'est lui qui le décrit, pas celui du bas.
  const sous = document.getElementById(`${message.id}-champ`)!;
  expect(sous.textContent).toBe(message.textContent);
  expect((cible.closest(".admin-field") ?? cible.parentElement)!.contains(sous)).toBe(true);
  const decrit = cible.getAttribute("aria-describedby")!.split(" ");
  expect(decrit).toContain(sous.id);
  expect(decrit).not.toContain(message.id);
  // Jamais annoncé deux fois : caché à la lecture linéaire, sans région vivante.
  expect(sous.getAttribute("aria-hidden")).toBe("true");
  expect(sous.getAttribute("role")).toBeNull();
  expect(sous.hasAttribute("aria-live")).toBe(false);
  expect(screen.getAllByRole("alert")).toHaveLength(1);
}

beforeEach(() => {
  reponse.valeur = {};
});

describe.each([
  ["FAQ", () => <FAQForm />, "questionFr", par("#questionFr")],
  ["catégorie", () => <CategoryForm parents={[]} />, "nameFr", par("#nameFr")],
  ["offre d'emploi", () => <JobOfferForm />, "titleFr", par("#titleFr")],
  ["aide", () => <HelpForm categories={[]} />, "fr_body_html", par('[data-editeur="fr_body"]')],
  ["cas concret", () => <CaseStudyForm />, "resultsJson", par("#resultsJson")],
  ["blog", () => <BlogForm authors={[]} categories={[]} tags={[]} />, "en_slug", par("#en_slug")],
])("%s", (_nom, ecran, champ, cible) => {
  it("relie le refus au champ et y place le focus", async () => {
    reponse.valeur = { ok: false, error: "Refus du serveur.", champ, onglet: "en" };
    const { container } = render(ecran());
    const message = await envoyer(container);
    await verifierLien(cible(), message);
  });
});

it("un refus suivant sans champ retire la marque", async () => {
  reponse.valeur = { ok: false, error: "Refus 1.", champ: "questionFr" };
  const { container } = render(<FAQForm />);
  await verifierLien(par("#questionFr")(), await envoyer(container));
  reponse.valeur = { ok: false, error: "Refus 2." };
  fireEvent.submit(container.querySelector("form")!);
  await screen.findByText("Refus 2.");
  // La marque part dans un effet, parfois juste après l'affichage du message.
  await waitFor(() => {
    expect(par("#questionFr")().hasAttribute("aria-invalid")).toBe(false);
    expect(par("#questionFr")().hasAttribute("aria-describedby")).toBe(false);
  });
  // Sans champ désigné, plus rien sous le champ : un seul « Refus 2. » à l'écran.
  expect(screen.getAllByText(/Refus [12]\./)).toHaveLength(1);
});

describe.each([
  ["aide", () => <HelpForm categories={[]} />],
  ["cas concret", () => <CaseStudyForm />],
])("%s : anglais vidé", (_nom, ecran) => {
  it.each([true, false])("version gardée annoncée : %s", async (anglaisGarde) => {
    reponse.valeur = { ok: true, id: "x", created: false, anglaisGarde };
    const { container } = render(ecran());
    fireEvent.submit(container.querySelector("form")!);
    const etat = await screen.findByRole("status");
    expect(etat.textContent?.includes("L'ancienne version anglaise est gardée.")).toBe(
      anglaisGarde,
    );
  });
});
