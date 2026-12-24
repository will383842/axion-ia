/**
 * Le bloc « Contrat et documents » de la fiche apporteur : un bouton, l'aperçu (que Will peut
 * réécrire), l'envoi — et un SUIVI visible sans cliquer : « Pas encore envoyé », ou
 * « Contrat et documents envoyés le 02/10/2026 à 11:30 (la fiche des commissions, le livret, le
 * guide de démarrage et la fiche Loi IA) », avec les relances J+3 / J+7 déjà parties.
 *
 * Rien ne part sans aperçu, et le suivi se met à jour dès l'envoi réussi, sans attendre la
 * relecture de la fiche (qui est demandée quand même : le journal des e-mails fait foi).
 */

import { render, screen, within, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  apercu: vi.fn(),
  envoyer: vi.fn(),
  refresh: vi.fn(),
  renvoyer: vi.fn(),
  apercuRenvoi: vi.fn(),
  revoquer: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: h.refresh, push: vi.fn() }),
}));

// DOCUMENTS_ANNEXES vient du module serveur : Prisma n'a rien à faire dans ce test de rendu.
vi.mock("@/lib/prisma", () => ({ prisma: {} }));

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
  apercuRenvoiContratSigneAction: (i: unknown) => h.apercuRenvoi(i),
  renvoyerContratSigneAction: (i: unknown) => h.renvoyer(i),
  revoquerEtRenvoyerLienAction: (i: unknown) => h.revoquer(i),
}));

import { DOCUMENTS_ANNEXES } from "@/features/apporteurs-reseau/documents-joints";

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
// Dérivé de DOCUMENTS_ANNEXES : une pièce oubliée dans le libellé fait échouer ce test.
const LIBELLES = DOCUMENTS_ANNEXES.map((d) => d.libelleConsole);
const LISTE_DOCUMENTS = `${LIBELLES.slice(0, -1).join(", ")} et ${LIBELLES.at(-1)}`;
// Sans lecture du contenu de l'e-mail (en file, ou copie absente) : on ne promet AUCUNE pièce.
const LIBELLE_CONTRAT = "Lien du dossier et du contrat envoyé le 02/10/2026 à 11:30.";
const BOUTON_CONTRAT = "Envoyer le contrat et les documents";
const BOUTON_ESPACE = "Envoyer le lien de son espace";
const EMAIL_APERCU = {
  gabarit: "apporteur-dossier-lien",
  sujet: "Votre contrat d'apporteur, en ligne",
  html: "<p>Bonjour Camille</p>",
  destinataire: "camille@exemple.test",
  apercu: { html: "<p>Bonjour Camille</p>", objet: "Votre contrat d'apporteur, en ligne" },
  texteDefaut: "Bonjour Camille, voici votre contrat.",
};

/**
 * Le bouton, une fois l'action précédente VRAIMENT finie. L'aperçu peut s'afficher un instant avant la fin
 * de la transition : le bouton est alors encore désactivé (« Envoi… »), et un clic se perd.
 */
function boutonPret(name: string) {
  return waitFor(() => {
    const bouton = screen.getByRole("button", { name });
    expect(bouton).toBeEnabled();
    return bouton;
  });
}

beforeEach(() => {
  // jsdom n'implémente pas <dialog>.showModal / close (AdminConfirmDialog).
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function close() {
    this.removeAttribute("open");
  };
  vi.clearAllMocks();
  h.apercu.mockResolvedValue({ ok: true, dejaEnvoyeLe: null, email: EMAIL_APERCU });
  h.envoyer.mockResolvedValue({ ok: true, message: "Contrat et documents envoyés." });
  h.renvoyer.mockResolvedValue({ ok: true, message: "Contrat signé renvoyé." });
  h.revoquer.mockResolvedValue({ ok: true, message: "Lien révoqué et renvoyé." });
});

