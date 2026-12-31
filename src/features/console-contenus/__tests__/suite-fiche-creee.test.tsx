// @vitest-environment jsdom
/** m2 : après « Créer », on arrive sur la fiche ; une modification ne redirige pas. */
/* eslint-disable no-restricted-imports -- l'essai vérifie le rendu des écrans, il doit les importer */
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { CaseStudyForm } from "@/app/[locale]/(admin)/[adminPrefix]/case-studies/CaseStudyForm";
import { HelpForm } from "@/app/[locale]/(admin)/[adminPrefix]/help/HelpForm";
import { JobOfferForm } from "@/app/[locale]/(admin)/[adminPrefix]/offres-emploi/JobOfferForm";

const { push, reponse } = vi.hoisted(() => ({
  push: vi.fn(),
  reponse: { valeur: {} as Record<string, unknown> },
}));
const repondre = async () => reponse.valeur;
vi.mock("@/features/admin-help/actions", () => ({ upsertHelpArticleAction: () => repondre() }));
vi.mock("@/features/admin-case-studies/actions", () => ({
  upsertCaseStudyAction: () => repondre(),
}));
vi.mock("@/features/admin-job-offers/actions", () => ({
  upsertJobOfferAction: () => repondre(),
}));
vi.mock("@/components/admin/TiptapEditor", () => ({ TiptapEditor: () => null }));
vi.mock("next/dynamic", () => ({ default: () => () => null }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
  useParams: () => ({ adminPrefix: "a" }),
}));

beforeEach(() => push.mockReset());

describe.each([
  ["aide", () => <HelpForm categories={[]} />, "help"],
  ["cas concret", () => <CaseStudyForm />, "case-studies"],
  ["offre d'emploi", () => <JobOfferForm />, "offres-emploi"],
])("%s", (_nom, ecran, chemin) => {
  it.each([
    ["création", true, [[`/fr/a/${chemin}/n1`]]],
    ["modification", false, []],
  ])("%s", async (_cas, created, attendu) => {
    reponse.valeur = { ok: true, id: "n1", created };
    const { container } = render(ecran());
    fireEvent.submit(container.querySelector("form")!);
    await screen.findByRole("status");
    // Le message s'affiche avant l'effet qui redirige : on laisse passer les effets.
    await act(async () => {});
    await waitFor(() => expect(push.mock.calls).toEqual(attendu));
  });
});
