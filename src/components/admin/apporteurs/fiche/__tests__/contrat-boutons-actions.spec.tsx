/**
 * Lot 4 de la refonte de la console des apporteurs : chaque bouton de l'onglet « Contrat »
 * appelle l'action serveur prévue, avec les bons arguments (actions mockées).
 */

import { render, screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  parrain: vi.fn(),
  note: vi.fn(),
  ouvrir: vi.fn(),
  chercher: vi.fn(),
  push: vi.fn(),
  proposer: vi.fn(),
  relancer: vi.fn(),
  retirer: vi.fn(),
  enregistrer: vi.fn(),
  changer: vi.fn(),
  annuler: vi.fn(),
  piecesEmises: vi.fn(),
  archive: vi.fn(),
  apercuAvenant: vi.fn(),
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: h.push }) }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));
vi.mock("@/features/apporteurs-reseau/actions-apporteurs", () => ({
  apercuLienAction: vi.fn(),
  envoyerLienAction: vi.fn(),
  renvoyerContratSigneAction: vi.fn(),
  revoquerEtRenvoyerLienAction: vi.fn(),
  rattacherParrainAction: (i: unknown) => h.parrain(i),
  enregistrerNoteAction: (i: unknown) => h.note(i),
  ouvrirDossierManuelAction: (i: unknown) => h.ouvrir(i),
  rechercherCandidatsApporteursAction: (q: unknown) => h.chercher(q),
  lienArchiveAction: (i: unknown) => h.archive(i),
}));
vi.mock("@/features/apporteurs-reseau/avenant/console-actions", () => ({
  apercuAvenantAction: (i: unknown) => h.apercuAvenant(i),
  proposerAvenantAction: (i: unknown) => h.proposer(i),
  relancerAvenantAction: (i: unknown) => h.relancer(i),
  retirerPropositionAvenantAction: (i: unknown) => h.retirer(i),
  enregistrerAcceptationAvenantAction: (i: unknown) => h.enregistrer(i),
}));
vi.mock("@/features/apporteurs-reseau/actions-regime-tva", () => ({
  changerRegimeTvaAction: (i: unknown) => h.changer(i),
  annulerChangementRegimeTvaAction: (i: unknown) => h.annuler(i),
  piecesEmisesDepuisAction: (i: unknown) => h.piecesEmises(i),
}));

import { BlocAvenant, type LigneAvenantAffichee } from "../BlocAvenant";
import { NouvelApporteurForm, ParrainEtNote } from "../BlocsFiche";
import { ChangerRegimeTva } from "../ChangerRegimeTva";
import { LienArchive } from "../LienArchive";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const ok = (message: string) => ({ ok: true, message });

beforeEach(() => {
  vi.clearAllMocks();
  h.parrain.mockResolvedValue(ok("Parrain enregistré."));
  h.note.mockResolvedValue(ok("Note enregistrée."));
  h.ouvrir.mockResolvedValue({ ok: true, apporteurId: ID, message: "Dossier ouvert." });
  h.chercher.mockResolvedValue({ ok: true, candidats: [] });
  h.apercuAvenant.mockImplementation(async (i: { geste: string }) => ({
    ok: true,
    geste: i.geste,
    email: null,
    lignes: ["Aperçu."],
  }));
  h.proposer.mockResolvedValue(ok("Avenant proposé."));
  h.relancer.mockResolvedValue(ok("Avenant relancé."));
  h.retirer.mockResolvedValue(ok("Proposition retirée."));
  h.enregistrer.mockResolvedValue(ok("Acceptation enregistrée."));
  h.changer.mockResolvedValue(ok("Changement enregistré."));
  h.annuler.mockResolvedValue(ok("Changement annulé."));
  h.piecesEmises.mockResolvedValue({ ok: true, pieces: [] });
  h.archive.mockResolvedValue(ok("https://axion-ia.com/archive/abc"));
});

