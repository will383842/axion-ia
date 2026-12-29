/** Bloc « Présentation sur le site » : une femme ou un homme, depuis la fiche d'un collaborateur. */
import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ accord: vi.fn(), modifier: vi.fn(), refresh: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: m.refresh, push: vi.fn() }),
  usePathname: () => "/fr/p/collaborateurs/m1",
}));
vi.mock("@/server/actions/equipe/collaborateurs", () => ({
  choisirAccordCollaborateur: m.accord,
  modifierCollaborateur: m.modifier,
  creerCollaborateur: vi.fn(),
  depublierCollaborateur: vi.fn(),
  effacerCollaborateurDefinitivement: vi.fn(),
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

const V1 = "2026-11-01T00:00:00.000Z";
const V2 = "2026-11-02T00:00:00.000Z";
const fiche = (over: Partial<FicheInitiale> = {}): FicheInitiale => ({
  id: "11111111-1111-4111-8111-111111111111",
  version: V1,
  status: "brouillon",
  publishedAt: false,
  category: "apporteur",
  firstName: "Camille",
  organizationName: "",
  jobTitle: "Collaborateur",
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
  slug: "camille",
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

const femme = () => screen.getByRole("radio", { name: "Une femme (collaboratrice)" });
const homme = () => screen.getByRole("radio", { name: "Un homme (collaborateur)" });
const bloc = () => screen.getByRole("group", { name: "Présentation sur le site" });
const boutonBloc = () =>
  screen.getByRole("button", { name: "Enregistrer", description: /présentation/i });

beforeEach(() => {
  vi.clearAllMocks();
  m.accord.mockResolvedValue({ ok: true, version: V2 });
  m.modifier.mockResolvedValue({ ok: true, slug: "camille" });
});

describe("Présentation sur le site", () => {
  it("absent pour une autre catégorie et pour une fiche pas encore créée", () => {
    const { unmount } = render(<CollaborateurForm initial={fiche({ category: "developpeur" })} />);
    expect(screen.queryByRole("group", { name: "Présentation sur le site" })).toBeNull();
    unmount();
    const { id: _id, ...neuve } = fiche();
    render(<CollaborateurForm initial={neuve} />);
    expect(screen.queryByRole("group", { name: "Présentation sur le site" })).toBeNull();
  });

  it("sans réponse : « Pas encore précisé », bouton inactif", () => {
    render(<CollaborateurForm initial={fiche()} />);
    expect(bloc().textContent).toContain("Pas encore précisé");
    expect(femme()).not.toBeChecked();
    expect(homme()).not.toBeChecked();
    expect(boutonBloc()).toBeDisabled();
  });

  it("enregistre le choix, puis le grand formulaire part avec la nouvelle version", async () => {
    const u = userEvent.setup();
    render(<CollaborateurForm initial={fiche()} />);
    await u.click(femme());
    await u.click(boutonBloc());
    expect(m.accord).toHaveBeenCalledWith(fiche().id, "collaboratrice", V1);
    expect((await screen.findByRole("status")).textContent).toContain("enregistrée");
    expect(bloc().textContent).toContain("Actuellement : une femme");
    expect(m.refresh).toHaveBeenCalled();
    await u.click(screen.getAllByRole("button", { name: "Enregistrer" }).at(-1)!);
    expect(m.modifier.mock.calls[0]![2]).toBe(V2);
    expect(m.modifier.mock.calls[0]![1]).not.toHaveProperty("categoryAnswers");
  });

  it("rechargement avec la nouvelle version : message gardé, saisie non enregistrée gardée", async () => {
    const u = userEvent.setup();
    const { rerender } = render(<CollaborateurForm key={V1} initial={fiche()} />);
    await u.type(screen.getByLabelText("Accroche"), "Texte en cours");
    await u.click(homme());
    await u.click(boutonBloc());
    await screen.findByRole("status");
    rerender(
      <CollaborateurForm
        key={V2}
        initial={fiche({
          version: V2,
          categoryAnswers: { commun: { presenteeComme: "collaborateur" } },
        })}
      />,
    );
    expect(screen.getByLabelText("Accroche")).toHaveValue("Texte en cours");
    expect(screen.getByRole("status").textContent).toContain("enregistrée");
    expect(bloc().textContent).toContain("Actuellement : un homme");
    await u.click(screen.getAllByRole("button", { name: "Enregistrer" }).at(-1)!);
    expect(m.modifier.mock.calls[0]![2]).toBe(V2);
  });

  it("refus : le message d'erreur s'affiche, la version ne bouge pas", async () => {
    m.accord.mockResolvedValue({ ok: false, erreur: "La fiche a changé entre-temps." });
    const u = userEvent.setup();
    render(<CollaborateurForm initial={fiche()} />);
    await u.click(femme());
    await u.click(boutonBloc());
    expect((await screen.findByRole("alert")).textContent).toContain("changé");
    await u.click(screen.getAllByRole("button", { name: "Enregistrer" }).at(-1)!);
    expect(m.modifier.mock.calls[0]![2]).toBe(V1);
  });
});
