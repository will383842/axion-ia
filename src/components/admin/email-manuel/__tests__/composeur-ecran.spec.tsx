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
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole("region", { name: "Aperçu exact" })),
    );
    fireEvent.click(bouton("Envoyer")!);
    const terminer = await screen.findByRole("button", { name: "Terminer" });
    await waitFor(() => expect(document.activeElement).toBe(terminer));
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

const PIECE_LONGUE = { id: "p9", nomFichier: "devis.pdf", tailleOctets: 2048, prete: false };
const champFichiers = () => champ("Fichiers joints (5 au plus, 10 Mo en tout)");
const joindre = () =>
  fireEvent.change(champFichiers(), {
    target: { files: [new File(["x"], "devis.pdf", { type: "application/pdf" })] },
  });
const annonce = () => ({
  ok: true,
  jeton: "j",
  envois: [{ id: "p9", nomFichier: "devis.pdf", url: "https://stockage.example/x", taille: 2048 }],
});

describe("pièce pas vérifiée", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true }));
    a.annoncer.mockResolvedValue(annonce());
    a.retirer.mockResolvedValue({ ok: true, joignables: [] });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("antivirus muet : elle reste visible, avec « Retirer »", async () => {
    a.finaliser.mockResolvedValue({
      ok: true,
      pieces: [{ id: "p9", statut: "antivirus_indisponible", message: "Antivirus indisponible." }],
      joignables: [PIECE_LONGUE],
    });
    await ouvrir();
    joindre();
    await screen.findByText("Antivirus indisponible.");
    expect(await screen.findByText(/Pas vérifié : retirez-le/)).toBeTruthy();
    fireEvent.click(bouton("Retirer devis.pdf")!);
    await waitFor(() => expect(bouton("Retirer devis.pdf")).toBeNull());
    expect(a.retirer).toHaveBeenCalledWith({ emailManuelId: "e1", pieceId: "p9" });
  });

  it.each([
    ["coupure", () => a.finaliser.mockRejectedValue(new Error("réseau"))],
    ["refus", () => a.finaliser.mockResolvedValue({ ok: false, message: "Indisponible." })],
  ])("fin d'envoi en %s : elle reste visible, avec « Retirer »", async (_n, preparer) => {
    preparer();
    await ouvrir();
    joindre();
    await screen.findByRole("alert");
    expect(bouton("Retirer devis.pdf")).toBeTruthy();
  });

  it("introuvable au serveur : « Retirer » l'enlève de la liste", async () => {
    a.ouvrir.mockResolvedValue(ouverture([CAMILLE], [PIECE_LONGUE]));
    a.retirer.mockResolvedValue({ ok: false, refus: "inconnu", message: "E-mail introuvable." });
    await ouvrir();
    fireEvent.click(bouton("Retirer devis.pdf")!);
    await waitFor(() => expect(bouton("Retirer devis.pdf")).toBeNull());
  });

  it("nom long sans espace : il se coupe, « Retirer » ne rétrécit pas", async () => {
    a.ouvrir.mockResolvedValue(ouverture([CAMILLE], [PIECE_LONGUE]));
    await ouvrir();
    expect(screen.getByText(/devis\.pdf ·/).className).toContain("break-all");
    expect(screen.getByText(/devis\.pdf ·/).className).toContain("min-w-0");
    expect(bouton("Retirer devis.pdf")!.className).toContain("shrink-0");
  });
});

