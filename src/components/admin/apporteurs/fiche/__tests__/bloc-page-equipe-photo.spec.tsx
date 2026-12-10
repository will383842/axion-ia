import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const retirer = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/server/actions/equipe/apporteur-fiche-equipe", () => ({
  retirerPhotoApporteurAction: retirer,
  relierFicheEquipeAction: vi.fn(),
}));
vi.mock("@/server/actions/equipe/page-equipe-invitation", () => ({
  inviterACreerSaPageAction: vi.fn(),
  demanderNouvelAccordAction: vi.fn(),
}));

import { BlocPageEquipe } from "../BlocPageEquipe";
import type { PageEquipeDeLApporteur } from "@/features/apporteurs-reseau/page-equipe-console";

afterEach(cleanup);

const page = (o: Partial<PageEquipeDeLApporteur> = {}): PageEquipeDeLApporteur => ({
  etat: "en_relecture",
  membreId: "m1",
  slug: "awa",
  photo: "a_valider",
  photoAffichee: true,
  motifPhoto: null,
  accordLe: null,
  accordVersion: null,
  retireLe: null,
  retirePar: null,
  ...o,
});
const rendre = (p: PageEquipeDeLApporteur, peutPhoto = true) =>
  render(
    <BlocPageEquipe
      page={p}
      base="/fr/x"
      peutOuvrir
      peutPhoto={peutPhoto}
      apporteurId="a1"
      candidats={[]}
    />,
  );

describe("photo de la page équipe sur la fiche", () => {
  it("affiche la photo par la route admin, avec l'étiquette « À valider »", () => {
    rendre(page());
    expect(screen.getByRole("img").getAttribute("src")).toBe("/api/admin/equipe/photo/m1");
    expect(screen.getByText("À valider", { selector: "[data-etiquette-photo]" })).toBeTruthy();
  });
  it.each([
    ["validee", "Validée"],
    ["a_refaire", "Refusée"],
  ] as const)("étiquette %s → %s", (photo, texte) => {
    rendre(page({ photo }));
    expect(screen.getByText(texte, { selector: "[data-etiquette-photo]" })).toBeTruthy();
  });
  it("si l'image ne charge pas : message de repli, plus d'image", () => {
    rendre(page());
    fireEvent.error(screen.getByRole("img"));
    expect(screen.queryByRole("img")).toBeNull();
    expect(screen.getByText(/photo n'a pas pu être chargée/i)).toBeTruthy();
  });
  it("sans droit : aucune image ni bouton", () => {
    rendre(page(), false);
    expect(screen.queryByRole("img")).toBeNull();
    expect(screen.queryByRole("button", { name: /Retirer cette photo/ })).toBeNull();
  });
  it("sans photo affichée : ni image ni bouton", () => {
    rendre(page({ photo: "aucune", photoAffichee: false }));
    expect(screen.queryByRole("img")).toBeNull();
    expect(screen.queryByRole("button", { name: /Retirer cette photo/ })).toBeNull();
  });
  it("« Retirer cette photo » demande confirmation ET un motif, puis appelle l'action du circuit", async () => {
    retirer.mockResolvedValue({ ok: true });
    rendre(page());
    fireEvent.click(screen.getByRole("button", { name: "Retirer cette photo" }));
    expect(retirer).not.toHaveBeenCalled();
    expect(screen.getByText(/photo précédente est remise/i)).toBeTruthy();
    const oui = screen.getByRole("button", { name: "Oui, retirer cette photo" });
    expect((oui as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "contenu_inapproprie" } });
    fireEvent.click(oui);
    expect(retirer).toHaveBeenCalledWith({ apporteurId: "a1", motif: "contenu_inapproprie" });
  });
});

describe("relier une fiche équipe", () => {
  it("sans page : propose les fiches non reliées", () => {
    render(
      <BlocPageEquipe
        page={page({ etat: "aucune", membreId: null, photo: "aucune", photoAffichee: false })}
        base="/fr/x"
        peutOuvrir
        peutPhoto
        apporteurId="a1"
        candidats={[{ id: "m2", prenom: "Awa", slug: "awa", statut: "brouillon" }]}
      />,
    );
    expect(screen.getByRole("button", { name: "Relier cette fiche" })).toBeTruthy();
  });
  it("sans droit administrateur : rien", () => {
    render(
      <BlocPageEquipe
        page={page({ etat: "aucune", membreId: null, photo: "aucune", photoAffichee: false })}
        base="/fr/x"
        peutOuvrir={false}
        peutPhoto
        apporteurId="a1"
        candidats={[{ id: "m2", prenom: "Awa", slug: "awa", statut: "brouillon" }]}
      />,
    );
    expect(screen.queryByRole("button", { name: "Relier cette fiche" })).toBeNull();
  });
});
