/**
 * AU14 : une action serveur qui LÈVE (réseau coupé, panne) ne fait jamais tomber l'écran. Un message
 * français s'affiche, sans détail technique, et la saisie reste à l'écran.
 */
import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ action: vi.fn(), refresh: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: m.refresh, push: vi.fn() }),
  usePathname: () => "/fr/p/collaborateurs/m1",
}));
vi.mock("@/server/actions/equipe/collaborateurs", () => ({
  creerCollaborateur: m.action,
  depublierCollaborateur: m.action,
  effacerCollaborateurDefinitivement: m.action,
  modifierCollaborateur: m.action,
  proposerSlugCollaborateur: m.action,
  publierCollaborateur: m.action,
  rechercherLieux: m.action,
  renvoyerLienRetraitCollaborateur: m.action,
  retirerConsentementCollaborateur: m.action,
  basculerPointCarte: m.action,
}));
vi.mock("@/server/actions/equipe/textes", () => ({ enregistrerTexteDeWill: m.action }));
vi.mock("@/server/actions/equipe/photo", () => ({
  deposerPhotoAction: m.action,
  retirerPhotoAction: m.action,
}));
vi.mock("@/server/actions/equipe/photo-apporteur", () => ({
  photoARefaire: m.action,
  validerPhoto: m.action,
}));
vi.mock("@/server/actions/equipe/a-valider", () => ({
  enregistrerEnBrouillon: m.action,
  refuserFiche: m.action,
  validerEtPublier: m.action,
}));
vi.mock("@/server/actions/equipe/invitations", () => ({
  envoyerQuestionnaireAction: m.action,
  renvoyerQuestionnaireAction: m.action,
  revoquerQuestionnaireAction: m.action,
}));

import { MESSAGE_ERREUR_SERVEUR, MESSAGE_HORS_LIGNE } from "@/features/apporteurs-reseau/appel-sur";

import { CollaborateurForm, type FicheInitiale } from "../CollaborateurForm";
import { InvitationsQuestionnaire } from "../InvitationsQuestionnaire";
import { PhotoApporteurDecision } from "../PhotoApporteurDecision";
import { PointCarteSwitch } from "../PointCarteSwitch";
import { TextesDeLaPage } from "../TextesDeLaPage";

const ID = "11111111-1111-4111-8111-111111111111";
const fiche = (over: Partial<FicheInitiale> = {}): FicheInitiale => ({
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
  ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  m.action.mockRejectedValue(new Error("détail technique secret"));
});
afterEach(() => vi.unstubAllGlobals());

const ECRANS: ReadonlyArray<readonly [string, () => React.ReactElement, string | RegExp]> = [
  ["Enregistrer la fiche", () => <CollaborateurForm initial={fiche()} />, /^Enregistrer/],
  ["Mettre la fiche en ligne", () => <CollaborateurForm initial={fiche()} />, "Mettre en ligne"],
  [
    "Valider et mettre en ligne",
    () => <CollaborateurForm initial={fiche({ status: "a_valider" })} modeValidation />,
    "Valider et mettre en ligne",
  ],
  [
    "Dépublier la fiche",
    () => <CollaborateurForm initial={fiche({ status: "publie", publishedAt: true })} />,
    /^Dépublier/,
  ],
  [
    "Valider une photo",
    () => (
      <PhotoApporteurDecision id={ID} motifs={[{ id: "flou", texte: "Floue" }]} validee={false} />
    ),
    /photo validée|valider/i,
  ],
  [
    "Renvoyer une invitation",
    () => (
      <InvitationsQuestionnaire
        categories={[{ slug: "developpeur", libelle: "Développeur" }]}
        invitations={[
          {
            id: ID,
            categorieLibelle: "Développeur",
            prenom: "Julie",
            statut: "envoyee",
            creeLe: "01/11/2026",
            expireLe: "01/12/2026",
            active: true,
            renvoyable: true,
          },
        ]}
      />
    ),
    /^Renvoyer/,
  ],
  [
    "Enregistrer un texte",
    () => (
      <TextesDeLaPage
        memberId="m1"
        sections={[
          {
            id: "presentation",
            titre: "Présentation",
            questions: [
              {
                id: "presentation",
                enVigueur: "un texte",
                versions: { origine: null, personne: null, amelioree: null, will: null },
              },
            ],
          },
        ]}
        evenements={[]}
      />
    ),
    /^Enregistrer/,
  ],
];

