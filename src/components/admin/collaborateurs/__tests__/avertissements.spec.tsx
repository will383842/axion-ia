/**
 * Avertissements de la console « Collaborateurs » :
 *  - photo non supprimée du disque après effacement (pas de retour silencieux vers la liste) ;
 *  - lien de retrait non parti à la publication (echec_envoi) et cas introuvable (message distinct).
 */
import { render, screen } from "@testing-library/react";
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
  m.effacer.mockResolvedValue({ ok: true, photosNonSupprimees: 0, photosGardees: 0 });
  m.publier.mockResolvedValue({ ok: true, slug: "julie", lienRetrait: "ok" });
  m.valider.mockResolvedValue({ ok: true, slug: "julie", lienRetrait: "ok" });
  m.renvoyerLien.mockResolvedValue({ ok: true });
  m.depublier.mockResolvedValue({ ok: true, slug: "julie" });
});

describe("effacement définitif : anciennes photos gardées", () => {
  it("dit leur nombre au lieu de renvoyer silencieusement vers la liste", async () => {
    m.effacer.mockResolvedValue({ ok: true, photosNonSupprimees: 0, photosGardees: 3 });
    const u = userEvent.setup();
    render(<CollaborateurForm initial={fiche()} />);
    await u.type(screen.getByLabelText(/Tapez EFFACER pour confirmer/), "EFFACER");
    await u.click(screen.getByRole("button", { name: "Effacer définitivement" }));
    expect((await screen.findByRole("alert")).textContent).toContain(
      "3 anciennes photos de cette personne restent gardées",
    );
  });
});

