// Le formulaire d'acceptation de l'avenant : les 2 cases de l'article 7 sont obligatoires
// pour « J'accepte » ; « garder ma version » reste possible sans case ; chaque bouton appelle
// la bonne action et rafraîchit la page.
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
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

import { AcceptationAvenant } from "./AcceptationAvenant";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("AcceptationAvenant", () => {
  it("« Accepter » reste désactivé tant que les deux cases ne sont pas cochées", () => {
    render(<AcceptationAvenant id="ID" jeton="J" empreinteLue="SHA" version="2.8" />);
    expect(screen.getByRole("button", { name: "Accepter" })).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Je préfère garder ma version actuelle" }),
    ).toBeEnabled();
    expect(screen.getAllByRole("checkbox")).toHaveLength(2);
  });

  it("les deux cases cochées activent « Accepter » et l'action est appelée", async () => {
    h.accepter.mockResolvedValue({ ok: true });
    render(<AcceptationAvenant id="ID" jeton="J" empreinteLue="SHA" version="2.8" />);
    for (const c of screen.getAllByRole("checkbox")) fireEvent.click(c);
    const bouton = screen.getByRole("button", { name: "Accepter" });
    expect(bouton).toBeEnabled();
    fireEvent.click(bouton);
    await screen.findByText("Votre acceptation est bien reçue");
    expect(h.accepter).toHaveBeenCalledTimes(1);
    expect(h.refresh).toHaveBeenCalled();
  });

  it.each([
    ["avenant n° 4 : l'empreinte de la fiche montrée part avec la réponse", "FICHE"],
    ["autres avenants : aucune fiche dans la réponse", undefined],
  ])("%s", async (_nom, ficheLue) => {
    h.accepter.mockResolvedValue({ ok: true });
    render(
      <AcceptationAvenant
        id="ID"
        jeton="J"
        empreinteLue="SHA"
        version="2.13"
        {...(ficheLue ? { ficheLue } : {})}
      />,
    );
    for (const c of screen.getAllByRole("checkbox")) fireEvent.click(c);
    fireEvent.click(screen.getByRole("button", { name: "Accepter" }));
    await screen.findByText("Votre acceptation est bien reçue");
    expect((h.accepter.mock.calls[0]![0] as FormData).get("ficheLue")).toBe(ficheLue ?? null);
  });

  it("après acceptation, l'écran ne dit jamais « enregistrée »", async () => {
    h.accepter.mockResolvedValue({ ok: true });
    render(<AcceptationAvenant id="ID" jeton="J" empreinteLue="SHA" version="2.8" />);
    for (const c of screen.getAllByRole("checkbox")) fireEvent.click(c);
    fireEvent.click(screen.getByRole("button", { name: "Accepter" }));
    await screen.findByText("Votre acceptation est bien reçue");
    // La date d'effet n'est pas acquise : l'enregistrement est postérieur.
    expect(screen.queryByText(/acceptation est enregistrée/i)).not.toBeInTheDocument();
  });

  it("« garder ma version » demande une confirmation avant l'envoi", async () => {
    h.decliner.mockResolvedValue({ ok: true });
    render(<AcceptationAvenant id="ID" jeton="J" empreinteLue="SHA" version="2.8" />);
    fireEvent.click(screen.getByRole("button", { name: "Je préfère garder ma version actuelle" }));
    // Premier clic : rien n'est envoyé, la confirmation est demandée.
    expect(h.decliner).not.toHaveBeenCalled();
    await screen.findByText(/Confirmez-vous votre refus/);
    fireEvent.click(screen.getByRole("button", { name: "Oui, je refuse" }));
    await screen.findByText("Vous gardez votre version actuelle");
    // Article 8.4 : le refus n'est pas définitif, l'écran le dit.
    expect(screen.getByText(/nous vous proposerons à nouveau la mise à jour/)).toBeInTheDocument();
    expect(h.decliner).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["2.8", /cela n'a aucune conséquence pour vous/, /challenges publiés après votre refus/],
    ["2.13", /challenges publiés après votre refus/, /aucune conséquence/],
  ])("refus de la %s : la phrase dit ce que dit l'avenant", async (version, dit, taire) => {
    h.decliner.mockResolvedValue({ ok: true });
    render(<AcceptationAvenant id="ID" jeton="J" empreinteLue="SHA" version={version} />);
    fireEvent.click(screen.getByRole("button", { name: "Je préfère garder ma version actuelle" }));
    const oui = await screen.findByRole("button", { name: "Oui, je refuse" });
    expect(screen.queryByText(/ne s'appliqueront pas à vous/) !== null).toBe(version === "2.13");
    fireEvent.click(oui);
    await screen.findByText(/C'est noté/);
    expect(screen.getByText(dit)).toBeInTheDocument();
    expect(screen.queryByText(taire)).toBeNull();
  });

  it("« Annuler » referme la confirmation sans rien envoyer", () => {
    render(<AcceptationAvenant id="ID" jeton="J" empreinteLue="SHA" version="2.8" />);
    fireEvent.click(screen.getByRole("button", { name: "Je préfère garder ma version actuelle" }));
    fireEvent.click(screen.getByRole("button", { name: "Annuler" }));
    expect(
      screen.getByRole("button", { name: "Je préfère garder ma version actuelle" }),
    ).toBeEnabled();
    expect(h.decliner).not.toHaveBeenCalled();
  });

  it("IMP-34 : barre collante « Accepter » / « Plus tard » ; « Plus tard » ne décide rien", () => {
    const { container } = render(
      <AcceptationAvenant id="ID" jeton="J" empreinteLue="SHA" version="2.11" />,
    );
    const barre = container.querySelector("[data-barre-avenant]")!;
    expect(barre.className).toContain("fixed");
    const plus = screen.getByRole("link", { name: "Plus tard" });
    expect(plus.getAttribute("href")).toBe("/apporteur/dossier/ID/J");
    expect(barre.contains(plus)).toBe(true);
  });
});
