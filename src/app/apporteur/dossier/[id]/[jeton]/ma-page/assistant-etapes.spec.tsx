// @vitest-environment jsdom
// « Ma page web » v2, parcours pas à pas : une étape visible à la fois, mais TOUS les champs restent dans le même
// formulaire ; passer d'étape ne perd aucune valeur ; le texte juridique de l'accord est celui de la source.
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("./actions-v2", () => ({
  enregistrerBrouillonAction: vi.fn(),
  enregistrerBrouillonAutoAction: vi.fn(),
  preparerMaPageAction: vi.fn(),
}));

import { ACCORD_PAGE_V2 } from "@/features/apporteurs-reseau/page-equipe-regles";
import { ACCORD_PAGE_V2_PARAGRAPHES } from "@/lib/equipe/donnees/consentements";
import { ORDRE_AFFICHAGE_MA_PAGE_V2 } from "@/lib/equipe/donnees/questionnaires";
import { enregistrerBrouillonAction, preparerMaPageAction } from "./actions-v2";
import { FormulaireMaPageV2 } from "./FormulaireMaPageV2";

const brouillon = (reponses: Record<string, string> = {}) => ({
  reponses,
  afficherVille: false,
  aUnePhoto: false,
  photoAvertissement: null,
  majAt: new Date("2026-12-05T10:00:00Z"),
});

function rendre(reponses: Record<string, string> = {}, erreurs: string[] = []) {
  return render(
    <FormulaireMaPageV2
      id="6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b"
      jeton="jeton"
      brouillon={brouillon(reponses)}
      lienExemple="/fr/equipe/camille-lyon"
      erreurs={erreurs}
    />,
  );
}

const etapeVisible = (c: HTMLElement) =>
  Array.from(c.querySelectorAll<HTMLElement>("[data-etape]"))
    .filter((e) => !e.hidden)
    .map((e) => e.dataset["etape"]);
const valeurs = (c: HTMLElement) =>
  Object.fromEntries(
    Array.from(new FormData(c.querySelector("form")!).entries()).filter(
      ([, v]) => typeof v === "string",
    ),
  ) as Record<string, string>;

const coche = (c: HTMLElement, v: string) =>
  c.querySelector<HTMLInputElement>(`input[name="q_secteurs_choix"][value="${v}"]`)!;

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(cleanup);

