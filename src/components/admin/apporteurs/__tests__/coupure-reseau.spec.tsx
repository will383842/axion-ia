/**
 * AU16 : console Apporteurs, une action serveur qui LÈVE (réseau coupé, panne) ne fait jamais tomber
 * l'écran. Un message français s'affiche, sans détail technique, et la saisie reste à l'écran.
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ action: vi.fn(), apercu: vi.fn() }));

vi.mock("@/features/apporteurs-reseau/avenant/console-actions", () => ({
  apercuAvenantAction: m.apercu,
  apercuTousEligiblesAction: m.apercu,
  enregistrerAcceptationAvenantAction: m.action,
  proposerAvenantAction: m.action,
  proposerAvenantATousAction: m.action,
  relancerAvenantAction: m.action,
  retirerPropositionAvenantAction: m.action,
}));
vi.mock("@/features/apporteurs-reseau/actions-regime-tva", () => ({
  annulerChangementRegimeTvaAction: m.action,
  changerRegimeTvaAction: m.action,
  piecesEmisesDepuisAction: m.apercu,
}));
vi.mock("@/features/apporteurs-reseau/actions-identite", () => ({
  corrigerCoordonneesAction: m.action,
  corrigerNomAction: m.action,
}));
vi.mock("@/features/apporteurs-reseau/actions-modeles-emails", () => ({
  apercuModeleAction: m.apercu,
  enregistrerModeleAction: m.action,
  reinitialiserModeleAction: m.action,
}));
vi.mock("@/features/apporteurs-reseau/actions-presentations", () => ({
  apercuReponseAction: m.apercu,
  creerPresentationAction: m.action,
  repondreAction: m.action,
  verifierSirenAction: m.apercu,
}));
vi.mock("@/features/apporteurs-reseau/actions-etablissement", () => ({
  apercuExtensionAction: m.apercu,
  etendreALEntrepriseAction: m.action,
}));
vi.mock("@/components/admin/ui/LecteurEmail", () => ({
  LecteurEmail: ({ titre }: { titre: string }) => <div>{titre}</div>,
}));

import { MESSAGE_ERREUR_SERVEUR, MESSAGE_HORS_LIGNE } from "@/features/apporteurs-reseau/appel-sur";

import { EtendreALEntreprise } from "../entreprises/EtendreALEntreprise";
import { NouvellePresentationForm } from "../entreprises/NouvellePresentationForm";
import { ReponsePresentation } from "../entreprises/ReponsePresentation";
import { BlocAvenant } from "../fiche/BlocAvenant";
import { ChangerRegimeTva } from "../fiche/ChangerRegimeTva";
import { CorrigerCoordonnees } from "../fiche/CorrigerCoordonnees";
import { CorrigerNom } from "../fiche/CorrigerNom";
import { ProposerAvenantATous } from "../fiche/ProposerAvenantATous";
import { ModelesEmails } from "../modeles/ModelesEmails";

const ID = "11111111-1111-4111-8111-111111111111";
const u = userEvent.setup();
const clic = (name: string | RegExp) => u.click(screen.getByRole("button", { name }));

beforeEach(() => {
  m.action.mockReset().mockRejectedValue(new Error("détail technique secret"));
  m.apercu.mockReset().mockRejectedValue(new Error("détail technique secret"));
  vi.stubGlobal("navigator", { ...navigator, onLine: true });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function messageClair(texte = MESSAGE_ERREUR_SERVEUR) {
  expect(await screen.findByRole("alert")).toHaveTextContent(texte);
  expect(document.body.textContent).not.toContain("secret");
}

const avenant = (enregistrable: boolean) => (
  <BlocAvenant
    apporteurId={ID}
    eligibilite
    versionSignee="2.7"
    ligne={null}
    relancePossible={false}
    enregistrable={enregistrable}
  />
);

describe("console Apporteurs : une coupure ne fait pas tomber l'écran", () => {
  it("avenant : l'enregistrement de l'acceptation", async () => {
    render(avenant(true));
    await clic("Enregistrer l'acceptation");
    await messageClair();
  });

  it("avenant : l'aperçu d'un geste, hors ligne", async () => {
    vi.stubGlobal("navigator", { ...navigator, onLine: false });
    render(avenant(false));
    await clic("Proposer l'avenant 2.8");
    await messageClair(MESSAGE_HORS_LIGNE);
  });

  it("proposer à tous : l'aperçu, puis l'envoi (la liste et les cases restent)", async () => {
    render(<ProposerAvenantATous />);
    await clic(/Aperçu des éligibles/);
    await messageClair();
    m.apercu.mockResolvedValue({
      ok: true,
      eligibles: [{ id: "a1", nom: "Essai", versionSignee: "2.7" }],
    });
    await clic(/Aperçu des éligibles/);
    await u.click(await screen.findByLabelText(/relu la liste/));
    // Le message du premier échec ne survit pas à un aperçu réussi.
    expect(screen.queryByRole("alert")).toBeNull();
    await u.click(screen.getByLabelText(/e-mail « avenant proposé »/));
    await clic(/Proposer l'avenant à tous/);
    await messageClair();
    expect(screen.getByLabelText(/relu la liste/)).toBeChecked();
  });

  it("régime de TVA : la lecture des pièces émises, puis l'enregistrement ; la saisie reste", async () => {
    render(<ChangerRegimeTva apporteurId={ID} regimeActuel="franchise_293b" historique={[]} />);
    await u.type(screen.getByPlaceholderText("FR12345678901"), "FR00000000000");
    await u.type(screen.getByPlaceholderText("01/12/2026"), "01/12/2026");
    await u.tab();
    await messageClair();
    await clic("Enregistrer");
    await waitFor(() => expect(m.action).toHaveBeenCalledTimes(1));
    await messageClair();
    expect(screen.getByPlaceholderText("FR12345678901")).toHaveValue("FR00000000000");
    expect(screen.getByPlaceholderText("01/12/2026")).toHaveValue("01/12/2026");
  });

  it("rattrapage : l'erreur de « Vérifier » ne double pas celle de l'enregistrement", async () => {
    const { container } = render(<NouvellePresentationForm apporteurs={[{ id: ID, nom: "E" }]} />);
    await u.type(screen.getByLabelText(/SIRET de l'établissement visité/), "90143483700018");
    await clic("Vérifier");
    await messageClair();
    fireEvent.submit(container.querySelector("form")!);
    await waitFor(() => expect(m.action).toHaveBeenCalledTimes(1));
    await screen.findByRole("button", { name: "Enregistrer" });
    expect(screen.getAllByRole("alert")).toHaveLength(1);
  });

  it("régime de TVA : l'erreur de lecture des pièces s'efface dès le début de l'enregistrement", async () => {
    let finir = () => {};
    m.action.mockImplementationOnce(
      () => new Promise((ok) => (finir = () => ok({ ok: true, message: "Enregistré." }))),
    );
    render(<ChangerRegimeTva apporteurId={ID} regimeActuel="franchise_293b" historique={[]} />);
    await u.type(screen.getByPlaceholderText("FR12345678901"), "FR00000000000");
    await u.type(screen.getByPlaceholderText("01/12/2026"), "01/12/2026");
    await u.tab();
    await messageClair();
    await clic("Enregistrer");
    await waitFor(() => expect(m.action).toHaveBeenCalledTimes(1));
    const pendant = screen.queryAllByRole("alert").length;
    // La promesse est toujours résolue : une transition en suspens bloquerait les tests suivants.
    await act(async () => finir());
    expect(pendant).toBe(0);
  });

  it("régime de TVA : l'annulation d'un changement prévu", async () => {
    const prevu = { id: "c1", libelle: "Facture la TVA", effetLe: "01/12/2026" };
    render(
      <ChangerRegimeTva
        apporteurId={ID}
        regimeActuel={null}
        historique={[{ ...prevu, saisiLe: "01/11/2026", annule: false, aVenir: true }]}
      />,
    );
    await clic("Annuler ce changement");
    await messageClair();
  });

  it("coordonnées : la correction ; la saisie reste", async () => {
    render(
      <CorrigerCoordonnees apporteurId={ID} email="a@exemple.invalid" telephone="" adresse="" />,
    );
    await u.type(screen.getByLabelText("Adresse"), "1 rue de l'Essai");
    await clic("Enregistrer");
    await messageClair();
    expect(screen.getByLabelText("Adresse")).toHaveValue("1 rue de l'Essai");
  });

  it("coordonnées : l'adresse vérifiée par appel", async () => {
    render(
      <CorrigerCoordonnees
        apporteurId={ID}
        email="a@exemple.invalid"
        telephone=""
        adresse=""
        marqueActive
      />,
    );
    await clic("Adresse vérifiée par appel");
    await clic("Oui, adresse vérifiée");
    await messageClair();
  });

  it("nom : la correction ; la saisie reste", async () => {
    render(<CorrigerNom apporteurId={ID} prenom="Essai" nom="Test" />);
    await u.type(screen.getByLabelText("Prénom"), "x");
    await clic("Enregistrer");
    await messageClair();
    expect(screen.getByLabelText("Prénom")).toHaveValue("Essaix");
  });

  it.each(["Voir l'aperçu", "Enregistrer", "Revenir au modèle d'origine"])(
    "modèle d'e-mail, « %s » : le brouillon reste",
    async (bouton) => {
      render(
        <ModelesEmails
          modeles={[
            {
              gabarit: "g",
              libelle: "Modèle",
              objetDefaut: "Objet d'origine",
              texteDefaut: "Texte d'origine",
              objet: "Objet",
              texte: "Texte",
              variables: [],
            },
          ]}
        />,
      );
      await u.type(screen.getByLabelText("Objet"), " modifié");
      // « Enregistrer » ne s'ouvre qu'après l'aperçu : lui réussit, la coupure vient ensuite.
      if (bouton === "Enregistrer") {
        m.apercu.mockResolvedValueOnce({
          ok: true,
          sujet: "Objet modifié",
          apercu: { html: "<p>ok</p>", texte: "ok", objet: "Objet modifié" },
          empreinte: "e",
        });
        await clic("Voir l'aperçu");
        await vi.waitFor(() =>
          expect(screen.getByRole("button", { name: "Enregistrer" })).toBeEnabled(),
        );
      }
      await clic(bouton);
      await messageClair();
      expect(screen.getByLabelText("Objet")).toHaveValue("Objet modifié");
      expect(screen.getByLabelText("Objet")).toBeEnabled();
    },
  );
});

describe("réponse à une entreprise présentée : une coupure garde l'aperçu et le texte réécrit", () => {
  const emails = [
    {
      destinataire: "x@exemple.invalid",
      sujet: "Sujet",
      apercu: {},
      gabarit: "apporteur-presentation-recue",
      texteDefaut: "Texte d'origine",
    },
  ];

  it("la préparation de l'aperçu", async () => {
    render(<ReponsePresentation id={ID} nomFamilleSuggere="Test" />);
    await clic("Bien reçu");
    await clic("Voir les e-mails avant envoi");
    await messageClair();
    expect(screen.getByRole("button", { name: "Voir les e-mails avant envoi" })).toBeEnabled();
  });

  it("l'actualisation puis l'envoi", async () => {
    m.apercu.mockResolvedValueOnce({ etat: "apercu", emails });
    render(<ReponsePresentation id={ID} nomFamilleSuggere="Test" />);
    await clic("Bien reçu");
    await clic("Voir les e-mails avant envoi");
    await u.click(await screen.findByRole("button", { name: "Modifier le texte" }));
    const zone = screen.getByRole("textbox");
    await u.type(zone, " réécrit");
    await clic(/Actualiser/);
    await messageClair();
    expect(screen.getByRole("textbox")).toHaveValue("Texte d'origine réécrit");

    // Le réseau revient : le message disparaît, puis l'envoi coupe à son tour.
    m.apercu.mockResolvedValueOnce({ etat: "apercu", emails });
    await clic(/Actualiser/);
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    await clic("Envoyer");
    await messageClair();
    expect(screen.getByRole("region", { name: "Aperçu" })).toBeInTheDocument();
    expect(m.action).toHaveBeenCalledTimes(1);
  });
});

describe("nouvelle entreprise présentée", () => {
  const rendre = () => render(<NouvellePresentationForm apporteurs={[{ id: ID, nom: "ESSAI" }]} />);

  it("la vérification du SIRET ; le numéro reste", async () => {
    rendre();
    await u.type(screen.getByLabelText(/SIRET de l'établissement/), "123");
    await clic("Vérifier");
    await messageClair();
    expect(screen.getByLabelText(/SIRET de l'établissement/)).toHaveValue("123");
  });

  async function remplir() {
    rendre();
    await u.selectOptions(screen.getByLabelText("Apporteur"), ID);
    await u.type(screen.getByLabelText(/SIRET de l'établissement/), "123");
    await u.type(screen.getByLabelText("Personne présentée"), "Essai Test");
    await u.type(screen.getByLabelText("E-mail"), "x@exemple.invalid");
    await clic("Enregistrer");
  }

  it("l'enregistrement ; toute la saisie reste", async () => {
    await remplir();
    await messageClair();
    expect(m.action.mock.calls[0]![1].get("personneNom")).toBe("Essai Test");
    expect(screen.getByLabelText("Apporteur")).toHaveValue(ID);
    expect(screen.getByLabelText("Personne présentée")).toHaveValue("Essai Test");
    expect(screen.getByLabelText("E-mail")).toHaveValue("x@exemple.invalid");
  });

  it("une réussite vide les champs, comme avant", async () => {
    m.action.mockResolvedValue({ etat: "ok", message: "Enregistrée." });
    await remplir();
    expect(await screen.findByRole("status")).toHaveTextContent("Enregistrée.");
    await waitFor(() => expect(screen.getByLabelText("Personne présentée")).toHaveValue(""));
  });
});

describe("extension à toute l'entreprise", () => {
  const ouvrir = "Étendre à toute l'entreprise";

  it("la lecture des exclusions ; le bouton reste utilisable", async () => {
    render(<EtendreALEntreprise id={ID} />);
    await clic(ouvrir);
    await messageClair();
    expect(screen.getByRole("button", { name: ouvrir })).toBeEnabled();
  });

  it("la validation, hors ligne ; la liste des exclusions reste", async () => {
    m.apercu.mockResolvedValue({
      ok: true,
      exclusions: [{ siret: "00000000000000", raison: "essai" }],
    });
    render(<EtendreALEntreprise id={ID} />);
    await clic(ouvrir);
    vi.stubGlobal("navigator", { ...navigator, onLine: false });
    await clic("Oui, étendre");
    await messageClair(MESSAGE_HORS_LIGNE);
    expect(screen.getByText(/00000000000000/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Oui, étendre" })).toBeEnabled();
  });
});
