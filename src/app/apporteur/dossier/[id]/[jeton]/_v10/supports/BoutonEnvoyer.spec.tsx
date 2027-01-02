// Le bouton « Envoyer » côté navigateur : préparation du fichier, partage du téléphone, repli, échecs. Les
// données sont fictives ; le partage réel se vérifie à la main sur un iPhone et un Android.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TEXTES_SUPPORTS } from "../textes-v10/supports";
import { BoutonEnvoyer } from "./BoutonEnvoyer";

const T = TEXTES_SUPPORTS.envoyer;
const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const JETON = "jeton-secret-fictif";
const PDF = `/apporteur/dossier/${ID}/${JETON}/supports/flyer/formations/pdf`;
const NOM = "formations-en-entreprise-axion-ia-com.pdf";

const partage = vi.fn<(d: ShareData) => Promise<void>>();
const peutPartager = vi.fn<(d: ShareData) => boolean>();
const copie = vi.fn<(t: string) => Promise<void>>();
const appel = vi.fn<typeof fetch>();

const reponsePdf = (octets = 1000, type = "application/pdf", status = 200) =>
  ({
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers({ "content-type": type }),
    blob: async () => new Blob([new Uint8Array(octets)], { type }),
  }) as unknown as Response;

function poser(nom: "share" | "canShare" | "clipboard", valeur: unknown) {
  Object.defineProperty(navigator, nom, { configurable: true, value: valeur });
}

