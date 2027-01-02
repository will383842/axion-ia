// @vitest-environment jsdom
// Le seul accord pour publier plusieurs challenges : contrôles en haut, annonce cochée par défaut, nombre
// à taper. Titres, dates et nombres inventés.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/features/apporteurs-reseau/actions-calendrier-console", () => ({
  publierPlusieursAction: vi.fn(),
}));

import { RelectureDuLot, type LigneDuLot } from "../RelectureDuLot";
import type { ControleDuLot } from "@/features/apporteurs-reseau/actions-calendrier-console";

let racine: Root;
let boite: HTMLElement;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  boite = document.body.appendChild(document.createElement("div"));
  racine = createRoot(boite);
});
afterEach(async () => {
  await act(async () => racine.unmount());
  boite.remove();
  vi.unstubAllGlobals();
});

const controles = (o: Partial<Record<ControleDuLot["cle"], ControleDuLot["etat"]>> = {}) =>
  (["colonne", "reference", "page", "annonce", "recouvrement"] as const).map((cle) => ({
    cle,
    libelle: `contrôle ${cle}`,
    etat: o[cle] ?? ("oui" as const),
  }));
const ligne = (o: Partial<LigneDuLot> = {}): LigneDuLot => ({
  id: "a",
  version: "v1",
  titre: "Essai A",
  fiche: <p>fiche A</p>,
  annoncable: true,
  jourAnnonce: "2031-05-20",
  destinataires: 3,
  dejaCommence: false,
  cartes: false,
  ...o,
});
const afficher = (p: Partial<Parameters<typeof RelectureDuLot>[0]> = {}) =>
  act(async () =>
    racine.render(
      <RelectureDuLot
        controles={controles()}
        lignes={[ligne()]}
        manquants={0}
        annonceDisponible
        {...p}
      />,
    ),
  );
const champ = (nom: string) => boite.querySelector<HTMLInputElement>(`input[name="${nom}"]`);
const bouton = () => boite.querySelector<HTMLButtonElement>('button[type="submit"]')!;
const taper = (valeur: string) =>
  act(async () => {
    const i = champ("nombre")!;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(i, valeur);
    i.dispatchEvent(new Event("input", { bubbles: true }));
  });
const clic = (e: HTMLElement) => act(async () => e.click());

describe("relecture avant le seul accord", () => {
  it("annonce cochée par défaut ; l'accord s'ouvre au bon nombre seulement", async () => {
    await afficher();
    expect(champ("annoncer")!.checked).toBe(true);
    expect(champ("id")!.value).toBe("a");
    expect(champ("version-a")!.value).toBe("v1");
    expect(boite.textContent).toContain("20/05/2031");
    expect(boite.textContent).toContain("3 destinataires estimés aujourd’hui");
    expect(bouton().disabled).toBe(true);
    await taper("2");
    expect(bouton().disabled).toBe(true);
    await taper("1");
    expect(bouton().disabled).toBe(false);
  });

  it.each(["non", "inconnu"] as const)("un contrôle à « %s » : accord fermé", async (etat) => {
    for (const cle of ["colonne", "reference", "page", "recouvrement"] as const) {
      await afficher({ controles: controles({ [cle]: etat }) });
      await taper("1");
      expect(bouton().disabled).toBe(true);
      expect(boite.textContent).toContain(`contrôle ${cle} : ${etat}`);
    }
  });

  it("règle propre à chacun : montrée avant l'accord ; refus tant que l'annonce est cochée", async () => {
    await afficher({
      controles: controles({ annonce: "non" }),
      lignes: [ligne({ annoncable: false, destinataires: null })],
    });
    await taper("1");
    expect(boite.textContent).toContain("Ne s’annonce pas");
    expect(bouton().disabled).toBe(true);
    await clic(champ("annoncer")!);
    expect(bouton().disabled).toBe(false);
    expect(boite.textContent).toContain("contrôle annonce : oui");
  });

  it("annonces éteintes : pas de case, et l'écran le dit", async () => {
    await afficher({ annonceDisponible: false });
    expect(champ("annoncer")).toBeNull();
    expect(boite.textContent).toContain("Aucun e-mail d’annonce ne partira");
  });

  it("lecture seule : tout se relit, rien ne se publie", async () => {
    await afficher({ lectureSeule: true });
    expect(boite.textContent).toContain("fiche A");
    expect(boite.textContent).toContain("réservé au super administrateur");
    expect(champ("nombre")).toBeNull();
    expect(champ("annoncer")).toBeNull();
    expect(boite.querySelector("button")).toBeNull();
  });

  it("brouillon disparu : accord fermé, « Relisez : un challenge a changé. »", async () => {
    await afficher({ manquants: 1 });
    await taper("1");
    expect(bouton().disabled).toBe(true);
    expect(boite.textContent).toContain("Relisez : un challenge a changé.");
  });

  it("déjà commencé ou cartes d'affiche : les cases de la publication seule", async () => {
    await afficher({ lignes: [ligne({ dejaCommence: true, cartes: true })] });
    expect(champ("dejaCommence")!.required).toBe(true);
    expect(champ("affiche")!.required).toBe(true);
  });
});
