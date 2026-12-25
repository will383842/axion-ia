// @vitest-environment jsdom
/**
 * E-mail écrit à la main, lot 5 : ce que l'écran tient. Personne bloquée, aperçu périmé, texte
 * jamais perdu sans question, liens inertes, clavier et focus. Les actions serveur sont doublées.
 */
import { readFileSync } from "node:fs";

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const a = vi.hoisted(() => ({
  ouvrir: vi.fn(),
  apercu: vi.fn(),
  envoyer: vi.fn(),
  annoncer: vi.fn(),
  finaliser: vi.fn(),
  retirer: vi.fn(),
  rejouer: vi.fn(),
  refresh: vi.fn(),
}));
vi.mock("@/features/email-manuel/actions", () => ({
  ouvrirComposeurAction: a.ouvrir,
  apercuAction: a.apercu,
  envoyerAction: a.envoyer,
  annoncerPiecesAction: a.annoncer,
  finaliserPiecesAction: a.finaliser,
  retirerPieceAction: a.retirer,
  rejouerAction: a.rejouer,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: a.refresh }) }));

import { BoutonEnvoyerEmail } from "../BoutonEnvoyerEmail";
import ComposeurEmail from "../ComposeurEmail";
import { ReessayerEmail } from "../ReessayerEmail";

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
    this.dispatchEvent(new Event("close"));
  };
});

const CAMILLE = {
  adresseId: "a1",
  contactId: "c1",
  nom: "Camille Test",
  email: "camille@exemple.example",
  salutation: "Bonjour Camille,",
  avertissement: null,
  origineInformation: null,
  blocage: null,
};
const ALEX = {
  ...CAMILLE,
  adresseId: "a2",
  nom: "Alex Test",
  email: "alex@exemple.example",
  salutation: "Bonjour Alex,",
};
/** La forme annoncée pour une personne bloquée : ni nom, ni adresse. */
const BLOQUEE = {
  adresseId: "a3",
  blocage: "Cette personne a demandé l'effacement de ses données.",
};

const brouillon = (adresseId = "a1") => ({
  id: "e1",
  adresseId,
  objet: "",
  corpsSource: "Bonjour Camille,\n\n",
});
const ouverture = (destinataires: unknown[] = [CAMILLE], pieces: unknown[] = []) => ({
  ok: true,
  brouillon: brouillon(),
  destinataires,
  pieces,
});
const APERCU = {
  ok: true,
  objet: "Mon objet",
  html: '<p><a href="https://axion-ia.com/opposition?t=secret-jeton">Me désinscrire</a></p>',
  empreinte: "h1",
  pieces: [],
};

beforeEach(() => {
  vi.clearAllMocks();
  a.ouvrir.mockResolvedValue(ouverture());
  a.apercu.mockResolvedValue(APERCU);
  a.envoyer.mockResolvedValue({ ok: true, dejaParti: false });
});
afterEach(cleanup);

async function ouvrir() {
  const onFermer = vi.fn();
  render(<ComposeurEmail entiteType="Client" entiteId="f1" onFermer={onFermer} />);
  await screen.findByLabelText("À qui ?");
  return onFermer;
}
const champ = (nom: string) => screen.getByLabelText(nom) as HTMLInputElement;
const saisir = (nom: string, value: string) => fireEvent.change(champ(nom), { target: { value } });
const bouton = (name: string) => screen.queryByRole("button", { name });
const dialogue = () => document.querySelector("dialog") as HTMLDialogElement;

async function jusquALApercu() {
  saisir("Objet", "Mon objet");
  saisir("Message", "Bonjour Camille,\n\nVoici.");
  fireEvent.click(bouton("Voir l'aperçu")!);
  await screen.findByRole("button", { name: "Envoyer" });
}

describe("personne bloquée", () => {
  it("sans nom ni adresse : libellée, message rouge, ni aperçu ni envoi", async () => {
    a.ouvrir.mockResolvedValue(ouverture([CAMILLE, BLOQUEE]));
    await ouvrir();
    saisir("Objet", "Mon objet");
    saisir("À qui ?", "a3");
    expect(screen.getByRole("option", { name: "Personne bloquée (2)" })).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toBe(BLOQUEE.blocage);
    expect(champ("À qui ?").getAttribute("aria-describedby")).toBe("em-blocage");
    expect(bouton("Voir l'aperçu")).toBeNull();
    expect(bouton("Envoyer")).toBeNull();
    expect(document.body.textContent).not.toContain("undefined");
  });

  it("revenir d'une personne bloquée : la salutation suit toujours", async () => {
    a.ouvrir.mockResolvedValue(ouverture([CAMILLE, BLOQUEE, ALEX]));
    await ouvrir();
    saisir("À qui ?", "a3");
    saisir("À qui ?", "a2");
    expect(champ("Message").value).toBe("Bonjour Alex,\n\n");
  });
});