describe("assistant pas à pas", () => {
  it("une seule étape visible, « Étape 1 sur 10 », pastille courante en aria-current", () => {
    const { container } = rendre();
    expect(etapeVisible(container)).toEqual(["photo"]);
    expect(screen.getByText("Étape 1 sur 10")).toBeTruthy();
    const nav = screen.getByRole("navigation", { name: "Les groupes de questions" });
    expect(nav.querySelectorAll("a")).toHaveLength(10);
    expect(nav.querySelector('[aria-current="step"]')?.textContent).toContain("Photo");
    expect(screen.queryByRole("button", { name: /Précédent/ })).toBeNull();
  });

  it("la barre des pastilles est « relative » : ses libellés « remplie » (sr-only, absolus) ne sortent pas de son cadre", () => {
    rendre();
    const nav = screen.getByRole("navigation", { name: "Les groupes de questions" });
    expect(nav.className.split(/\s+/)).toContain("relative");
    expect(nav.className.split(/\s+/)).toContain("overflow-x-auto");
  });

  it("à l'ouverture, la page ne défile pas : seule la rangée des pastilles bouge", () => {
    vi.mocked(Element.prototype.scrollIntoView).mockClear();
    const largeur = vi.spyOn(HTMLElement.prototype, "offsetLeft", "get").mockReturnValue(240);
    try {
      rendre();
      expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled();
      const nav = screen.getByRole("navigation", { name: "Les groupes de questions" });
      expect(nav.scrollLeft).toBe(240);
    } finally {
      largeur.mockRestore();
    }
  });

  it("Suivant / Précédent / pastille : l'étape change, aucune valeur n'est perdue", () => {
    const { container } = rendre({ presentation: "Texte de présentation déjà enregistré." });
    fireEvent.click(screen.getByRole("button", { name: /Suivant/ }));
    expect(etapeVisible(container)).toEqual(["vous"]);
    expect(screen.getByText("Étape 2 sur 10")).toBeTruthy();

    fireEvent.change(container.querySelector<HTMLInputElement>("#q-prenom")!, {
      target: { value: "Camille" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Suivant/ }));
    fireEvent.click(screen.getByRole("button", { name: /Suivant/ }));
    expect(etapeVisible(container)).toEqual(["parcours"]);
    // Les champs d'une étape masquée partent avec le formulaire, valeur comprise.
    expect(valeurs(container)["q_prenom"]).toBe("Camille");
    expect(valeurs(container)["q_presentation"]).toBe("Texte de présentation déjà enregistré.");

    fireEvent.click(screen.getByRole("button", { name: /Précédent/ }));
    fireEvent.click(screen.getByRole("button", { name: /Précédent/ }));
    expect(etapeVisible(container)).toEqual(["vous"]);
    expect(container.querySelector<HTMLInputElement>("#q-prenom")!.value).toBe("Camille");

    fireEvent.click(screen.getByRole("link", { name: /Accord/ }));
    expect(etapeVisible(container)).toEqual(["accord"]);
    expect(screen.getByText("Étape 10 sur 10")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Suivant/ })).toBeNull();
    expect(valeurs(container)["q_prenom"]).toBe("Camille");
  });

  it("tous les champs du questionnaire sont dans le formulaire, étape visible ou non", () => {
    const { container } = rendre();
    const form = container.querySelector("form")!;
    for (const id of ORDRE_AFFICHAGE_MA_PAGE_V2) {
      if (/^secteur_[1-5]_nom$/.test(id)) continue;
      expect(form.querySelector(`[name="q_${id}"]`), id).not.toBeNull();
    }
    expect(form.querySelector('[name="photo"]')).not.toBeNull();
    expect(form.querySelector('[name="accord"]')).not.toBeNull();
    expect(form.querySelector('[name="afficherVille"]')).not.toBeNull();
  });

  it("la pastille se coche quand les champs nécessaires de l'étape sont remplis", () => {
    const { container } = rendre();
    const pastille = () => screen.getByRole("link", { name: /Vous/ });
    expect(pastille().textContent).not.toContain("✓");
    fireEvent.click(pastille());
    fireEvent.change(container.querySelector("#q-prenom")!, { target: { value: "Camille" } });
    fireEvent.click(container.querySelector('input[name="q_presenteeComme"]')!);
    fireEvent.change(container.querySelector("#q-lieu")!, { target: { value: "Lyon" } });
    expect(pastille().textContent).not.toContain("✓");
    fireEvent.change(container.querySelector("#q-intitule")!, {
      target: { value: "Je fais gagner du temps." },
    });
    expect(pastille().textContent).toContain("✓");
  });

  it("un code d'erreur du serveur ouvre l'étape du champ en cause", () => {
    expect(etapeVisible(rendre({}, ["presentation"]).container)).toEqual(["presentation"]);
    cleanup();
    expect(etapeVisible(rendre({}, ["accord"]).container)).toEqual(["accord"]);
    cleanup();
    expect(etapeVisible(rendre({}, ["photo_manque"]).container)).toEqual(["photo"]);
  });

  it("un champ invalide d'une étape masquée ouvre son étape", () => {
    const { container } = rendre({ presentation: "court" });
    const champ = container.querySelector<HTMLTextAreaElement>("#q-presentation")!;
    act(() => {
      champ.dispatchEvent(new Event("invalid", { cancelable: true }));
    });
    expect(etapeVisible(container)).toEqual(["presentation"]);
  });

  it("parcours : une étape, puis « + Ajouter une étape » jusqu'à quatre ; les remplies restent visibles", () => {
    const { container } = rendre({}, ["etape"]);
    const blocs = () =>
      Array.from(
        container.querySelectorAll<HTMLElement>("#groupe-parcours .grid.rounded-2xl"),
      ).filter((b) => !b.hidden);
    expect(blocs()).toHaveLength(1);
    for (const attendu of [2, 3, 4]) {
      fireEvent.click(screen.getByRole("button", { name: "+ Ajouter une étape" }));
      expect(blocs()).toHaveLength(attendu);
    }
    expect(screen.queryByRole("button", { name: "+ Ajouter une étape" })).toBeNull();
    cleanup();
    const repris = rendre({ etape_2_periode: "2010-2015", etape_2_texte: "Chef d'équipe" }, [
      "etape",
    ]);
    expect(
      Array.from(
        repris.container.querySelectorAll<HTMLElement>("#groupe-parcours .grid.rounded-2xl"),
      ).filter((b) => !b.hidden),
    ).toHaveLength(2);
  });

  it("secteurs : les questions n'apparaissent qu'une fois un secteur coché, titrées de son nom", () => {
    const { container } = rendre({}, ["secteur"]);
    const phrase = (n: number) =>
      container.querySelector<HTMLElement>(`[data-phrase-secteur="${n}"]`)!;
    expect(phrase(1).hidden).toBe(true);
    expect(screen.getByText("0 sur 5 choisis (de 2 à 5)")).toBeTruthy();
    fireEvent.click(coche(container, "Hôtellerie"));
    expect(phrase(1).hidden).toBe(false);
    expect(phrase(1).textContent?.replace(/\u00a0/g, " ")).toContain("« Hôtellerie »");
    expect(phrase(2).hidden).toBe(true);
    fireEvent.click(coche(container, "Agroalimentaire"));
    expect(phrase(2).hidden).toBe(false);
    expect(screen.getByText("2 sur 5 choisis (de 2 à 5)")).toBeTruthy();
    // La valeur d'une question masquée part quand même.
    fireEvent.change(container.querySelector("#q-secteur_1_phrase")!, {
      target: { value: "Je connais." },
    });
    fireEvent.click(coche(container, "Hôtellerie"));
    expect(valeurs(container)["q_secteur_1_phrase"]).toBe("Je connais.");
  });
});

