/**
 * Le bloc « Contrat et documents » de la fiche apporteur : un bouton, l'aperçu (que Will peut
 * réécrire), l'envoi — et un SUIVI visible sans cliquer : « Pas encore envoyé », ou
 * « Contrat et documents envoyés le 02/10/2026 à 11:30 (fiche des commissions, livret, guide de
 * démarrage) », avec les relances J+3 / J+7 déjà parties.
 *
 * Rien ne part sans aperçu, et le suivi se met à jour dès l'envoi réussi, sans attendre la
 * relecture de la fiche (qui est demandée quand même : le journal des e-mails fait foi).
 */

import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ apercu: vi.fn(), envoyer: vi.fn(), refresh: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: h.refresh, push: vi.fn() }),
}));

// Même doublure que les autres specs de ce dossier : un lien, sans routeur Next.
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

vi.mock("@/features/apporteurs-reseau/actions-apporteurs", () => ({
  apercuLienAction: (i: unknown) => h.apercu(i),
  envoyerLienAction: (i: unknown) => h.envoyer(i),
  enregistrerNoteAction: vi.fn(),
  ouvrirDossierManuelAction: vi.fn(),
  rattacherParrainAction: vi.fn(),
  rechercherCandidatsApporteursAction: vi.fn(),
  renvoyerContratSigneAction: vi.fn(),
  revoquerEtRenvoyerLienAction: vi.fn(),
}));

import {
  EnvoiLienDossier,
  libelleRelances,
  libelleSuiviEnvoi,
  type SuiviEnvoi,
} from "../BlocsFiche";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
/** 9 h 30 UTC = 11 h 30 à Paris (UTC+2 en octobre). */
const ENVOI = new Date("2026-10-02T09:30:00Z");
const AUCUN: SuiviEnvoi = { envoiDossier: null, envoiEspace: null, relances: [] };
const DU_CONTRAT: SuiviEnvoi = { ...AUCUN, envoiDossier: { le: ENVOI, emailLogId: "log-1" } };
const LIBELLE_CONTRAT =
  "Contrat et documents envoyés le 02/10/2026 à 11:30 (fiche des commissions, livret, guide de démarrage).";
const BOUTON_CONTRAT = "Envoyer le contrat et les documents";
const BOUTON_ESPACE = "Envoyer le lien de son espace";

beforeEach(() => {
  vi.clearAllMocks();
  h.apercu.mockResolvedValue({
    ok: true,
    dejaEnvoyeLe: null,
    email: {
      gabarit: "apporteur-dossier-lien",
      sujet: "Votre contrat d'apporteur, en ligne",
      html: "<p>Bonjour Camille</p>",
      destinataire: "camille@exemple.test",
      apercu: { html: "<p>Bonjour Camille</p>", objet: "Votre contrat d'apporteur, en ligne" },
      texteDefaut: "Bonjour Camille, voici votre contrat.",
    },
  });
  h.envoyer.mockResolvedValue({ ok: true, message: "Lien envoyé." });
});

describe("le suivi d'envoi, affiché sans cliquer", () => {
  it("aucun envoi : « Pas encore envoyé »", () => {
    expect(libelleSuiviEnvoi(AUCUN, false)).toBe("Pas encore envoyé.");
  });

  it("envoi du contrat : la date, l'heure, et les documents joints", () => {
    expect(libelleSuiviEnvoi(DU_CONTRAT, false)).toBe(LIBELLE_CONTRAT);
  });

  it("dossier signé : la trace du contrat reste tant que l'espace n'est pas parti", () => {
    expect(libelleSuiviEnvoi(DU_CONTRAT, true)).toBe(LIBELLE_CONTRAT);
    const avecEspace: SuiviEnvoi = {
      ...DU_CONTRAT,
      envoiEspace: { le: ENVOI, emailLogId: "log-2" },
    };
    const libelle = libelleSuiviEnvoi(avecEspace, true);
    expect(libelle).toBe("Lien de son espace envoyé le 02/10/2026 à 11:30.");
  });

  it("relances : J+3, puis J+3 et J+7 ; rien quand il n'y en a aucune", () => {
    expect(libelleRelances([])).toBeNull();
    expect(libelleRelances([3])).toBe("Relance J+3 envoyée.");
    expect(libelleRelances([7, 3, 3])).toBe("Relances J+3 et J+7 envoyées.");
  });
});

describe("le bloc « Contrat et documents »", () => {
  it("montre le titre, le suivi, les relances et le lien du journal", () => {
    render(
      <EnvoiLienDossier
        apporteurId={ID}
        suivi={{ ...DU_CONTRAT, relances: [3] }}
        baseEmailsEnvoyes="/fr/console/emails-envoyes"
      />,
    );
    expect(screen.getByRole("heading", { name: "Contrat et documents" })).toBeInTheDocument();
    expect(screen.getByText(LIBELLE_CONTRAT)).toBeInTheDocument();
    expect(screen.getByText("Relance J+3 envoyée.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Voir l'e-mail envoyé" })).toHaveAttribute(
      "href",
      "/fr/console/emails-envoyes/log-1",
    );
    expect(screen.getByRole("button", { name: BOUTON_CONTRAT })).toBeInTheDocument();
  });

  it("dossier signé : le bouton envoie le lien de son espace", () => {
    render(<EnvoiLienDossier apporteurId={ID} lienEspace />);
    expect(screen.getByText("Pas encore envoyé.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: BOUTON_ESPACE })).toBeInTheDocument();
  });

  it("dossier fermé : le suivi reste, le bouton disparaît", () => {
    const motif = "Dossier refusé : plus rien ne peut être envoyé depuis cette fiche.";
    render(<EnvoiLienDossier apporteurId={ID} raisonSansEnvoi={motif} />);
    expect(screen.getByText("Pas encore envoyé.")).toBeInTheDocument();
    expect(screen.getByText(motif)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: BOUTON_CONTRAT })).toBeNull();
  });

  it("rien ne part sans aperçu, et l'envoi met le suivi à jour tout de suite", async () => {
    const u = userEvent.setup();
    render(<EnvoiLienDossier apporteurId={ID} />);
    await u.click(screen.getByRole("button", { name: BOUTON_CONTRAT }));
    // L'aperçu s'ouvre (« Modifier le texte » n'existe que là) : c'est LUI qui partira.
    expect(await screen.findByRole("button", { name: "Modifier le texte" })).toBeInTheDocument();
    expect(h.apercu).toHaveBeenCalledWith({ apporteurId: ID, mot: "" });
    expect(h.envoyer).not.toHaveBeenCalled();

    await u.click(screen.getByRole("button", { name: BOUTON_CONTRAT }));
    const suivi = /^Contrat et documents envoyés le \d{2}\/\d{2}\/\d{4} à \d{2}:\d{2}/;
    expect(await screen.findByText(suivi)).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Lien envoyé.");
    expect(h.envoyer).toHaveBeenCalledTimes(1);
    // La fiche est relue derrière : c'est le journal des e-mails qui fait foi.
    expect(h.refresh).toHaveBeenCalled();
  });
});