describe("aperçu", () => {
  it.each([
    ["Objet", "Autre objet"],
    ["Message", "Autre texte"],
    ["À qui ?", "a2"],
  ])("modifier « %s » périme l'aperçu et retire « Envoyer »", async (nom, valeur) => {
    a.ouvrir.mockResolvedValue(ouverture([CAMILLE, ALEX]));
    await ouvrir();
    await jusquALApercu();
    saisir(nom, valeur);
    expect(screen.queryByRole("region", { name: "Aperçu exact" })).toBeNull();
    expect(bouton("Envoyer")).toBeNull();
  });

  it("retirer une pièce périme l'aperçu et rend le focus au champ fichiers", async () => {
    const piece = { id: "p1", nomFichier: "devis.pdf", tailleOctets: 2048 };
    a.ouvrir.mockResolvedValue(ouverture([CAMILLE], [piece]));
    a.retirer.mockResolvedValue({ ok: true, joignables: [] });
    await ouvrir();
    await jusquALApercu();
    fireEvent.click(bouton("Retirer devis.pdf")!);
    expect(bouton("Envoyer")).toBeNull();
    await waitFor(() =>
      expect(document.activeElement).toBe(champ("Fichiers joints (5 au plus, 10 Mo en tout)")),
    );
  });

  it("aucun lien suivable, ni au clavier : href retiré et jeton absent", async () => {
    await ouvrir();
    await jusquALApercu();
    const srcdoc = document.querySelector("iframe")?.getAttribute("srcdoc") ?? "";
    expect(srcdoc).toContain("Me désinscrire");
    const doc = new DOMParser().parseFromString(srcdoc, "text/html");
    expect(doc.querySelectorAll("a[href]")).toHaveLength(0);
    expect(srcdoc).not.toContain("secret-jeton");
  });

  it("le focus va sur l'aperçu (pas sur « Envoyer »), puis sur « Terminer »", async () => {
    await ouvrir();
    await jusquALApercu();
    expect(document.activeElement).toBe(screen.getByRole("region", { name: "Aperçu exact" }));
    fireEvent.click(bouton("Envoyer")!);
    const terminer = await screen.findByRole("button", { name: "Terminer" });
    expect(document.activeElement).toBe(terminer);
    expect(a.envoyer).toHaveBeenCalledWith({ emailManuelId: "e1", empreinte: "h1" });
  });
});

describe("fermeture", () => {
  it("rien de saisi : Échap ferme sans question", async () => {
    const onFermer = await ouvrir();
    fireEvent.keyDown(dialogue(), { key: "Escape" });
    expect(onFermer).toHaveBeenCalledOnce();
  });

  it("texte saisi : question, focus sur « Continuer d'écrire », Échap revient au champ", async () => {
    const onFermer = await ouvrir();
    saisir("Message", "Bonjour Camille,\n\nVoici.");
    champ("Message").focus();
    fireEvent.keyDown(champ("Message"), { key: "Escape" });
    expect(screen.getByRole("alertdialog")).toBeTruthy();
    expect(document.activeElement).toBe(bouton("Continuer d'écrire"));
    fireEvent.keyDown(document.activeElement!, { key: "Escape" });
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(document.activeElement).toBe(champ("Message"));
    expect(onFermer).not.toHaveBeenCalled();
    fireEvent.click(bouton("Fermer")!);
    fireEvent.click(bouton("Fermer et perdre le texte")!);
    expect(onFermer).toHaveBeenCalledOnce();
  });
});

describe("bouton et composeur", () => {
  it("le composeur ne s'ouvre qu'au clic, puis le focus revient au bouton", async () => {
    render(<BoutonEnvoyerEmail entiteType="ClientContact" entiteId="c1" nom="Camille Test" />);
    expect(a.ouvrir).not.toHaveBeenCalled();
    const declencheur = bouton("Écrire un e-mail à Camille Test")!;
    fireEvent.click(declencheur);
    await screen.findByLabelText("À qui ?");
    fireEvent.click(bouton("Fermer")!);
    await waitFor(() => expect(document.activeElement).toBe(declencheur));
  });

  it("hors du premier chargement : aucune importation statique du composeur", () => {
    const source = readFileSync("src/components/admin/email-manuel/BoutonEnvoyerEmail.tsx", "utf8");
    expect(source).toContain('dynamic(() => import("./ComposeurEmail")');
    expect(source).not.toMatch(/^import [^\n]*ComposeurEmail/m);
  });
});

describe("« Réessayer »", () => {
  it("la réponse reste et garde le focus quand le bouton disparaît", async () => {
    a.rejouer.mockResolvedValue({ ok: true, dejaParti: false });
    const { rerender } = render(<ReessayerEmail emailManuelId="e1" objet="Devis" possible />);
    fireEvent.click(bouton("Réessayer l'envoi : Devis")!);
    await screen.findByText("C'est relancé.");
    rerender(<ReessayerEmail emailManuelId="e1" objet="Devis" possible={false} />);
    expect(bouton("Réessayer l'envoi : Devis")).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("status"));
    expect(screen.getByRole("status").textContent).toBe("C'est relancé.");
  });
});