describe("accord de publication", () => {
  it("le texte juridique est identique à la source, en entier, dans « Lire l'accord complet »", () => {
    const { container } = rendre();
    const bloc = Array.from(container.querySelectorAll("details")).find((d) =>
      d.querySelector("summary")?.textContent?.includes("Lire l'accord complet"),
    )!;
    expect(bloc).toBeTruthy();
    expect(bloc.hasAttribute("open")).toBe(false);
    const lu = (bloc.textContent ?? "").replace("Lire l'accord complet", "");
    const source = [
      ACCORD_PAGE_V2.titre,
      ...ACCORD_PAGE_V2_PARAGRAPHES.flatMap((p) => [p.titre, p.texte]),
    ].join("");
    expect(ACCORD_PAGE_V2_PARAGRAPHES.length).toBeGreaterThan(5);
    expect(lu).toBe(source);
    expect(screen.getByLabelText(/J'ai lu cet accord et je l'accepte/)).toBeTruthy();
  });

  it("résumé en 5 pictos, avant le texte complet", () => {
    const { container } = rendre();
    const accord = container.querySelector("#groupe-accord")!;
    const items = accord.querySelectorAll("ul > li");
    expect(Array.from(items).map((i) => i.textContent)).toEqual([
      "Ma page web",
      "Ma photo, avec un petit logo",
      "Présentée sur les réseaux sociaux",
      "Vérifiée par Axion-IA.com avant publication",
      "Je la retire quand je veux",
    ]);
    expect(items[0]!.querySelector("svg")).not.toBeNull();
  });

  it("« Préparer ma page » avec un champ trop court : l'action serveur est appelée, le retour ouvre l'étape et dit le champ, la longueur attendue et ce qu'il manque", () => {
    vi.mocked(preparerMaPageAction).mockClear();
    const { container, unmount } = rendre({ presentation: "court" });
    const form = container.querySelector("form")!;
    expect(form.noValidate).toBe(true);
    expect(container.querySelector("[minlength],[required]")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Préparer ma page/, hidden: true }));
    expect(preparerMaPageAction).toHaveBeenCalledTimes(1);
    unmount();
    // Retour du serveur (`?e=presentation`) : l'étape du champ s'ouvre, le message est sous le champ.
    const retour = rendre({ presentation: "court" }, ["presentation"]);
    expect(etapeVisible(retour.container)).toEqual(["presentation"]);
    expect(screen.getByRole("alert").textContent).toMatch(
      /au moins \d+ caractères, il en manque \d+/,
    );
  });

  it("Entrée dans un champ ne déclenche pas « Enregistrer et continuer plus tard »", () => {
    vi.mocked(enregistrerBrouillonAction).mockClear();
    const { container } = rendre();
    fireEvent.click(screen.getByRole("button", { name: /Suivant/ }));
    const champ = container.querySelector<HTMLInputElement>("#q-prenom")!;
    const envoi = vi.fn((e: Event) => e.preventDefault());
    container.querySelector("form")!.addEventListener("submit", envoi);
    fireEvent.keyDown(champ, { key: "Enter" });
    expect(screen.getByText("Étape 3 sur 10")).toBeTruthy();
    expect(envoi).not.toHaveBeenCalled();
  });
});