describe("effacement définitif : fichiers photo non supprimés", () => {
  it("avertit (role=alert) au lieu de renvoyer silencieusement vers la liste", async () => {
    m.effacer.mockResolvedValue({ ok: true, photosNonSupprimees: 2, photosGardees: 0 });
    const u = userEvent.setup();
    render(<CollaborateurForm initial={fiche()} />);

    await u.type(screen.getByLabelText(/Tapez EFFACER pour confirmer/), "EFFACER");
    await u.click(screen.getByRole("button", { name: "Effacer définitivement" }));

    const alerte = await screen.findByRole("alert");
    expect(alerte).toHaveTextContent(
      "Données effacées, mais 2 fichiers photo n'ont pas pu être supprimés du disque : à supprimer à la main.",
    );
    expect(screen.getByRole("link", { name: "Retour à la liste" })).toBeInTheDocument();
    // La fiche n'existe plus : les actions du formulaire sont neutralisées.
    expect(screen.getByRole("button", { name: "Enregistrer" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Effacer définitivement" })).toBeDisabled();
  });

  it("accorde le singulier pour un seul fichier restant", async () => {
    m.effacer.mockResolvedValue({ ok: true, photosNonSupprimees: 1, photosGardees: 0 });
    const u = userEvent.setup();
    render(<CollaborateurForm initial={fiche()} />);

    await u.type(screen.getByLabelText(/Tapez EFFACER pour confirmer/), "EFFACER");
    await u.click(screen.getByRole("button", { name: "Effacer définitivement" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Données effacées, mais 1 fichier photo n'a pas pu être supprimé du disque : à supprimer à la main.",
    );
  });

  it("après effacement, les boutons Dépublier / Retirer la photo sont désactivés", async () => {
    m.effacer.mockResolvedValue({ ok: true, photosNonSupprimees: 1, photosGardees: 0 });
    const u = userEvent.setup();
    render(<CollaborateurForm initial={fiche({ photoConsent: true })} />);

    await u.type(screen.getByLabelText(/Tapez EFFACER pour confirmer/), "EFFACER");
    await u.click(screen.getByRole("button", { name: "Effacer définitivement" }));

    await screen.findByRole("alert");
    expect(screen.getByRole("button", { name: "Dépublier maintenant" })).toBeDisabled();
    const retirerPhoto = screen.getAllByRole("button", { name: "Retirer la photo" });
    expect(retirerPhoto.length).toBeGreaterThan(0);
    for (const bouton of retirerPhoto) expect(bouton).toBeDisabled();
  });
});

describe("publication : lien de retrait non parti", () => {
  it("echec_envoi sur Publier : renvoi visible, message sans « console »", async () => {
    m.publier.mockResolvedValue({ ok: true, slug: "julie", lienRetrait: "echec_envoi" });
    const u = userEvent.setup();
    render(<CollaborateurForm initial={fiche({ status: "brouillon" })} />);

    await u.click(screen.getByRole("button", { name: "Mettre en ligne" }));

    const alerte = await screen.findByRole("alert");
    expect(alerte).toHaveTextContent(
      "Fiche publiée, mais l'e-mail contenant le lien de retrait n'a pas pu être mis en file d'envoi.",
    );
    expect(alerte).not.toHaveTextContent("console");
    // Le statut est mis à jour localement : le renvoi est proposé sans rechargement.
    expect(screen.getByRole("button", { name: "Renvoyer le lien" })).toBeInTheDocument();
  });

  it("echec_envoi sur Valider et publier : renvoi proposé aussi en mode validation", async () => {
    m.valider.mockResolvedValue({ ok: true, slug: "julie", lienRetrait: "echec_envoi" });
    const u = userEvent.setup();
    render(<CollaborateurForm initial={fiche({ status: "a_valider" })} modeValidation />);

    await u.click(screen.getByRole("button", { name: "Valider et mettre en ligne" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Fiche publiée, mais l'e-mail contenant le lien de retrait n'a pas pu être mis en file d'envoi.",
    );
    expect(screen.getByRole("button", { name: "Renvoyer le lien" })).toBeInTheDocument();
  });

  it("introuvable à la publication : message distinct", async () => {
    m.publier.mockResolvedValue({ ok: true, slug: "julie", lienRetrait: "introuvable" });
    const u = userEvent.setup();
    render(<CollaborateurForm initial={fiche({ status: "brouillon" })} />);

    await u.click(screen.getByRole("button", { name: "Mettre en ligne" }));

    const alerte = await screen.findByRole("alert");
    expect(alerte).toHaveTextContent(
      "Fiche publiée, mais la fiche est devenue introuvable au moment de poser le lien de retrait.",
    );
    expect(alerte).not.toHaveTextContent("console");
  });

  it("sans_email : message dédié", async () => {
    m.publier.mockResolvedValue({ ok: true, slug: "julie", lienRetrait: "sans_email" });
    const u = userEvent.setup();
    render(<CollaborateurForm initial={fiche({ status: "brouillon" })} />);

    await u.click(screen.getByRole("button", { name: "Mettre en ligne" }));

    const alerte = await screen.findByRole("alert");
    expect(alerte).toHaveTextContent(
      "Fiche publiée, mais aucune adresse e-mail n'est enregistrée : le lien de retrait n'a pas pu être envoyé.",
    );
    expect(alerte).not.toHaveTextContent("console");
  });
});

describe("renvoi du lien : échec d'envoi", () => {
  it("renvoi en échec : le bouton Renvoyer le lien reste affiché", async () => {
    m.valider.mockResolvedValue({ ok: true, slug: "julie", lienRetrait: "echec_envoi" });
    m.renvoyerLien.mockResolvedValue({ ok: false, erreur: "L'envoi a échoué." });
    const u = userEvent.setup();
    render(<CollaborateurForm initial={fiche({ status: "a_valider" })} modeValidation />);

    await u.click(screen.getByRole("button", { name: "Valider et mettre en ligne" }));
    await screen.findByRole("button", { name: "Renvoyer le lien" });
    await u.click(screen.getByRole("button", { name: "Renvoyer le lien" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("L'envoi a échoué.");
    expect(screen.getByRole("button", { name: "Renvoyer le lien" })).toBeInTheDocument();
  });
});

describe("renvoi du lien : cas introuvable distinct", () => {
  it("affiche le message introuvable, distinct de l'échec d'envoi", async () => {
    m.renvoyerLien.mockResolvedValue({
      ok: false,
      erreur: "Fiche introuvable : impossible de renvoyer le lien de retrait.",
    });
    const u = userEvent.setup();
    render(<CollaborateurForm initial={fiche()} />);

    await u.click(screen.getByRole("button", { name: "Renvoyer le lien" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Fiche introuvable : impossible de renvoyer le lien de retrait.",
    );
  });
});

describe("[DUP-1b] ressemblance : la console dit « À compléter » et pourquoi, sans noindex", () => {
  it("à 31 % de ressemblance, la fiche affiche « À compléter » et « trop proche »", () => {
    render(<CollaborateurForm initial={fiche({ similariteMax: 0.31 })} />);
    expect(screen.getByText("À compléter")).toBeInTheDocument();
    expect(screen.getByText(/trop proche de celui d'une autre page/)).toBeInTheDocument();
  });

  it("sans ressemblance relevée, aucun motif « trop proche »", () => {
    render(<CollaborateurForm initial={fiche({ similariteMax: null })} />);
    expect(screen.queryByText(/trop proche/)).not.toBeInTheDocument();
  });
});

describe("version relue", () => {
  it("« Mettre en ligne » envoie la version de la fiche affichée", async () => {
    const u = userEvent.setup();
    const initial = fiche({ status: "brouillon", consentPublication: true });
    render(<CollaborateurForm initial={initial} />);
    await u.click(screen.getByRole("button", { name: "Mettre en ligne" }));
    expect(m.publier).toHaveBeenCalledWith(initial.id, undefined, undefined, initial.version);
  });
});

describe("textes de la mise en ligne réussie", () => {
  const google =
    "Google : la page est dans le plan du site. Il passe de lui-même, souvent en quelques jours.";
  const valider = async (retour: Record<string, unknown>) => {
    m.valider.mockResolvedValue({
      ok: true,
      slug: "julie",
      lienRetrait: "ok",
      planDuSite: true,
      ...retour,
    });
    const u = userEvent.setup();
    render(<CollaborateurForm initial={fiche({ status: "a_valider" })} modeValidation />);
    await u.click(screen.getByRole("button", { name: "Valider et mettre en ligne" }));
    return (await screen.findByRole("status")).textContent ?? "";
  };

  it("annonce acceptée : seuls les moteurs qui ont accepté sont nommés, et les conseils suivent", async () => {
    const t = await valider({
      moteurs: { indexnow: "accepte", bing: "refuse" },
      avis: ["Une remarque."],
    });
    expect(t).toBe(
      `Page en ligne : /fr/equipe/julie. Page annoncée aux moteurs : IndexNow. ${google}`,
    );
    expect(screen.getByText("Conseils, sans bloquer : Une remarque.")).toBeInTheDocument();
  });

  it("annonce non confirmée", async () => {
    const t = await valider({ moteurs: { indexnow: "inconnu", bing: "refuse" } });
    expect(t).toContain("Annonce non confirmée.");
    expect(t).not.toContain("demain");
  });

  it("annonce éteinte et adresse corrigée", async () => {
    const t = await valider({ annonceEteinte: true, adresseCorrigee: true });
    expect(t).toContain("Annonce non envoyée : le réglage « Signalement aux moteurs » est éteint.");
    expect(t).toContain(
      "Adresse corrigée : la ville n'y figure plus, la personne ne l'a pas acceptée.",
    );
  });
});
