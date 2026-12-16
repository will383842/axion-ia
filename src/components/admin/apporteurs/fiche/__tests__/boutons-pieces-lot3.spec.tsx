/**
 * Lot 3 de la refonte de la console des apporteurs : chaque bouton de l'onglet « Dossier et pièces »
 * appelle toujours la même action serveur, avec les mêmes arguments. Un bouton cassé rougit ici.
 */

import { cleanup, render, screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  juger: vi.fn(),
  apercuPieces: vi.fn(),
  envoyerPieces: vi.fn(),
  apercuDecision: vi.fn(),
  appliquerDecision: vi.fn(),
  deposer: vi.fn(),
  corrigerNom: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/features/apporteurs-reseau/actions-apporteurs", () => ({
  jugerPieceAction: (i: unknown) => h.juger(i),
  apercuDemandePiecesAction: (i: unknown) => h.apercuPieces(i),
  envoyerDemandePiecesAction: (i: unknown) => h.envoyerPieces(i),
  apercuDecisionAction: (i: unknown) => h.apercuDecision(i),
  appliquerDecisionAction: (i: unknown) => h.appliquerDecision(i),
  deposerPieceAdminAction: (i: unknown) => h.deposer(i),
}));
vi.mock("@/features/apporteurs-reseau/actions-identite", () => ({
  corrigerNomAction: (i: unknown) => h.corrigerNom(i),
}));
// La visionneuse et le dépôt sont chargés à la demande : on les rend en direct dans ces tests.
vi.mock("next/dynamic", async () => {
  const React = await import("react");
  return {
    default: (charger: () => Promise<{ default: React.ComponentType<object> }>) => {
      const Paresseux = React.lazy(charger);
      return (props: object) =>
        React.createElement(
          React.Suspense,
          { fallback: null },
          React.createElement(Paresseux, props),
        );
    },
  };
});

import { BlocDecision } from "../BlocDecision";
import { CorrigerNom } from "../CorrigerNom";
import { DecisionDossier } from "../DecisionDossier";
import { DeposerPieceAdmin } from "../DeposerPieceAdmin";
import { PiecesVerification, type PieceAffichee } from "../PiecesVerification";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const PID = "7a1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const EMAIL = { destinataire: "claire@exemple.fr", sujet: "Sujet", html: "<p>ok</p>" };

const rib: PieceAffichee = {
  id: PID,
  type: "rib",
  statut: "deposee",
  motif: null,
  nomFichier: "rib.pdf",
  deposeeLe: "01/12/2026",
  lienOuvrir: "/x/pieces/p1",
};

beforeEach(() => {
  vi.clearAllMocks();
  // jsdom n'implémente pas <dialog>.showModal.
  HTMLDialogElement.prototype.showModal = vi.fn();
  HTMLDialogElement.prototype.close = vi.fn();
  h.juger.mockResolvedValue({ ok: true, message: "Pièce jugée." });
  h.deposer.mockResolvedValue({ ok: true, message: "Déposée." });
  h.corrigerNom.mockResolvedValue({ ok: true, message: "Nom corrigé." });
});
afterEach(cleanup);

