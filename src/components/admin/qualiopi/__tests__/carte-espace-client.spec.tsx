/** La carte « Espace client » : ce qu'elle dit, et les deux temps avant l'ouverture. */
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/actions/qualiopi/interrupteur-espace-client", () => ({}));

import { CarteEspaceClient } from "../CarteEspaceClient";
import { InterrupteurQualiopiSelecteur } from "../InterrupteurQualiopiSelecteur";

afterEach(cleanup);

const liste = () => screen.getByRole<HTMLSelectElement>("combobox");
const appliquer = () => userEvent.click(screen.getByRole("button", { name: "Appliquer" }));

function carte(etat: Parameters<typeof CarteEspaceClient>[0]["etat"], desactive = false) {
  const action = vi.fn(async (e: { etat: string }) => ({
    ok: true as const,
    etat: e.etat as "ouvert",
    message: "Enregistré.",
  }));
  const vue = render(<CarteEspaceClient etat={etat} action={action} desactive={desactive} />);
  return { action, texte: vue.container.textContent ?? "" };
}

describe("ce que dit la carte", () => {
  it("les trois états, en mots simples", () => {
    const { texte } = carte("eteint");
    expect(texte).toContain("Éteint : personne n'entre.");
    expect(texte).toContain("seulement les fiches de test internes");
    expect(texte).toContain("les personnes invitées depuis la fiche d'un client peuvent entrer");
    expect(texte).toContain("Ouvrir n'invite personne tout seul.");
    // Ce qu'il faut avoir vérifié avant d'ouvrir (ADR 0086), et ce qu'« Éteint » ne fait pas.
    for (const condition of [
      "relus et corrigés (relecture faite par des agents IA)",
      "stagiaires concernés sont informés",
      "stockage privé",
      "une à trois entreprises",
      "sans retirer les accès",
    ])
      expect(texte).toContain(condition);
    expect([...liste().options].map((o) => o.value)).toEqual(["eteint", "essai", "ouvert"]);
    // Ni la clé du réglage, ni ses valeurs, ni un mot de développeur.
    expect(texte).not.toMatch(/espace_client|eteint|interrupteur|serveur|base de données|ADR/i);
  });

  it("état illisible : dit éteint, le signale, et ne laisse rien changer", () => {
    carte("illisible");
    expect(screen.getByRole("alert").textContent).toContain("n'a pas pu être lu");
    expect(liste().value).toBe("eteint");
    expect(liste().disabled).toBe(true);
  });

  it("sans le droit : lecture seule", () => {
    carte("essai", true);
    expect(screen.getByRole("note").textContent).toContain("Lecture seule");
    expect(liste().disabled).toBe(true);
  });
});

describe("changer l'état", () => {
  it("ouvrir : rien ne part avant la confirmation ; annuler n'envoie rien", async () => {
    const { action } = carte("eteint");
    await userEvent.selectOptions(liste(), "ouvert");
    await appliquer();
    const question = screen.getByRole("alertdialog").textContent;
    expect(question).toContain("pourront entrer tout de suite");
    expect(question).toContain("stagiaires informés");
    await userEvent.click(screen.getByRole("button", { name: "Annuler" }));
    expect(action).not.toHaveBeenCalled();
    expect(liste().value).toBe("eteint");

    await userEvent.selectOptions(liste(), "ouvert");
    await appliquer();
    await userEvent.click(screen.getByRole("button", { name: "Oui, ouvrir l'espace client" }));
    expect(action.mock.calls).toEqual([[{ etat: "ouvert", confirmerOuverture: true }]]);
    expect(await screen.findByRole("status")).toBeTruthy();
  });

  it("éteindre : un seul clic", async () => {
    const { action } = carte("ouvert");
    await userEvent.selectOptions(liste(), "eteint");
    await appliquer();
    expect(action.mock.calls).toEqual([[{ etat: "eteint", confirmerOuverture: false }]]);
  });

  it("la page se rafraîchit avec un autre état : la liste suit, on peut éteindre tout de suite", async () => {
    const action = vi.fn(async () => ({ ok: true as const, etat: "eteint" as const, message: "" }));
    const props = { action, desactive: false };
    const vue = render(<CarteEspaceClient etat="eteint" {...props} />);
    vue.rerender(<CarteEspaceClient etat="ouvert" {...props} />);
    expect(liste().value).toBe("ouvert");
    await userEvent.selectOptions(liste(), "eteint");
    await appliquer();
    expect(action.mock.calls).toEqual([[{ etat: "eteint", confirmerOuverture: false }]]);
  });

  it("le sélecteur des lots Qualiopi garde sa confirmation et son envoi", async () => {
    const action = vi.fn(async () => ({ ok: true as const, etat: "actif" as const, message: "" }));
    render(
      <InterrupteurQualiopiSelecteur
        lot="veille"
        libelle="Veille"
        etat="eteint"
        action={action}
        desactive={false}
      />,
    );
    await userEvent.selectOptions(liste(), "actif");
    await appliquer();
    expect(screen.getByRole("alertdialog").textContent).toContain(
      "« Veille » agira sur de VRAIS clients",
    );
    await userEvent.click(screen.getByRole("button", { name: "Oui, passer à actif" }));
    expect(action.mock.calls).toEqual([[{ lot: "veille", etat: "actif", confirmerActif: true }]]);
  });
});

describe("affichage de l'écran Interrupteurs", () => {
  it("le sélecteur a une largeur fixe : l'état choisi reste lisible", () => {
    carte("ouvert");
    expect(liste().className).toContain("admin-input-w-md");
  });

  it("au téléphone, le tableau des lots défile dans sa boîte, pas la page", () => {
    const source = readFileSync(
      join(process.cwd(), "src/app/[locale]/(admin)/[adminPrefix]/qualiopi/interrupteurs/page.tsx"),
      "utf8",
    );
    expect(source).toMatch(/<div className="overflow-x-auto">\s*<table className="admin-table">/);
  });
});