describe("annuler le choix de fichiers", () => {
  it("« cancel » remonté du champ : ni fermeture ni question", async () => {
    const onFermer = await ouvrir();
    fireEvent(champFichiers(), new Event("cancel", { bubbles: true }));
    expect(onFermer).not.toHaveBeenCalled();
    saisir("Objet", "Mon objet");
    fireEvent(champFichiers(), new Event("cancel", { bubbles: true }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });
});

describe("après un envoi qui n'est plus reprenable", () => {
  async function envoyerEtLire(message: string) {
    const onFermer = await ouvrir();
    await jusquALApercu();
    fireEvent.click(bouton("Envoyer")!);
    await screen.findByText(message);
    // La demande est finie : le focus est sur le message.
    await waitFor(() => expect(document.activeElement).toBe(screen.getByText(message)));
    return onFermer;
  }
  function fige() {
    expect(bouton("Voir l'aperçu")).toBeNull();
    expect(bouton("Envoyer")).toBeNull();
    expect(champ("Message").readOnly).toBe(true);
    expect(champ("Objet").readOnly).toBe(true);
    expect((champ("À qui ?") as HTMLInputElement).disabled).toBe(true);
    expect(champFichiers().disabled).toBe(true);
  }

  it.each(["file", "file_incertaine"])(
    "refus « %s » : consigne, « Terminer » sans question",
    async (refus) => {
      a.envoyer.mockResolvedValue({ ok: false, refus, message: "Consigne." });
      const onFermer = await envoyerEtLire("Consigne.");
      fige();
      expect(screen.getByText("Retrouvez-le dans l'onglet E-mails de la fiche.")).toBeTruthy();
      fireEvent.click(bouton("Terminer")!);
      expect(screen.queryByRole("alertdialog")).toBeNull();
      expect(onFermer).toHaveBeenCalledOnce();
    },
  );

  it("réponse perdue : figé, le texte reste, et « Terminer » pose la question", async () => {
    a.envoyer.mockRejectedValue(new Error("réseau"));
    const onFermer = await ouvrir();
    await jusquALApercu();
    fireEvent.click(bouton("Envoyer")!);
    await screen.findByRole("button", { name: "Terminer" });
    fige();
    expect(screen.getByRole("alert").textContent).toContain("On ne sait pas");
    expect(
      screen.getByText(
        "S'il n'y est pas dans quelques minutes, il n'est pas parti : copiez votre texte avant de fermer.",
      ),
    ).toBeTruthy();
    expect(screen.queryByText("Retrouvez-le dans l'onglet E-mails de la fiche.")).toBeNull();
    fireEvent.click(bouton("Terminer")!);
    expect(screen.getByRole("alertdialog")).toBeTruthy();
    expect(onFermer).not.toHaveBeenCalled();
  });

  it.each([
    [false, 0],
    [true, 1],
  ])("réponse perdue, en ligne=%s : %i rafraîchissement de la page", async (enLigne, fois) => {
    const etat = vi.spyOn(navigator, "onLine", "get").mockReturnValue(enLigne);
    a.refresh.mockClear();
    a.envoyer.mockRejectedValue(new Error("réseau"));
    await ouvrir();
    await jusquALApercu();
    fireEvent.click(bouton("Envoyer")!);
    await screen.findByRole("button", { name: "Terminer" });
    expect(a.refresh).toHaveBeenCalledTimes(fois);
    etat.mockRestore();
  });

  it("« autre_message » : affiché, figé, et « Terminer » prévient que ce texte sera perdu", async () => {
    const message = "Un autre message est parti depuis ce brouillon ; celui-ci n'est pas envoyé.";
    a.envoyer.mockResolvedValue({ ok: false, refus: "autre_message", message });
    const onFermer = await envoyerEtLire(message);
    fige();
    expect(
      screen.getByText("Retrouvez le message parti dans l'onglet E-mails de la fiche."),
    ).toBeTruthy();
    fireEvent.click(bouton("Terminer")!);
    expect(screen.getByRole("alertdialog")).toBeTruthy();
    expect(onFermer).not.toHaveBeenCalled();
  });

  it.each(["apercu_perime", "pieces", "debit"])(
    "refus « %s » : reste modifiable",
    async (refus) => {
      a.envoyer.mockResolvedValue({ ok: false, refus, message: "Corrigez." });
      await envoyerEtLire("Corrigez.");
      expect(bouton("Voir l'aperçu")).toBeTruthy();
      expect(champ("Message").readOnly).toBe(false);
      expect(bouton("Terminer")).toBeNull();
    },
  );
});

describe("focus et fermeture pendant une demande", () => {
  it("aperçu refusé : le focus va sur le message d'erreur", async () => {
    a.apercu.mockResolvedValue({ ok: false, message: "Trop d'adresses web." });
    await ouvrir();
    saisir("Objet", "Mon objet");
    saisir("Message", "Bonjour Camille,\n\nVoici.");
    fireEvent.click(bouton("Voir l'aperçu")!);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("alert")));
  });

  it("pendant l'envoi : ni « Fermer », ni Échap, ni « perdre le texte »", async () => {
    let repondre!: (v: unknown) => void;
    a.envoyer.mockReturnValue(new Promise((r) => (repondre = r)));
    const onFermer = await ouvrir();
    await jusquALApercu();
    fireEvent.click(bouton("Fermer")!);
    fireEvent.click(bouton("Envoyer")!);
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect((bouton("Fermer") as HTMLButtonElement).disabled).toBe(true);
    fireEvent.keyDown(dialogue(), { key: "Escape" });
    // Dès le premier appui : un second refermerait la question et masquerait le défaut.
    expect(screen.queryByRole("alertdialog")).toBeNull();
    // Focus retombé hors de la fenêtre : la touche est quand même retenue (`false` = annulée).
    expect(fireEvent.keyDown(document.body, { key: "Escape" })).toBe(false);
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(onFermer).not.toHaveBeenCalled();
    repondre({ ok: true, dejaParti: false });
    await screen.findByRole("button", { name: "Terminer" });
  });
});

describe("changer de destinataire après avoir écrit", () => {
  it("seule la salutation d'office change", async () => {
    a.ouvrir.mockResolvedValue(ouverture([CAMILLE, ALEX]));
    await ouvrir();
    saisir("Message", "Bonjour Camille,\n\nVoici.");
    saisir("À qui ?", "a2");
    expect(champ("Message").value).toBe("Bonjour Alex,\n\nVoici.");
    saisir("Message", "Chère Camille,\n\nVoici.");
    saisir("À qui ?", "a1");
    expect(champ("Message").value).toBe("Chère Camille,\n\nVoici.");
  });
});

describe("blocage « information » (personne bloquée, nom visible)", () => {
  it("message rouge, ni aperçu ni envoi", async () => {
    const blocage = "Cette personne doit d'abord être informée de l'origine de ses coordonnées.";
    a.ouvrir.mockResolvedValue(ouverture([{ ...CAMILLE, blocage }]));
    await ouvrir();
    saisir("Objet", "Mon objet");
    expect(screen.getByRole("option", { name: /Camille Test/ })).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toBe(blocage);
    expect(bouton("Voir l'aperçu")).toBeNull();
    expect(bouton("Envoyer")).toBeNull();
  });
});
