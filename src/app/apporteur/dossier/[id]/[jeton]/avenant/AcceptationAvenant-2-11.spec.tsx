// Avenant n° 2 : quatre cases (`CASES_AVENANT_2_11`), trois obligatoires ; la quatrième (page et photo) est
// FACULTATIVE, jamais cochée d'avance, et « Accepter » s'active sans elle. Le libellé exact de chaque case est
// affiché ; le résultat se voit après le clic ; un double clic n'envoie qu'une fois. Sans `cases` : l'écran d'avant.
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { act } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  accepter: vi.fn(),
  decliner: vi.fn(),
  refresh: vi.fn(),
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: h.refresh }) }));
vi.mock("./actions", () => ({
  accepterAvenantAction: (...a: unknown[]) => h.accepter(...a),
  declinerAvenantAction: (...a: unknown[]) => h.decliner(...a),
}));

import { CASES_AVENANT_2_11 } from "@/features/apporteurs-reseau/avenant/texte-avenant-2-11";
import { AcceptationAvenant } from "./AcceptationAvenant";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const rendre = () =>
  render(
    <AcceptationAvenant
      id="ID"
      jeton="J"
      empreinteLue="SHA"
      version="2.11"
      cases={CASES_AVENANT_2_11}
    />,
  );

describe("AcceptationAvenant, avenant n° 2", () => {
  it("quatre cases, libellés exacts, aucune cochée d'avance, la quatrième dite facultative", () => {
    rendre();
    const cases = screen.getAllByRole("checkbox");
    expect(cases).toHaveLength(4);
    for (const c of cases) expect(c).not.toBeChecked();
    for (const c of CASES_AVENANT_2_11) expect(screen.getByText(c.libelle)).toBeTruthy();
    expect(screen.getAllByText("Facultatif")).toHaveLength(1);
    expect(screen.getByRole("group")).toHaveAccessibleName(/La quatrième est facultative/);
  });

  it("« Accepter » désactivé tant qu'une obligatoire manque ; actif sans la quatrième", () => {
    rendre();
    const bouton = screen.getByRole("button", { name: "Accepter" });
    const cases = screen.getAllByRole("checkbox");
    fireEvent.click(cases[0] as HTMLElement);
    fireEvent.click(cases[1] as HTMLElement);
    fireEvent.click(cases[3] as HTMLElement);
    expect(bouton).toBeDisabled();
    expect(screen.getByText("Cochez les trois cases obligatoires avant d'accepter.")).toBeTruthy();
    fireEvent.click(cases[3] as HTMLElement);
    fireEvent.click(cases[2] as HTMLElement);
    expect(bouton).toBeEnabled();
  });

  it("acceptation sans la quatrième : seules les cases cochées partent, le résultat s'affiche", async () => {
    h.accepter.mockResolvedValue({ ok: true });
    rendre();
    const cases = screen.getAllByRole("checkbox");
    for (const i of [0, 1, 2]) fireEvent.click(cases[i] as HTMLElement);
    const bouton = screen.getByRole("button", { name: "Accepter" });
    fireEvent.click(bouton);
    fireEvent.click(bouton);
    await waitFor(() => expect(screen.getByText("Votre acceptation est bien reçue")).toBeTruthy());
    expect(h.accepter).toHaveBeenCalledTimes(1);
    const fd = h.accepter.mock.calls[0]?.[0] as FormData;
    expect(fd.getAll("cases")).toEqual(["resume_lu", "avenant_accepte", "article_14_accepte"]);
    expect(screen.getByText(/La version 2\.11 s.appliquera/)).toBeTruthy();
  });

  it("refuser reste possible sans aucune case", async () => {
    h.decliner.mockResolvedValue({ ok: true });
    rendre();
    fireEvent.click(screen.getByRole("button", { name: "Je préfère garder ma version actuelle" }));
    fireEvent.click(screen.getByRole("button", { name: "Oui, je refuse" }));
    await waitFor(() =>
      expect(screen.getByText("Vous gardez votre version actuelle")).toBeTruthy(),
    );
    expect(h.decliner).toHaveBeenCalledTimes(1);
  });

  it("sans `cases` (avenant n° 1) : deux cases, texte d'avant", () => {
    render(<AcceptationAvenant id="ID" jeton="J" empreinteLue="SHA" version="2.8" />);
    expect(screen.getAllByRole("checkbox")).toHaveLength(2);
    expect(
      screen.getByText("Les deux cases doivent être cochées pour accepter la mise à jour."),
    ).toBeTruthy();
    expect(screen.queryByText("Facultatif")).toBeNull();
    expect(screen.queryByRole("group")).toBeNull();
  });
});

describe("AcceptationAvenant, avenant n° 2 : cases cochées avant l'hydratation", () => {
  const element = (
    <AcceptationAvenant
      id="ID"
      jeton="J"
      empreinteLue="SHA"
      version="2.11"
      cases={CASES_AVENANT_2_11}
    />
  );

  it("les cases cochées dans la page du serveur, avant que React ne reprenne la main, sont conservées", async () => {
    const conteneur = document.createElement("div");
    document.body.appendChild(conteneur);
    conteneur.innerHTML = renderToString(element);
    const boites = Array.from(conteneur.querySelectorAll<HTMLInputElement>("input[type=checkbox]"));
    expect(boites).toHaveLength(4);
    // La personne coche les trois obligatoires pendant que le script charge.
    for (const b of boites.slice(0, 3)) b.checked = true;
    let racine: ReturnType<typeof hydrateRoot> | undefined;
    await act(async () => {
      racine = hydrateRoot(conteneur, element);
    });
    const apres = Array.from(conteneur.querySelectorAll<HTMLInputElement>("input[type=checkbox]"));
    expect(apres.map((b) => b.checked)).toEqual([true, true, true, false]);
    expect(screen.getByRole("button", { name: "Accepter" })).toBeEnabled();
    act(() => racine?.unmount());
    conteneur.remove();
  });

  it("rien de coché avant l'hydratation : rien n'est coché après", async () => {
    const conteneur = document.createElement("div");
    document.body.appendChild(conteneur);
    conteneur.innerHTML = renderToString(element);
    await act(async () => {
      hydrateRoot(conteneur, element);
    });
    for (const b of conteneur.querySelectorAll<HTMLInputElement>("input[type=checkbox]"))
      expect(b.checked).toBe(false);
    conteneur.remove();
  });
});