describe("PiecesVerification : boutons de chaque pièce", () => {
  it("Conforme appelle jugerPieceAction (conforme, sans motif)", async () => {
    render(<PiecesVerification apporteurId={ID} pieces={[rib]} modifiable />);
    await userEvent.setup().click(screen.getByRole("button", { name: "Marquer conforme : RIB" }));
    expect(h.juger).toHaveBeenCalledWith({
      apporteurId: ID,
      pieceId: PID,
      verdict: "conforme",
      motif: null,
    });
  });

  it("Demander de renvoyer envoie le motif choisi", async () => {
    render(<PiecesVerification apporteurId={ID} pieces={[rib]} modifiable />);
    const u = userEvent.setup();
    await u.selectOptions(
      screen.getByRole("combobox", { name: "Motif du renvoi : RIB" }),
      "perimee",
    );
    await u.click(screen.getByRole("button", { name: "Demander de renvoyer : RIB" }));
    expect(h.juger).toHaveBeenCalledWith({
      apporteurId: ID,
      pieceId: PID,
      verdict: "a_retransmettre",
      motif: "perimee",
    });
  });

  it("une seule façon d'ouvrir : Agrandir ; plus de lien « Ouvrir » sur la ligne", async () => {
    render(<PiecesVerification apporteurId={ID} pieces={[rib]} modifiable />);
    expect(screen.queryByRole("link", { name: "Ouvrir" })).toBeNull();
    await userEvent.setup().click(screen.getByRole("button", { name: "Agrandir" }));
    const lien = await screen.findByRole("link", {
      name: "Ouvrir dans un nouvel onglet",
      hidden: true,
    });
    expect(lien.getAttribute("href")).toBe("/x/pieces/p1");
  });

  it("Conforme est le seul bouton plein de la ligne ; Remplacer est discret", () => {
    render(<PiecesVerification apporteurId={ID} pieces={[rib]} modifiable />);
    expect(screen.getByRole("button", { name: "Marquer conforme : RIB" }).className).toBe(
      "admin-button",
    );
    expect(screen.getByRole("button", { name: "Demander de renvoyer : RIB" }).className).toBe(
      "admin-button-secondary",
    );
    expect(screen.getByRole("button", { name: "Remplacer : RIB" }).className).toBe(
      "admin-button-ghost",
    );
  });

  it("Remplacer ouvre le dépôt sur ce type, puis le fichier part à deposerPieceAdminAction", async () => {
    render(<PiecesVerification apporteurId={ID} pieces={[rib]} modifiable />);
    const u = userEvent.setup();
    await u.click(screen.getByRole("button", { name: "Remplacer : RIB" }));
    const depot = await screen.findByRole("region", { name: "Déposer une pièce" });
    const champ = depot.querySelector('input[type="file"]:not([capture])') as HTMLInputElement;
    await u.upload(champ, new File(["x"], "nouveau.pdf", { type: "application/pdf" }));
    expect(h.deposer).toHaveBeenCalledTimes(1);
    const fd = h.deposer.mock.calls[0]![0] as FormData;
    expect(fd.get("id")).toBe(ID);
    expect(fd.get("type")).toBe("rib");
  });

  it("peutJuger=false : ni Conforme ni renvoi ; Agrandir reste", () => {
    render(<PiecesVerification apporteurId={ID} pieces={[rib]} modifiable peutJuger={false} />);
    expect(screen.queryByRole("button", { name: /Marquer conforme/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Demander de renvoyer/ })).toBeNull();
    expect(screen.getByRole("button", { name: "Agrandir" })).toBeTruthy();
  });

  it("peutDeposer=false : aucun bouton de dépôt ni Remplacer", () => {
    render(<PiecesVerification apporteurId={ID} pieces={[rib]} modifiable peutDeposer={false} />);
    expect(screen.queryByRole("button", { name: /Remplacer/ })).toBeNull();
    expect(screen.queryByRole("region", { name: "Déposer une pièce" })).toBeNull();
    expect(screen.queryByText("Choisir un fichier")).toBeNull();
  });

  it("une pièce effacée n'a pas de Remplacer", () => {
    render(
      <PiecesVerification
        apporteurId={ID}
        pieces={[{ ...rib, purgee: true, lienOuvrir: null }]}
        modifiable
      />,
    );
    expect(screen.queryByRole("button", { name: /Remplacer/ })).toBeNull();
    expect(screen.getByText("Fichier effacé après vérification")).toBeTruthy();
  });

  it("par défaut (props absentes) : l'affichage actuel est gardé", () => {
    render(<PiecesVerification apporteurId={ID} pieces={[rib]} modifiable />);
    expect(screen.getByRole("button", { name: "Remplacer : RIB" })).toBeTruthy();
    expect(screen.getByRole("region", { name: "Déposer une pièce" })).toBeTruthy();
  });
});