describe("console Collaborateurs : une coupure ne fait pas tomber l'écran", () => {
  it.each(ECRANS)("%s : message clair, sans détail technique", async (_nom, ecran, bouton) => {
    vi.stubGlobal("navigator", { ...navigator, onLine: true });
    const u = userEvent.setup();
    const { container } = render(ecran());
    await u.click(screen.getAllByRole("button", { name: bouton })[0]!);
    expect(await screen.findByText(MESSAGE_ERREUR_SERVEUR)).toBeInTheDocument();
    expect(m.action).toHaveBeenCalledTimes(1);
    expect(container.textContent).not.toContain("secret");
    expect(m.refresh).not.toHaveBeenCalled();
  });

  it("point sur la carte : le refus s'affiche et la case ne change pas", async () => {
    vi.stubGlobal("navigator", { ...navigator, onLine: false });
    const u = userEvent.setup();
    render(<PointCarteSwitch id={ID} actif={false} possible version="v" />);
    await u.click(screen.getByRole("checkbox"));
    expect(await screen.findByRole("alert")).toHaveTextContent(MESSAGE_HORS_LIGNE);
    expect(screen.getByRole("checkbox")).not.toBeChecked();
  });

  it("la saisie de la fiche reste à l'écran", async () => {
    const u = userEvent.setup();
    render(<CollaborateurForm initial={fiche()} />);
    const champ = screen.getByDisplayValue("Julie");
    await u.type(champ, "tte");
    await u.click(screen.getAllByRole("button", { name: /^Enregistrer/ })[0]!);
    await screen.findByText(MESSAGE_ERREUR_SERVEUR);
    expect(screen.getByDisplayValue("Juliette")).toBeInTheDocument();
  });

  it("un refus sans message ne dit jamais « Échec. » tout court", async () => {
    m.action.mockResolvedValue({ ok: false });
    const u = userEvent.setup();
    render(<CollaborateurForm initial={fiche({ status: "a_valider" })} modeValidation />);
    await u.click(screen.getByRole("button", { name: "Valider et mettre en ligne" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/n'a pas pu être enregistrée/);
  });
});

describe("AU14-CORR : la saisie et les erreurs", () => {
  beforeEach(() => vi.clearAllMocks());

  it.each([
    ["coupure", () => m.action.mockRejectedValue(new Error("secret"))],
    ["refus", () => m.action.mockResolvedValue({ ok: false, erreur: "Adresse refusée." })],
    ["succès", () => m.action.mockResolvedValue({ ok: true })],
  ])("questionnaire, %s : le formulaire n'est vidé qu'au succès", async (cas, preparer) => {
    preparer();
    const u = userEvent.setup();
    render(
      <InvitationsQuestionnaire
        categories={[{ slug: "developpeur", libelle: "Développeur" }]}
        invitations={[]}
      />,
    );
    const categorie = screen.getByLabelText("Catégorie");
    const email = screen.getByLabelText("Adresse e-mail");
    const prenom = screen.getByLabelText("Prénom (facultatif)");
    await u.selectOptions(categorie, "developpeur");
    await u.type(email, "julie@example.org");
    await u.type(prenom, "Julie");
    await u.click(screen.getByRole("button", { name: "Envoyer le questionnaire" }));
    await screen.findByRole(cas === "succès" ? "status" : "alert");
    const vide = cas === "succès";
    expect(categorie).toHaveValue(vide ? "" : "developpeur");
    expect(email).toHaveValue(vide ? "" : "julie@example.org");
    expect(prenom).toHaveValue(vide ? "" : "Julie");
  });

  it("proposer une adresse efface l'erreur précédente", async () => {
    m.action
      .mockRejectedValueOnce(new Error("secret"))
      .mockResolvedValueOnce({ ok: true, slug: "julie-nouvelle" });
    const u = userEvent.setup();
    render(<CollaborateurForm initial={fiche()} />);
    const proposer = screen.getByRole("button", { name: /proposer/i });
    await u.click(proposer);
    expect(await screen.findByRole("alert")).toHaveTextContent(MESSAGE_ERREUR_SERVEUR);
    await u.click(proposer);
    expect(await screen.findByDisplayValue("julie-nouvelle")).toBeInTheDocument();
    expect(screen.queryByText(MESSAGE_ERREUR_SERVEUR)).toBeNull();
  });
});
