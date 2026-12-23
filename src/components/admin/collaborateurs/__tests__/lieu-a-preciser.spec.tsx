/**
 * Lieu ambigu (plusieurs communes du même nom) : le drapeau `categoryAnswers.lieu.departementAPreciser`
 * est lu par ficheInitiale, et la console « À valider » affiche le bandeau tant qu'aucun lieu n'est choisi.
 */
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("@/server/actions/equipe/collaborateurs", () => ({
  creerCollaborateur: vi.fn(),
  depublierCollaborateur: vi.fn(),
  effacerCollaborateurDefinitivement: vi.fn(),
  modifierCollaborateur: vi.fn(),
  proposerSlugCollaborateur: vi.fn(),
  publierCollaborateur: vi.fn(),
  rechercherLieux: vi.fn(),
  renvoyerLienRetraitCollaborateur: vi.fn(),
  retirerConsentementCollaborateur: vi.fn(),
}));
vi.mock("@/server/actions/equipe/textes", () => ({ enregistrerTexteDeWill: vi.fn() }));
vi.mock("@/server/actions/equipe/photo", () => ({
  deposerPhotoAction: vi.fn(),
  retirerPhotoAction: vi.fn(),
}));
vi.mock("@/server/actions/equipe/a-valider", () => ({
  enregistrerEnBrouillon: vi.fn(),
  refuserFiche: vi.fn(),
  validerEtPublier: vi.fn(),
}));

import { CollaborateurForm, type FicheInitiale } from "../CollaborateurForm";
import { ficheInitiale } from "../fiche-initiale";

const membre = (categoryAnswers: unknown, over: Record<string, unknown> = {}) =>
  ({
    id: "11111111-1111-4111-8111-111111111111",
    updatedAt: new Date("2026-11-01T00:00:00.000Z"),
    status: "a_valider",
    publishedAt: null,
    category: "apporteur",
    firstName: "Julie",
    organizationName: null,
    jobTitle: "Développeuse",
    headline: null,
    bioMd: null,
    skills: [],
    languages: [],
    websiteUrl: null,
    linkedinUrl: null,
    citySlug: null,
    departmentCode: null,
    locationLabel: "Saint-Pierre",
    showOnMap: false,
    slug: "julie",
    sortOrder: 100,
    publicationConsentAt: null,
    linkedinConsentAt: null,
    photoKind: "avatar",
    photoConsentAt: null,
    photoUrl256: null,
    questionnaireVersion: null,
    categoryAnswers,
    ...over,
  }) as never;

const BANDEAU = "Département à préciser";

describe("ficheInitiale : drapeau departementAPreciser", () => {
  it("vrai seulement si categoryAnswers.lieu.departementAPreciser === true", () => {
    expect(
      ficheInitiale(membre({ lieu: { departementAPreciser: true } })).departementAPreciser,
    ).toBe(true);
    expect(ficheInitiale(membre(null)).departementAPreciser).toBe(false);
    expect(ficheInitiale(membre({ commun: {} })).departementAPreciser).toBe(false);
    expect(
      ficheInitiale(membre({ lieu: { departementAPreciser: "oui" } })).departementAPreciser,
    ).toBe(false);
  });
});

describe("bandeau « Département à préciser »", () => {
  const initial = (over: Partial<FicheInitiale> = {}): FicheInitiale => ({
    ...ficheInitiale(membre({ lieu: { departementAPreciser: true } })),
    ...over,
  });

  it("affiché en mode validation tant qu'aucun département ni ville n'est choisi", () => {
    render(<CollaborateurForm initial={initial()} modeValidation />);
    expect(screen.getByRole("status")).toHaveTextContent(BANDEAU);
  });

  it("absent quand un département est choisi", () => {
    render(<CollaborateurForm initial={initial({ departmentCode: "67" })} modeValidation />);
    expect(screen.queryByText(new RegExp(BANDEAU))).toBeNull();
  });

  it("absent quand une ville est choisie, sans drapeau, ou hors mode validation", () => {
    const { unmount } = render(
      <CollaborateurForm initial={initial({ citySlug: "strasbourg" })} modeValidation />,
    );
    expect(screen.queryByText(new RegExp(BANDEAU))).toBeNull();
    unmount();
    const b = render(
      <CollaborateurForm initial={initial({ departementAPreciser: false })} modeValidation />,
    );
    expect(screen.queryByText(new RegExp(BANDEAU))).toBeNull();
    b.unmount();
    render(<CollaborateurForm initial={initial()} />);
    expect(screen.queryByText(new RegExp(BANDEAU))).toBeNull();
  });
});
