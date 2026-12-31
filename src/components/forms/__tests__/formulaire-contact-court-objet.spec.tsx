// @vitest-environment jsdom
// Formulaire court de /contact : choix facultatif « Votre demande concerne… » et lien profond `?type=`.
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const { envoyer } = vi.hoisted(() => ({ envoyer: vi.fn() }));
vi.mock("@/features/unified-contact/actions", () => ({ submitUnifiedContactAction: envoyer }));
vi.mock("@/components/forms/TurnstileWidget", () => ({
  useTurnstileToken: () => ({ token: null, widget: null, reset: vi.fn() }),
}));
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children?: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));

import { FormulaireContactCourt } from "../FormulaireContactCourt";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  window.history.replaceState(null, "", "/");
});

const element = (id: string) => document.getElementById(id) as HTMLElement;
const champ = (id: string, valeur: string) =>
  fireEvent.change(element(id), { target: { value: valeur } });
const menu = () => element("f-objet") as HTMLSelectElement;
const libelleChoisi = () => menu().selectedOptions[0]?.textContent;

function ouvrir(recherche = "") {
  window.history.replaceState(null, "", `/fr/contact${recherche}`);
  render(<FormulaireContactCourt />);
}

function choisir(libelle: string) {
  const option = [...menu().options].find((o) => o.textContent === libelle);
  if (!option) throw new Error(`choix absent : ${libelle}`);
  champ("f-objet", option.value);
}

async function envoi() {
  envoyer.mockResolvedValue({ ok: true, submissionId: "abc" });
  champ("f-nom", "Camille Dupont");
  champ("f-mail", "camille@example.org");
  champ("f-msg", "Bonjour, nous voudrions comprendre comment l'IA peut aider.");
  fireEvent.submit(document.querySelector("form") as HTMLFormElement);
  await waitFor(() => expect(envoyer).toHaveBeenCalledTimes(1));
  const fd = envoyer.mock.calls[0]?.[1] as FormData;
  return { type: fd.get("type"), subType: fd.get("subType"), objet: fd.get("objet") };
}

describe("menu « Votre demande concerne… »", () => {
  it("est relié à son libellé, placé avant le message, facultatif et vide au départ", () => {
    ouvrir();
    expect(document.querySelector('label[for="f-objet"]')?.textContent).toContain(
      "Votre demande concerne…",
    );
    expect(
      menu().compareDocumentPosition(element("f-msg")) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(menu().required).toBe(false);
    expect(menu().value).toBe("");
    expect([...menu().options].slice(1).map((o) => o.textContent)).toEqual([
      "Un projet pour mon organisation",
      "La presse",
      "Un emploi ou une mission",
      "Un partenariat",
      "Autre chose",
    ]);
  });

  it("sans choix : ni type, ni sous-type, ni champ de menu envoyés", async () => {
    ouvrir();
    expect(await envoi()).toEqual({ type: null, subType: null, objet: null });
  });

  it.each([
    ["Un projet pour mon organisation", "autre", "client"],
    ["La presse", "presse", null],
    ["Un emploi ou une mission", "recrutement", null],
    ["Un partenariat", "partenariat", null],
    ["Autre chose", "autre", null],
  ])("« %s » => type %s, sous-type %s", async (libelle, type, subType) => {
    ouvrir();
    choisir(libelle);
    expect(await envoi()).toEqual({ type, subType, objet: null });
  });
});

describe("lien profond ?type= : valeur de départ du menu", () => {
  it.each([
    ["presse", "La presse"],
    ["recrutement", "Un emploi ou une mission"],
    ["partenariat", "Un partenariat"],
    ["autre", "Autre chose"],
  ])("?type=%s présélectionne « %s »", async (type, libelle) => {
    ouvrir(`?type=${type}`);
    expect(libelleChoisi()).toBe(libelle);
    expect(await envoi()).toMatchObject({ type, subType: null });
  });

  it("?type=formation (hors menu) : menu vide, valeurs conservées si rien n'est touché", async () => {
    ouvrir("?type=formation&subType=bureautique");
    expect(menu().value).toBe("");
    expect(await envoi()).toMatchObject({ type: "formation", subType: "bureautique" });
  });

  it("présélection non touchée : le sous-type de l'adresse est gardé", async () => {
    ouvrir("?type=presse&subType=dossier");
    expect(await envoi()).toMatchObject({ type: "presse", subType: "dossier" });
  });

  it("un choix manuel l'emporte sur ?type= et ?subType=", async () => {
    ouvrir("?type=implementation&subType=chatbot");
    choisir("La presse");
    expect(await envoi()).toMatchObject({ type: "presse", subType: null });
  });

  it("choisir « Un projet » après ?type=presse envoie autre + client", async () => {
    ouvrir("?type=presse");
    choisir("Un projet pour mon organisation");
    expect(await envoi()).toMatchObject({ type: "autre", subType: "client" });
  });
});

describe("adresse précise, option vide et erreur de validation", () => {
  const PROJET = "Un projet pour mon organisation";

  it.each(["journee_ia", "audit", "implementation", "formation", "un_a_un", "devis"])(
    "?type=%s + « Un projet » : type et sous-type conservés",
    async (type) => {
      ouvrir(`?type=${type}&subType=chatbot`);
      choisir(PROJET);
      expect(await envoi()).toMatchObject({ type, subType: "chatbot" });
    },
  );

  it("type d'adresse inconnu avec sous-type + « Un projet » : autre, sous-type gardé", async () => {
    ouvrir("?type=sites-web&subType=x");
    choisir(PROJET);
    expect(await envoi()).toMatchObject({ type: "autre", subType: "x" });
  });

  it("?type=presse puis retour à l'option vide : ni presse ni sous-type envoyés", async () => {
    ouvrir("?type=presse&subType=dossier");
    choisir("Choisissez si vous le souhaitez");
    expect(await envoi()).toEqual({ type: null, subType: null, objet: null });
  });

  it("?type=valeur-inconnue sans choix : envoi comme sans paramètre", async () => {
    ouvrir("?type=valeur-inconnue");
    expect(menu().value).toBe("");
    expect(await envoi()).toEqual({ type: null, subType: null, objet: null });
  });

  it("le choix est conservé après une erreur de validation", async () => {
    ouvrir("?type=presse");
    choisir("Un partenariat");
    fireEvent.submit(document.querySelector("form") as HTMLFormElement);
    await waitFor(() => expect(element("errsum").textContent).toContain("à corriger"));
    expect(envoyer).not.toHaveBeenCalled();
    expect(libelleChoisi()).toBe("Un partenariat");
    expect(await envoi()).toMatchObject({ type: "partenariat", subType: null });
  });
});