describe("Demander les pièces", () => {
  const demande = { lignes: ["Pièce d'identité"], suivi: null, dejaEnvoyee: false };

  it("Demander les pièces → aperçu → Envoyer, et le message de réussite s'affiche (D1)", async () => {
    h.apercuPieces.mockResolvedValue({ ok: true, email: EMAIL });
    h.envoyerPieces.mockResolvedValue({ ok: true, message: "Demande envoyée à l'apporteur." });
    render(
      <BlocDecision>
        <PiecesVerification apporteurId={ID} pieces={[]} modifiable demande={demande} />
      </BlocDecision>,
    );
    const u = userEvent.setup();
    await u.click(screen.getByRole("button", { name: "Demander les pièces" }));
    expect(h.apercuPieces).toHaveBeenCalledWith({ apporteurId: ID, note: "" });
    await u.click(await screen.findByRole("button", { name: "Envoyer" }));
    expect(h.envoyerPieces).toHaveBeenCalledWith({
      apporteurId: ID,
      confirmerRenvoi: false,
      note: "",
      texte: null,
    });
    expect(await screen.findByText("Demande envoyée à l'apporteur.")).toBeTruthy();
  });

  it("le sous-titre dit la différence avec « À compléter »", () => {
    render(<PiecesVerification apporteurId={ID} pieces={[]} modifiable demande={demande} />);
    expect(screen.getByText(/seulement les pièces à retransmettre/)).toBeTruthy();
  });
});

describe("DecisionDossier : les 3 décisions", () => {
  it.each([
    ["Oui, contresigner", "contresigner", "Contresigner et envoyer le contrat"],
    ["À compléter", "a_completer", "Envoyer la demande de complément"],
    ["Non, définitif", "refuser", "Envoyer le refus"],
  ] as const)("%s → aperçu puis envoi", async (bouton, decision, envoyer) => {
    h.apercuDecision.mockResolvedValue({ ok: true, email: EMAIL });
    h.appliquerDecision.mockResolvedValue({ ok: true, message: "Fait." });
    render(<DecisionDossier apporteurId={ID} />);
    const u = userEvent.setup();
    await u.click(screen.getByRole("button", { name: bouton }));
    expect(h.apercuDecision).toHaveBeenCalledWith({ apporteurId: ID, decision, note: "" });
    await u.click(await screen.findByRole("button", { name: envoyer }));
    expect(h.appliquerDecision).toHaveBeenCalledWith({
      apporteurId: ID,
      decision,
      note: "",
      texte: null,
      nomVerifie: false,
      kbisVerifie: false,
    });
  });

  it("peutJuger=false : aucun bouton de décision", () => {
    const { container } = render(<DecisionDossier apporteurId={ID} peutJuger={false} />);
    expect(container.innerHTML).toBe("");
  });

  it("le sous-titre dit la différence avec « Demander les pièces »", () => {
    render(<DecisionDossier apporteurId={ID} />);
    expect(screen.getByText(/utilisez « Demander les pièces »/)).toBeTruthy();
  });
});

describe("CorrigerNom", () => {
  it("Enregistrer appelle corrigerNomAction", async () => {
    render(<CorrigerNom apporteurId={ID} prenom="Claire" nom="Dupont" />);
    const u = userEvent.setup();
    const form = screen.getByText("Corriger le nom").closest("details")!;
    const nom = within(form).getByLabelText("Nom");
    await u.clear(nom);
    await u.type(nom, "Martin");
    await u.click(within(form).getByRole("button", { name: "Enregistrer" }));
    expect(h.corrigerNom).toHaveBeenCalledWith({
      apporteurId: ID,
      prenom: "Claire",
      nom: "Martin",
    });
  });

  it("peutModifier=false : rien n'est affiché", () => {
    const { container } = render(
      <CorrigerNom apporteurId={ID} prenom="Claire" nom="Dupont" peutModifier={false} />,
    );
    expect(container.innerHTML).toBe("");
  });
});

describe("DeposerPieceAdmin", () => {
  it("un fichier choisi part à deposerPieceAdminAction (id, type, fichier)", async () => {
    render(<DeposerPieceAdmin apporteurId={ID} cible={null} />);
    const u = userEvent.setup();
    const champ = screen
      .getByRole("region", { name: "Déposer une pièce" })
      .querySelector('input[type="file"]:not([capture])') as HTMLInputElement;
    await u.upload(champ, new File(["x"], "cni.pdf", { type: "application/pdf" }));
    const fd = h.deposer.mock.calls[0]![0] as FormData;
    expect(fd.get("id")).toBe(ID);
    expect(fd.get("type")).toBe("identite");
    expect((fd.get("fichier") as File).name).toBe("cni.pdf");
  });
});