describe("ParrainEtNote", () => {
  it("Enregistrer : rattache le parrain choisi", async () => {
    const u = userEvent.setup();
    render(
      <ParrainEtNote
        apporteurId={ID}
        parrainId={null}
        parrainsPossibles={[{ id: "p1", nom: "Léa Martin" }]}
        note={null}
      />,
    );
    await u.selectOptions(screen.getByRole("combobox"), "p1");
    await u.click(screen.getByRole("button", { name: "Enregistrer" }));
    expect(await screen.findByText("Parrain enregistré.")).toBeInTheDocument();
    expect(h.parrain).toHaveBeenCalledWith({ apporteurId: ID, parrainId: "p1" });
  });

  it("Enregistrer la note : envoie le texte saisi", async () => {
    const u = userEvent.setup();
    render(<ParrainEtNote apporteurId={ID} parrainId={null} parrainsPossibles={[]} note={null} />);
    await u.type(screen.getByRole("textbox"), "Rappeler lundi");
    await u.click(screen.getByRole("button", { name: "Enregistrer la note" }));
    expect(h.note).toHaveBeenCalledWith({
      apporteurId: ID,
      note: "Rappeler lundi",
      noteLue: null,
    });
  });

  it("deux enregistrements de suite : le second part de la note que l'on vient d'écrire (N5)", async () => {
    const u = userEvent.setup();
    render(<ParrainEtNote apporteurId={ID} parrainId={null} parrainsPossibles={[]} note={null} />);
    await u.type(screen.getByRole("textbox"), "Un");
    await u.click(screen.getByRole("button", { name: "Enregistrer la note" }));
    await u.type(screen.getByRole("textbox"), " deux");
    await u.click(screen.getByRole("button", { name: "Enregistrer la note" }));
    expect(h.note).toHaveBeenLastCalledWith({ apporteurId: ID, note: "Un deux", noteLue: "Un" });
  });
});

describe("NouvelApporteurForm", () => {
  it("Ouvrir son dossier : appelle ouvrirDossierManuelAction puis ouvre la fiche", async () => {
    const u = userEvent.setup();
    render(<NouvelApporteurForm base="/fr/admin/apporteurs" />);
    await u.click(screen.getByRole("button", { name: "Nouvel apporteur" }));
    await u.type(screen.getByLabelText("Prénom"), "Camille");
    await u.type(screen.getByLabelText("Nom"), "Durand");
    await u.type(screen.getByLabelText("E-mail"), "camille@exemple.test");
    await u.click(screen.getByLabelText(/Envoyer tout de suite/));
    // Un seul bouton plein dans le formulaire.
    expect(
      screen.getAllByRole("button").filter((b) => b.className.split(" ").includes("admin-button")),
    ).toHaveLength(1);
    await u.click(screen.getByRole("button", { name: "Ouvrir son dossier" }));
    expect(h.ouvrir).toHaveBeenCalledWith({
      prenom: "Camille",
      nom: "Durand",
      email: "camille@exemple.test",
      telephone: null,
      submissionId: null,
    });
    await vi.waitFor(() => expect(h.push).toHaveBeenCalledWith(`/fr/admin/apporteurs/${ID}`));
  });
});

const LIGNE: LigneAvenantAffichee = {
  statut: "propose",
  proposeLe: "01/12/2026",
  relanceLe: null,
  accepteLe: null,
  enregistreLe: null,
  aPreuve: false,
  pdfHref: null,
};