describe("le suivi d'envoi, affiché sans cliquer", () => {
  it("aucun envoi : « Pas encore envoyé »", () => {
    expect(libelleSuiviEnvoi(AUCUN, false)).toBe("Pas encore envoyé.");
  });

  it("envoi du contrat : la date, l'heure, et les documents joints", () => {
    expect(libelleSuiviEnvoi(DU_CONTRAT, false)).toBe(LIBELLE_CONTRAT);
  });

  it("lien parti SANS pièce jointe : le bloc le dit, il n'annonce aucun document", () => {
    const suivi: SuiviEnvoi = {
      ...AUCUN,
      envoiDossier: { le: ENVOI, emailLogId: "log-1", pieces: [] },
    };
    expect(libelleSuiviEnvoi(suivi, false)).toBe(
      "Lien du dossier et du contrat envoyé le 02/10/2026 à 11:30, sans pièce jointe.",
    );
  });

  it("lien parti avec ses quatre annexes : elles sont nommées, d'après les noms de fichier", () => {
    const suivi: SuiviEnvoi = {
      ...AUCUN,
      envoiDossier: {
        le: ENVOI,
        emailLogId: "log-1",
        pieces: LIBELLES,
      },
    };
    expect(libelleSuiviEnvoi(suivi, false)).toBe(
      `Lien du dossier et du contrat envoyé le 02/10/2026 à 11:30, avec en pièces jointes : ${LISTE_DOCUMENTS}.`,
    );
  });

  it("lien parti avec une seule annexe : seule celle-là est nommée", () => {
    const suivi: SuiviEnvoi = {
      ...AUCUN,
      envoiDossier: {
        le: ENVOI,
        emailLogId: "log-1",
        pieces: [LIBELLES[1]!],
      },
    };
    const l = libelleSuiviEnvoi(suivi, false);
    expect(l).toContain(LIBELLES[1]!);
    expect(l).not.toContain(LIBELLES[0]!);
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

  it("envoi de l'espace seul, dossier non signé : c'est lui qui est mis en avant", () => {
    const suivi: SuiviEnvoi = {
      envoiDossier: null,
      envoiEspace: { le: ENVOI, emailLogId: "log-2" },
      relances: [],
    };
    expect(libelleSuiviEnvoi(suivi, false)).toBe(
      "Lien de son espace envoyé le 02/10/2026 à 11:30.",
    );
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

    await u.click(await boutonPret(BOUTON_CONTRAT));
    const suivi = /^Lien du dossier et du contrat envoyé le \d{2}\/\d{2}\/\d{4} à \d{2}:\d{2}/;
    expect(await screen.findByText(suivi)).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Contrat et documents envoyés.");
    expect(h.envoyer).toHaveBeenCalledWith(
      expect.objectContaining({ apporteurId: ID, confirmerRenvoi: false }),
    );
    // La fiche est relue derrière : c'est le journal des e-mails qui fait foi.
    expect(h.refresh).toHaveBeenCalled();
  });

  it("déjà envoyé : l'alerte le dit, et l'envoi exige la confirmation du renvoi", async () => {
    const u = userEvent.setup();
    h.apercu.mockResolvedValueOnce({
      ok: true,
      dejaEnvoyeLe: "6 octobre",
      email: EMAIL_APERCU,
    });
    render(<EnvoiLienDossier apporteurId={ID} />);
    await u.click(screen.getByRole("button", { name: BOUTON_CONTRAT }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Contrat et documents déjà envoyés le 6 octobre.",
    );
    await u.click(await boutonPret("Renvoyer quand même"));
    expect(h.envoyer).toHaveBeenCalledWith(
      expect.objectContaining({ apporteurId: ID, confirmerRenvoi: true }),
    );
  });

  it("annuler la confirmation ne renvoie rien", async () => {
    const u = userEvent.setup();
    render(<EnvoiLienDossier apporteurId={ID} />);
    await u.click(screen.getByRole("button", { name: BOUTON_CONTRAT }));
    await u.click(await boutonPret("Annuler"));
    expect(screen.queryByRole("button", { name: "Annuler" })).toBeNull();
    expect(h.envoyer).not.toHaveBeenCalled();
  });

  it("contrat signé : la liste « Ce qui part » s'affiche, puis la confirmation rejoue l'e-mail", async () => {
    h.apercuRenvoi.mockResolvedValue({
      ok: true,
      pieces: {
        pieces: [
          {
            nom: "Contrat signé des deux parties",
            fichier: "c.pdf",
            detail: "c.pdf",
            taille: 200_000,
            etat: "partira",
          },
          {
            nom: "Livret",
            fichier: "l.pdf",
            detail: "l.pdf",
            taille: null,
            etat: "absente",
            precision: "absente du stockage : ne partira pas",
          },
        ],
      },
    });
    const u = userEvent.setup();
    render(<EnvoiLienDossier apporteurId={ID} contratSigne />);
    await u.click(screen.getByRole("button", { name: "Renvoyer le contrat signé" }));
    expect(await screen.findByText("Ce qui part avec cet e-mail")).toBeInTheDocument();
    expect(screen.getByText("absente du stockage : ne partira pas")).toBeInTheDocument();
    expect(h.renvoyer).not.toHaveBeenCalled();
    await u.click(await boutonPret("Confirmer le renvoi du contrat signé"));
    expect(await screen.findByText("Contrat signé renvoyé.")).toBeInTheDocument();
    expect(h.renvoyer).toHaveBeenCalledWith({ apporteurId: ID });
  });

  it("révoquer le lien : l'action n'est PAS appelée si le dialogue est annulé", async () => {
    const u = userEvent.setup();
    render(<EnvoiLienDossier apporteurId={ID} lienEspace />);
    await u.click(screen.getByRole("button", { name: "Révoquer et renvoyer le lien" }));
    const dialogue = await screen.findByRole("dialog", { hidden: true });
    expect(dialogue).toHaveTextContent(
      "L'ancien lien cessera de fonctionner immédiatement et un nouveau lien sera envoyé à l'apporteur. Continuer ?",
    );
    await u.click(within(dialogue).getByRole("button", { name: "Annuler", hidden: true }));
    expect(h.revoquer).not.toHaveBeenCalled();
    expect(screen.queryByText("Lien révoqué et renvoyé.")).toBeNull();
  });

  it("révoquer le lien : confirmé, l'action part avec l'apporteur", async () => {
    const u = userEvent.setup();
    render(<EnvoiLienDossier apporteurId={ID} lienEspace />);
    const bouton = screen.getByRole("button", { name: "Révoquer et renvoyer le lien" });
    expect(bouton.className).toContain("admin-button-danger");
    await u.click(bouton);
    const dialogue = await screen.findByRole("dialog", { hidden: true });
    await u.click(
      within(dialogue).getByRole("button", { name: "Révoquer et renvoyer", hidden: true }),
    );
    expect(await screen.findByText("Lien révoqué et renvoyé.")).toBeInTheDocument();
    expect(h.revoquer).toHaveBeenCalledWith({ apporteurId: ID });
  });

  it("D3 : l'alerte de renvoi nomme ce qui est parti (lien de l'espace)", async () => {
    const u = userEvent.setup();
    h.apercu.mockResolvedValueOnce({ ok: true, dejaEnvoyeLe: "6 octobre", email: EMAIL_APERCU });
    render(<EnvoiLienDossier apporteurId={ID} lienEspace />);
    await u.click(screen.getByRole("button", { name: "Envoyer le lien de son espace" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Lien de son espace déjà envoyé le 6 octobre.",
    );
  });
});
