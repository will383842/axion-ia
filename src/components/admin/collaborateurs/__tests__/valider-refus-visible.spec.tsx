/**
 * ZE-C B2 : le refus d'« Valider et mettre en ligne » (fiche périmée après la validation de la photo)
 * s'affiche encore une fois la page rechargée : le rechargement remonte le formulaire.
 */
import { act, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  effacer: vi.fn(),
  publier: vi.fn(),
  valider: vi.fn(),
  renvoyerLien: vi.fn(),
  depublier: vi.fn(),
  creer: vi.fn(),
  modifier: vi.fn(),
  proposer: vi.fn(),
  rechercher: vi.fn(),
  retirerConsentement: vi.fn(),
  deposerPhoto: vi.fn(),
  retirerPhoto: vi.fn(),
  brouillon: vi.fn(),
  refuser: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock("@/server/actions/equipe/collaborateurs", () => ({
  creerCollaborateur: m.creer,
  depublierCollaborateur: m.depublier,
  effacerCollaborateurDefinitivement: m.effacer,
  modifierCollaborateur: m.modifier,
  proposerSlugCollaborateur: m.proposer,
  publierCollaborateur: m.publier,
  rechercherLieux: m.rechercher,
  renvoyerLienRetraitCollaborateur: m.renvoyerLien,
  retirerConsentementCollaborateur: m.retirerConsentement,
}));

vi.mock("@/server/actions/equipe/textes", () => ({ enregistrerTexteDeWill: vi.fn() }));
vi.mock("@/server/actions/equipe/photo", () => ({
  deposerPhotoAction: m.deposerPhoto,
  retirerPhotoAction: m.retirerPhoto,
}));

vi.mock("@/server/actions/equipe/a-valider", () => ({
  enregistrerEnBrouillon: m.brouillon,
  refuserFiche: m.refuser,
  validerEtPublier: m.valider,
}));

import { CollaborateurForm, type FicheInitiale } from "../CollaborateurForm";

const ID = "11111111-1111-4111-8111-111111111111";

const fiche = (over: Partial<FicheInitiale> = {}): FicheInitiale => ({
  id: ID,
  version: "2026-11-01T00:00:00.000Z",
  status: "publie",
  publishedAt: true,
  category: "developpeur",
  firstName: "Julie",
  organizationName: "",
  jobTitle: "Développeuse",
  headline: "",
  bioMd: "",
  skills: "",
  languages: "",
  websiteUrl: "",
  linkedinUrl: "",
  citySlug: "",
  departmentCode: "",
  locationLabel: "",
  showOnMap: false,
  slug: "julie",
  sortOrder: 100,
  consentPublication: true,
  consentLinkedin: false,
  consentNote: "",
  photoKind: "avatar",
  photoConsent: false,
  photoUrl256: null,
  questionnaireVersion: null,
  categoryAnswers: null,
  ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
});

describe("Valider et mettre en ligne : refus visible après rechargement", () => {
  it("le message du refus survit au remontage du formulaire (clé = version)", async () => {
    m.valider.mockResolvedValue({
      ok: false,
      erreur: "La fiche a changé depuis l'affichage : rechargez la page.",
    });
    const u = userEvent.setup();
    const { rerender } = render(
      <CollaborateurForm key="v1" initial={fiche({ status: "a_valider" })} modeValidation />,
    );
    await u.click(screen.getByRole("button", { name: "Valider et mettre en ligne" }));
    // La page serveur rechargée donne une nouvelle version, donc une nouvelle clé.
    await act(async () =>
      rerender(
        <CollaborateurForm
          key="v2"
          initial={fiche({ status: "a_valider", version: "2026-11-02T00:00:00.000Z" })}
          modeValidation
        />,
      ),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent("La fiche a changé");
  });

  it("le message n'est montré qu'une fois", async () => {
    m.valider.mockResolvedValue({ ok: false, erreur: "Fiche invalide." });
    const u = userEvent.setup();
    const { rerender } = render(
      <CollaborateurForm key="a" initial={fiche({ status: "a_valider" })} modeValidation />,
    );
    await u.click(screen.getByRole("button", { name: "Valider et mettre en ligne" }));
    // `await act` : le clic lance une transition asynchrone. Si React est au milieu de son rendu
    // (machine chargée), un `rerender` non attendu n'est pas appliqué et l'ancien écran reste.
    await act(async () =>
      rerender(
        <CollaborateurForm key="b" initial={fiche({ status: "a_valider" })} modeValidation />,
      ),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent("Fiche invalide.");
    await act(async () =>
      rerender(
        <CollaborateurForm key="c" initial={fiche({ status: "a_valider" })} modeValidation />,
      ),
    );
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it.each([
    ["Valider et mettre en ligne", m.valider],
    ["Enregistrer", m.modifier],
    ["Enregistrer en brouillon", m.brouillon],
  ])("un refus sans remontage ne réapparaît pas après « %s » réussi", async (bouton, action) => {
    const u = userEvent.setup();
    const { rerender } = render(
      <CollaborateurForm key="v1" initial={fiche({ status: "a_valider" })} modeValidation />,
    );
    // Refus qui n'a rien écrit : la version ne change pas, le formulaire n'est pas remonté.
    m.valider.mockResolvedValue({ ok: false, erreur: "Fiche invalide." });
    await u.click(screen.getByRole("button", { name: "Valider et mettre en ligne" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Fiche invalide.");
    // L'action suivante réussit : nouvelle version, donc formulaire remonté.
    action.mockResolvedValue({ ok: true, lienRetrait: "ok" });
    await u.click(await screen.findByRole("button", { name: bouton }));
    expect(await screen.findByRole("status")).toBeInTheDocument();
    await act(async () =>
      rerender(
        <CollaborateurForm
          key="v2"
          initial={fiche({ status: "a_valider", version: "2026-11-02T00:00:00.000Z" })}
          modeValidation
        />,
      ),
    );
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
