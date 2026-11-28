/**
 * @vitest-environment jsdom
 *
 * D8B — point 3 : un échec d'envoi du lien de retrait (e-mail) doit s'afficher dans l'interface,
 * au lieu d'un succès silencieux. La publication reste un succès ; le message dit ce qui s'est
 * passé pour le lien.
 */
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const m = vi.hoisted(() => ({
  publier: vi.fn(),
  validerEtPublier: vi.fn(),
  push: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: m.push, refresh: m.refresh, replace: vi.fn() }),
}));
vi.mock("@/server/actions/equipe/collaborateurs", () => ({
  creerCollaborateur: vi.fn(),
  depublierCollaborateur: vi.fn(),
  effacerCollaborateurDefinitivement: vi.fn(),
  modifierCollaborateur: vi.fn(),
  proposerSlugCollaborateur: vi.fn(),
  publierCollaborateur: m.publier,
  rechercherLieux: vi.fn(),
  retirerConsentementCollaborateur: vi.fn(),
}));
vi.mock("@/server/actions/equipe/photo", () => ({
  deposerPhotoAction: vi.fn(),
  retirerPhotoAction: vi.fn(),
}));
vi.mock("@/server/actions/equipe/a-valider", () => ({
  enregistrerEnBrouillon: vi.fn(),
  refuserFiche: vi.fn(),
  validerEtPublier: m.validerEtPublier,
}));

import { CollaborateurForm, type FicheInitiale } from "../CollaborateurForm";

const ID = "11111111-1111-4111-8111-111111111111";

const initial: FicheInitiale = {
  id: ID,
  version: "2026-11-01T00:00:00.000Z",
  status: "brouillon",
  publishedAt: false,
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
};

beforeEach(() => {
  vi.clearAllMocks();
  m.publier.mockResolvedValue({ ok: true, slug: "julie", lienRetrait: "envoye" });
});

describe("CollaborateurForm — publication et lien de retrait", () => {
  it("annonce l'envoi du lien quand l'e-mail est parti", async () => {
    const utilisateur = userEvent.setup();
    render(<CollaborateurForm initial={initial} />);
    await utilisateur.click(screen.getByRole("button", { name: "Publier" }));
    expect(
      await screen.findByText("Fiche publiée. Le lien de retrait a été envoyé à la personne."),
    ).toBeTruthy();
  });

  it("affiche un message clair quand l'envoi du lien a échoué (plus de succès silencieux)", async () => {
    m.publier.mockResolvedValue({ ok: true, slug: "julie", lienRetrait: "echec_envoi" });
    const utilisateur = userEvent.setup();
    render(<CollaborateurForm initial={initial} />);
    await utilisateur.click(screen.getByRole("button", { name: "Publier" }));
    expect(
      await screen.findByText(
        "Fiche publiée, mais l'envoi du lien de retrait par e-mail a échoué. Réessayez plus tard.",
      ),
    ).toBeTruthy();
  });

  it("signale aussi l'absence d'adresse e-mail (le lien n'est pas parti)", async () => {
    m.publier.mockResolvedValue({ ok: true, slug: "julie", lienRetrait: "sans_email" });
    const utilisateur = userEvent.setup();
    render(<CollaborateurForm initial={initial} />);
    await utilisateur.click(screen.getByRole("button", { name: "Publier" }));
    expect(
      await screen.findByText(
        "Fiche publiée. Aucune adresse e-mail n'est enregistrée pour cette fiche : le lien de retrait n'a pas pu être envoyé.",
      ),
    ).toBeTruthy();
  });
});
