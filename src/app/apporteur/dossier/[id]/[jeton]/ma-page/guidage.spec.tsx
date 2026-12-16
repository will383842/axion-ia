// @vitest-environment jsdom
// « Ma page » v2, guidage : message de l'IA (mot pour mot, deux fois), dates guidées (même champ, même texte),
// exemple repris dans le champ, barre « Étape x sur y » et « Enregistrer et continuer plus tard » à chaque étape.
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("./actions-v2", () => ({
  enregistrerBrouillonAction: vi.fn(),
  enregistrerBrouillonAutoAction: vi.fn(),
  preparerMaPageAction: vi.fn(),
}));

import { QUESTIONS_APPORTEUR_V2, schemaReponse } from "@/lib/equipe/donnees/questionnaires";
import { FormulaireMaPageV2 } from "./FormulaireMaPageV2";

const MESSAGE =
  "Nos agents IA améliorent votre page pour qu'elle soit la meilleure possible : écrivez simplement, nous nous occupons de la mise en forme et du style. Axion-IA.com la vérifie avant de la publier.";

function rendre(reponses: Record<string, string> = {}) {
  return render(
    <FormulaireMaPageV2
      id="6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b"
      jeton="jeton"
      brouillon={{
        reponses,
        afficherVille: false,
        aUnePhoto: false,
        photoAvertissement: null,
        majAt: new Date("2026-12-05T10:00:00Z"),
      }}
      lienExemple="/fr/equipe/camille-lyon"
    />,
  );
}
const envoye = (c: HTMLElement, nom: string) =>
  new FormData(c.querySelector("form")!).get(nom) as string | null;
const champ = schemaReponse("apporteur", "v2").shape.categorie.shape["etape_1_periode"]!;

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(cleanup);

describe("guidage de « Ma page »", () => {
  it("le message de l'IA est en haut ET près du bouton d'envoi, mot pour mot, sans « garanti »", () => {
    const { container } = rendre();
    const blocs = Array.from(container.querySelectorAll("[data-message-ia]"));
    expect(blocs.map((b) => b.getAttribute("data-message-ia"))).toEqual(["haut", "envoi"]);
    for (const b of blocs) expect(b.textContent).toBe(MESSAGE);
    for (const b of blocs) expect(b.textContent).not.toMatch(/garanti/i);
  });

  it("« Étape x sur y » et « Enregistrer et continuer plus tard » restent affichés quand on avance", () => {
    const { container } = rendre();
    fireEvent.click(screen.getByText(/Suivant/));
    expect(screen.getByText("Étape 2 sur 10")).toBeTruthy();
    const brouillon = screen.getByText("Enregistrer et continuer plus tard");
    expect(brouillon.closest("[hidden]")).toBeNull();
    expect(container.querySelector("[data-assistant-final]")).toBeTruthy();
  });

  it("dates : listes de mois (facultatif) et d'année, case « en cours », exemple affiché", () => {
    const { container } = rendre();
    expect(container.textContent).toContain("Exemple : mars 2009 – juin 2024");
    expect(container.querySelectorAll("[data-champ-periode]").length).toBe(4);
    expect(container.querySelector("#q-etape_1_periode")!.tagName).toBe("SELECT");
    expect(screen.getAllByText("C'est en cours (pas de fin)").length).toBe(4);
  });

  it("dates : le champ envoyé garde son nom et reçoit le texte composé, accepté par le validateur serveur", () => {
    const { container } = rendre();
    const bloc = container.querySelector("[data-champ-periode]")!;
    const [moisD, anneeD, moisF, anneeF] = Array.from(bloc.querySelectorAll("select"));
    fireEvent.change(moisD!, { target: { value: "3" } });
    fireEvent.change(anneeD!, { target: { value: "2009" } });
    fireEvent.change(moisF!, { target: { value: "6" } });
    fireEvent.change(anneeF!, { target: { value: "2024" } });
    expect(envoye(container, "q_etape_1_periode")).toBe("mars 2009 – juin 2024");
    expect(champ.safeParse(envoye(container, "q_etape_1_periode")).success).toBe(true);
    fireEvent.click(bloc.querySelector('input[type="checkbox"]')!);
    expect(envoye(container, "q_etape_1_periode")).toBe("depuis mars 2009");
  });

  it("dates : fin avant début = message simple, rien d'envoyé, le navigateur bloque l'envoi", () => {
    const { container } = rendre();
    const [, anneeD, , anneeF] = Array.from(
      container.querySelector("[data-champ-periode]")!.querySelectorAll("select"),
    );
    fireEvent.change(anneeD!, { target: { value: "2020" } });
    fireEvent.change(anneeF!, { target: { value: "2019" } });
    expect(container.querySelector("[role=alert]")!.textContent).toContain(
      "La fin ne peut pas être avant le début",
    );
    expect(envoye(container, "q_etape_1_periode")).toBe("");
    expect((anneeF as HTMLSelectElement).validationMessage).not.toBe("");
  });

  it("dates : une période libre d'un ancien brouillon est gardée dans un champ texte de secours", () => {
    const { container } = rendre({ etape_1_periode: "Longtemps" });
    expect(envoye(container, "q_etape_1_periode")).toBe("Longtemps");
    expect(
      container.querySelector<HTMLInputElement>("input[name=q_etape_1_periode]:not([type=hidden])"),
    ).toBeTruthy();
    const anneeD = container.querySelector<HTMLSelectElement>("#q-etape_1_periode")!;
    fireEvent.change(anneeD, { target: { value: "2012" } });
    expect(envoye(container, "q_etape_1_periode")).toBe("2012");
  });

  it("dates : une période déjà composée est relue dans les listes et repart telle quelle", () => {
    const { container } = rendre({ etape_1_periode: "2009 – 2024" });
    expect(envoye(container, "q_etape_1_periode")).toBe("2009 – 2024");
    expect(container.querySelector<HTMLSelectElement>("#q-etape_1_periode")!.value).toBe("2009");
  });

  it("« Reprendre cet exemple » copie l'exemple existant dans le champ, sans rien inventer", () => {
    const { container } = rendre();
    const q = QUESTIONS_APPORTEUR_V2.find((x) => x.id === "etape_1_texte")!;
    const zone = container.querySelector<HTMLInputElement>("#q-etape_1_texte")!;
    expect(zone.value).toBe("");
    const bouton = zone.closest("div")!.querySelector("button")!;
    expect(bouton.textContent).toBe("Reprendre cet exemple");
    fireEvent.click(bouton);
    expect(zone.value).toBe(q.exemple);
    expect(container.textContent).toContain(q.exemple!);
  });

  it("chaque question a une phrase d'aide, et un exemple sauf les choix et la période", () => {
    const { container } = rendre();
    for (const id of ["prenom", "lieu", "etape_2_texte", "terrain_temps_perdu", "langues"]) {
      const bloc = container.querySelector(`#q-${id}`)!.closest("div")!;
      expect(bloc.querySelectorAll("p").length, id).toBeGreaterThanOrEqual(2);
    }
  });
});