beforeEach(() => {
  vi.clearAllMocks();
  partage.mockResolvedValue();
  peutPartager.mockReturnValue(true);
  copie.mockResolvedValue();
  appel.mockResolvedValue(reponsePdf());
  vi.stubGlobal("fetch", appel);
  poser("share", partage);
  poser("canShare", peutPartager);
  poser("clipboard", { writeText: copie });
  URL.createObjectURL = vi.fn(() => "blob:fichier");
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const element = () => (
  <BoutonEnvoyer
    pdf={PDF}
    nomFichier={NOM}
    textes={T}
    icone={null}
    classePlein="plein"
    classeContour="contour"
  />
);
const montrer = async () => {
  const r = render(element());
  await act(async () => {});
  return r;
};
const bouton = (nom: string) => screen.getByRole<HTMLButtonElement>("button", { name: nom });
const toucher = async (nom: string) => {
  await act(async () => {
    fireEvent.click(bouton(nom));
  });
};
const pleins = (racine: HTMLElement) => racine.querySelectorAll(".plein");

describe("avant que le fichier soit prêt", () => {
  it("9 Mo sur réseau lent : « Préparation… » inactif, puis « Envoyer » actif", async () => {
    let livrer!: (r: Response) => void;
    appel.mockReturnValue(new Promise((ok) => (livrer = ok)));
    await montrer();
    expect(bouton(T.preparation).disabled).toBe(true);
    await toucher(T.preparation);
    expect(partage).not.toHaveBeenCalled();
    await act(async () => livrer(reponsePdf(9 * 1024 * 1024)));
    expect(bouton(T.bouton).disabled).toBe(false);
    await toucher(T.bouton);
    expect(partage.mock.calls[0]![0].files![0]!.size).toBe(9 * 1024 * 1024);
  });

  it("le PDF est demandé dès l'ouverture, une seule fois", async () => {
    await montrer();
    await toucher(T.bouton);
    await toucher(T.bouton);
    expect(appel).toHaveBeenCalledTimes(1);
    expect(appel.mock.calls[0]![0]).toBe(PDF);
  });

  it("le rendu du serveur est inactif", () => {
    const h = renderToStaticMarkup(element());
    expect(h).toMatch(/<button[^>]*disabled=""[^>]*>Préparation…<\/button>/);
    expect(appel).not.toHaveBeenCalled();
  });
});

describe("le partage", () => {
  it("le fichier et le message, rien d'autre : ni chemin de l'espace, ni identifiant, ni jeton", async () => {
    await montrer();
    await toucher(T.bouton);
    const donnees = partage.mock.calls[0]![0];
    expect(Object.keys(donnees).sort()).toEqual(["files", "text"]);
    const [fichier] = donnees.files!;
    expect(fichier!.name).toBe(NOM);
    expect(fichier!.type).toBe("application/pdf");
    expect(donnees.text).toBe(T.message);
    const tout = `${donnees.text} ${fichier!.name}`;
    for (const interdit of [ID, JETON, "/apporteur", "dossier", "http", "/supports"])
      expect(tout).not.toContain(interdit);
  });

  it("le message se modifie avant l'envoi", async () => {
    await montrer();
    fireEvent.change(screen.getByLabelText(T.libelle), { target: { value: "Bonjour Camille." } });
    await toucher(T.bouton);
    expect(partage.mock.calls[0]![0].text).toBe("Bonjour Camille.");
  });

  it("partage annulé : rien, aucune erreur", async () => {
    partage.mockRejectedValue(new DOMException("annulé", "AbortError"));
    const { container } = await montrer();
    const avant = container.innerHTML;
    await toucher(T.bouton);
    expect(container.innerHTML).toBe(avant);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("partage refusé par le navigateur : les deux boutons de repli", async () => {
    partage.mockRejectedValue(new DOMException("refusé", "NotAllowedError"));
    await montrer();
    await toucher(T.bouton);
    expect(screen.getByRole("link", { name: T.telecharger })).toBeTruthy();
    expect(bouton(T.copier)).toBeTruthy();
  });

  it("un seul bouton plein, et la consigne dessous", async () => {
    const { container } = await montrer();
    expect(pleins(container)).toHaveLength(1);
    const t = container.textContent!;
    expect(t.indexOf(T.consigne)).toBeGreaterThan(t.indexOf(T.bouton));
  });
});

describe("navigateur sans partage de fichier", () => {
  it.each([
    ["sans share", () => poser("share", undefined)],
    ["sans canShare", () => poser("canShare", undefined)],
    ["fichiers refusés", () => peutPartager.mockReturnValue(false)],
  ])("%s : « Télécharger » et « Copier le message »", async (_, couper) => {
    couper();
    const { container } = await montrer();
    expect(screen.queryByRole("button", { name: T.bouton })).toBeNull();
    const lien = screen.getByRole<HTMLAnchorElement>("link", { name: T.telecharger });
    expect(lien.getAttribute("href")).toBe("blob:fichier");
    expect(lien.getAttribute("download")).toBe(NOM);
    expect(pleins(container)).toHaveLength(1);
    await toucher(T.copier);
    expect(copie).toHaveBeenCalledWith(T.message);
    expect(screen.getByRole("status").textContent).toBe(T.copie);
    expect(container.textContent).toContain(T.consigne);
  });

  it("copie refusée : le message est sélectionné pour être copié à la main", async () => {
    poser("share", undefined);
    copie.mockRejectedValue(new Error("refus"));
    await montrer();
    await toucher(T.copier);
    const zone = screen.getByLabelText<HTMLTextAreaElement>(T.libelle);
    expect(zone.selectionEnd).toBe(T.message.length);
    expect(screen.getByRole("status").textContent).toBe(T.copieRefusee);
  });
});

describe("le fichier en échec", () => {
  it.each([
    ["404", () => appel.mockResolvedValue(reponsePdf(10, "text/plain", 404))],
    ["429", () => appel.mockResolvedValue(reponsePdf(10, "text/plain", 429))],
    ["pas un PDF", () => appel.mockResolvedValue(reponsePdf(10, "text/html"))],
    ["coupure", () => appel.mockRejectedValue(new TypeError("réseau"))],
  ])("%s : le message d'échec, le bouton actif relance le chargement", async (_, casser) => {
    casser();
    await montrer();
    expect(screen.getByRole("alert").textContent).toBe(T.echec);
    expect(bouton(T.bouton).disabled).toBe(false);
    let livrer!: (r: Response) => void;
    appel.mockReturnValue(new Promise((ok) => (livrer = ok)));
    await toucher(T.bouton);
    // Nouvel essai en cours : ni ancien message, ni partage, ni second appel possible.
    expect(screen.queryByRole("alert")).toBeNull();
    expect(bouton(T.preparation).disabled).toBe(true);
    expect(appel).toHaveBeenCalledTimes(2);
    expect(partage).not.toHaveBeenCalled();
    await act(async () => livrer(reponsePdf()));
    await toucher(T.bouton);
    expect(partage).toHaveBeenCalledTimes(1);
  });

  it("un second échec redit le message et laisse réessayer", async () => {
    appel.mockRejectedValue(new TypeError("réseau"));
    await montrer();
    await toucher(T.bouton);
    expect(screen.getByRole("alert").textContent).toBe(T.echec);
    expect(bouton(T.bouton).disabled).toBe(false);
    expect(appel).toHaveBeenCalledTimes(2);
  });
});

describe("les mots", () => {
  it("le message : court, une question, sans prix ni promesse, « Axion-IA.com » en entier", () => {
    expect(T.message.length).toBeLessThanOrEqual(160);
    expect(T.message.match(/\?/g)).toHaveLength(1);
    expect(T.message).toContain("Axion-IA.com");
    expect(T.message).not.toMatch(/€|euro|prix|tarif|gratuit|gain|économi|garanti|!|https?:|\d/i);
  });

  it("les phrases demandées, mot pour mot", () => {
    expect(T.echec).toBe("Le fichier n'est pas prêt. Réessayez.");
    expect(T.consigne).toBe("À une personne à la fois, quand elle est d'accord.");
    expect(T.telecharger).toBe("Télécharger");
    expect(T.copier).toBe("Copier le message");
    expect(T.preparation).toBe("Préparation…");
  });
});

describe("« 1. Téléchargez. 2. Joignez-le à votre e-mail. » (lot C, I11)", () => {
  const ETAPES = "1. Téléchargez. 2. Joignez-le à votre e-mail.";

  it("sans partage de fichier : les deux étapes", async () => {
    poser("share", undefined);
    render(element());
    await act(async () => {});
    expect(screen.queryByText(ETAPES)).not.toBeNull();
  });

  it("avec partage, même refusé au toucher : jamais", async () => {
    partage.mockRejectedValue(Object.assign(new Error("refus"), { name: "NotAllowedError" }));
    render(element());
    await act(async () => {});
    expect(screen.queryByText(ETAPES)).toBeNull();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: T.bouton }));
    });
    expect(screen.queryByText(T.telecharger)).not.toBeNull();
    expect(screen.queryByText(ETAPES)).toBeNull();
  });
});
