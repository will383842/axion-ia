import { fireEvent, render, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const chemin = vi.hoisted(() => ({ valeur: "/fr/p/collaborateurs/m1" }));
vi.mock("next/navigation", () => ({ usePathname: () => chemin.valeur }));

const enregistrer = vi.fn();
vi.mock("@/server/actions/equipe/textes", () => ({
  enregistrerTexteDeWill: (...a: unknown[]) => enregistrer(...a),
}));

import { SECTIONS_PAGE } from "@/lib/equipe/sections-page";
import { estQuestionAvecTexte } from "@/server/equipe/textes/ecrire";
import { TextesDeLaPage, jourMoisHeure, type SectionAffichee } from "../TextesDeLaPage";

const v = (texte: string, statut = "en_vigueur") => ({ texte, le: "2026-12-05T10:30:00Z", statut });

const sections: SectionAffichee[] = SECTIONS_PAGE.map((s) => ({
  id: s.id,
  titre: s.titre,
  questions: s.questions.filter(estQuestionAvecTexte).map((id) => ({
    id,
    enVigueur: `texte ${id}`,
    versions: {
      origine: v(`origine ${id}`),
      personne: null,
      amelioree: id === "presentation" ? v("amélioré", "proposition") : null,
      will: null,
    },
  })),
}));

const rendre = () =>
  render(
    <TextesDeLaPage
      memberId="m1"
      sections={sections}
      evenements={[
        { action: "texte_modifie_par_axion", acteur: "u1", le: "2026-12-05T10:30:00Z" },
        { action: "publication", acteur: "u1", le: "2026-12-05T11:00:00Z" },
        { action: "autre_geste", acteur: "u2", le: "2026-12-05T12:00:00Z" },
      ]}
    />,
  );

describe("TextesDeLaPage", () => {
  beforeEach(() => enregistrer.mockReset());

  it("rend les sections dans l'ordre de SECTIONS_PAGE", () => {
    const { container } = rendre();
    const titres = [...container.querySelectorAll("h3")].map((h) => h.textContent);
    expect(titres).toEqual([...SECTIONS_PAGE.map((s) => s.titre), "Historique"]);
  });

  it("montre les quatre libellés de versions, « — » si absent, et la proposition", () => {
    const { container } = rendre();
    const t = container.textContent ?? "";
    for (const l of [
      "Ce qu'il a écrit (le 05/12)",
      "Sa correction dans l'aperçu",
      "Version améliorée",
      "Votre version",
      "Texte qui sera publié",
      "(proposition, non publiée)",
    ]) {
      expect(t).toContain(l);
    }
    expect(container.querySelector("details p")?.textContent).toBe("origine intitule");
    expect(t).toContain("—");
  });

  it("les versions anciennes sont en lecture seule : une seule zone éditable par question", () => {
    const { container } = rendre();
    const nbQuestions = sections.reduce((n, s) => n + s.questions.length, 0);
    expect(container.querySelectorAll("textarea")).toHaveLength(nbQuestions);
    expect(container.querySelectorAll("details textarea, details input")).toHaveLength(0);
  });

  it("le bouton appelle l'action avec la question et changeLeFond", async () => {
    enregistrer.mockResolvedValue({ ok: true });
    const { container, findAllByText } = rendre();
    const zone = container.querySelector('[data-question="chemin_ia"]') as HTMLElement;
    fireEvent.change(zone.querySelector("textarea")!, { target: { value: "nouveau texte" } });
    fireEvent.click(zone.querySelector('input[type="checkbox"]')!);
    fireEvent.click(zone.querySelector("button")!);
    await waitFor(() =>
      expect(enregistrer).toHaveBeenCalledWith("m1", "chemin_ia", "nouveau texte", true),
    );
    expect(await findAllByText("Texte enregistré. Le texte d'origine est gardé.")).toHaveLength(1);
  });

  it("une erreur est rendue telle quelle", async () => {
    enregistrer.mockResolvedValue({ ok: false, erreur: "Le texte est vide." });
    const { container, findByText } = rendre();
    fireEvent.click(container.querySelector('[data-question="chemin_ia"] button')!);
    expect((await findByText("Le texte est vide.")).getAttribute("role")).toBe("alert");
  });

  it("traduit l'historique", () => {
    const { container } = rendre();
    const items = [...container.querySelectorAll("li")].map((l) => l.textContent);
    expect(items).toEqual([
      `${jourMoisHeure("2026-12-05T10:30:00Z")} — Texte modifié par Axion-IA.com — u1`,
      `${jourMoisHeure("2026-12-05T11:00:00Z")} — Mise en ligne — u1`,
      `${jourMoisHeure("2026-12-05T12:00:00Z")} — autre_geste — u2`,
    ]);
    expect(items[0]).toMatch(/^05\/12 11h30 /);
  });

  it("[CON-1c] lien « Voir l'aperçu de la page » en nouvel onglet, en haut et après un enregistrement, sans iframe", async () => {
    enregistrer.mockResolvedValue({ ok: true });
    const { container } = rendre();
    const liens = () =>
      [...container.querySelectorAll("a")].filter(
        (a) => a.textContent === "Voir l'aperçu de la page",
      );
    expect(liens()).toHaveLength(1);
    expect(liens()[0]!.getAttribute("href")).toBe("/fr/p/collaborateurs/m1/apercu");
    expect(liens()[0]!.getAttribute("target")).toBe("_blank");
    expect(liens()[0]!.getAttribute("rel")).toContain("noopener");
    expect(liens()[0]!.className).toContain("min-h-[44px]");
    expect(container.querySelector("a")).toBe(liens()[0]); // en haut
    fireEvent.click(container.querySelector('[data-question="chemin_ia"] button')!);
    await waitFor(() => expect(liens().length).toBeGreaterThan(1));
    expect(container.querySelectorAll("iframe")).toHaveLength(0);
  });

  it("[CON-1c] depuis « À valider » (chemin différent), le lien reste celui de la fiche", () => {
    chemin.valeur = "/fr/p/collaborateurs/a-valider";
    const { container } = rendre();
    expect(container.querySelector("a")?.getAttribute("href")).toBe(
      "/fr/p/collaborateurs/m1/apercu",
    );
    chemin.valeur = "/fr/p/collaborateurs/m1";
  });
});