describe("BlocAvenant", () => {
  const base = { apporteurId: ID, eligibilite: true, versionSignee: "2.7", relancePossible: false };

  it("Proposer l'avenant 2.8", async () => {
    const u = userEvent.setup();
    render(<BlocAvenant {...base} ligne={null} enregistrable={false} />);
    await u.click(screen.getByRole("button", { name: "Proposer l'avenant 2.8" }));
    expect(h.proposer).not.toHaveBeenCalled();
    await u.click(await screen.findByRole("button", { name: /Confirmer/ }));
    expect(h.proposer).toHaveBeenCalledWith({ apporteurId: ID });
  });

  it("Relancer et Retirer la proposition", async () => {
    const u = userEvent.setup();
    render(<BlocAvenant {...base} ligne={LIGNE} relancePossible enregistrable={false} />);
    await u.click(screen.getByRole("button", { name: "Relancer" }));
    await u.click(await screen.findByRole("button", { name: /Confirmer/ }));
    expect(h.relancer).toHaveBeenCalledWith({ apporteurId: ID });
    await u.click(screen.getByRole("button", { name: "Retirer la proposition" }));
    await u.click(await screen.findByRole("button", { name: /Confirmer/ }));
    expect(h.retirer).toHaveBeenCalledWith({ apporteurId: ID });
  });

  it("Enregistrer l'acceptation", async () => {
    const u = userEvent.setup();
    render(<BlocAvenant {...base} ligne={{ ...LIGNE, statut: "accepte" }} enregistrable />);
    await u.click(screen.getByRole("button", { name: "Enregistrer l'acceptation" }));
    expect(h.enregistrer).toHaveBeenCalledWith({ apporteurId: ID });
  });

  it("l'état n'est affiché qu'une fois, et le bloc porte l'ancre #avenant", () => {
    const { container } = render(<BlocAvenant {...base} ligne={LIGNE} enregistrable={false} />);
    expect(screen.getAllByText("Proposé")).toHaveLength(1);
    expect(container.querySelector("#avenant")).not.toBeNull();
  });

  it("D4 : le lien PDF est masqué sans le droit, visible par défaut", () => {
    const enregistre = { ...LIGNE, statut: "enregistre" as const, pdfHref: "/x/avenant/pdf" };
    const { rerender } = render(<BlocAvenant {...base} ligne={enregistre} enregistrable={false} />);
    expect(screen.getByRole("link", { name: "Avenant 2.8 (PDF)" })).toHaveAttribute(
      "href",
      "/x/avenant/pdf",
    );
    rerender(
      <BlocAvenant {...base} ligne={enregistre} enregistrable={false} peutVoirPdf={false} />,
    );
    expect(screen.queryByRole("link", { name: "Avenant 2.8 (PDF)" })).toBeNull();
    expect(screen.getByText(/réservé à l'administration/)).toBeInTheDocument();
  });
});

describe("ChangerRegimeTva", () => {
  const prevu = {
    id: "c1",
    libelle: "facture la TVA (FR12345678901)",
    effetLe: "01/01/2027",
    saisiLe: "04/12/2026",
    annule: false,
    aVenir: true,
  };

  it("Enregistrer : appelle changerRegimeTvaAction", async () => {
    const u = userEvent.setup();
    const { container } = render(
      <ChangerRegimeTva apporteurId={ID} regimeActuel="franchise_293b" historique={[]} />,
    );
    await u.click(screen.getByText("Changer le régime de TVA"));
    await u.type(container.querySelector('input[name="numeroTva"]')!, "FR12345678901");
    await u.type(container.querySelector('input[name="effetAu"]')!, "01/01/2027");
    // Quitter le champ date lance l'aperçu des pièces déjà émises : on attend sa fin.
    await u.tab();
    await vi.waitFor(() =>
      expect(h.piecesEmises).toHaveBeenCalledWith({ apporteurId: ID, effetAu: "01/01/2027" }),
    );
    await u.click(screen.getByRole("button", { name: "Enregistrer" }));
    expect(h.changer).toHaveBeenCalledWith({
      apporteurId: ID,
      regimeTva: "assujetti",
      numeroTva: "FR12345678901",
      effetAu: "01/01/2027",
      confirmePiecesEmises: false,
    });
    expect(await screen.findByText("Changement enregistré.")).toBeInTheDocument();
    // Le jour saisi déclenche aussi l'aperçu des pièces déjà émises.
    expect(h.piecesEmises).toHaveBeenCalledWith({ apporteurId: ID, effetAu: "01/01/2027" });
  });

  it("Annuler ce changement : un changement prévu n'est listé qu'une fois, message visible", async () => {
    const u = userEvent.setup();
    render(<ChangerRegimeTva apporteurId={ID} regimeActuel="assujetti" historique={[prevu]} />);
    const liste = screen.getByRole("list", { name: "Changements de régime de TVA prévus" });
    expect(within(liste).getAllByRole("listitem")).toHaveLength(1);
    expect(screen.queryByRole("list", { name: /déjà appliqués/ })).toBeNull();
    await u.click(screen.getByRole("button", { name: "Annuler ce changement" }));
    expect(h.annuler).toHaveBeenCalledWith({ apporteurId: ID, changementId: "c1" });
    // Volet fermé : le retour reste visible.
    expect(await screen.findByText("Changement annulé.")).toBeVisible();
  });
});

describe("LienArchive", () => {
  it("Copier : appelle lienArchiveAction, affiche le lien en lecture seule", async () => {
    const u = userEvent.setup();
    render(<LienArchive apporteurId={ID} />);
    await u.click(screen.getByRole("button", { name: "Copier le lien d'accès aux pièces" }));
    expect(h.archive).toHaveBeenCalledWith({ apporteurId: ID });
    const champ = await screen.findByLabelText("Lien d'accès aux pièces");
    expect(champ).toHaveAttribute("readonly");
    expect(champ).toHaveValue("https://axion-ia.com/archive/abc");
    expect(screen.getByRole("button", { name: "Copier" })).toBeInTheDocument();
  });

  it("presse-papiers refusé : le lien reste affiché pour une copie à la main", async () => {
    const u = userEvent.setup();
    render(<LienArchive apporteurId={ID} />);
    // userEvent installe un presse-papiers factice ; on le fait échouer.
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("refusé"));
    await u.click(screen.getByRole("button", { name: "Copier le lien d'accès aux pièces" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/sélectionnez le lien affiché/);
    expect(screen.getByLabelText("Lien d'accès aux pièces")).toHaveValue(
      "https://axion-ia.com/archive/abc",
    );
  });
});
