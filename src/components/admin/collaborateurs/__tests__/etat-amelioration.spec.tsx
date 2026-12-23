// RED-3 : états de l'amélioration en console, et bouton « Redemander » de « Ma page ».
import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/actions/equipe/ameliorations", () => ({
  relancerAmeliorationAction: async () => {},
  ameliorerEncoreAction: async () => {},
  garderPropositionAction: async () => {},
  ecarterPropositionAction: async () => {},
}));
vi.mock("@/app/apporteur/dossier/[id]/[jeton]/ma-page/actions-amelioration", () => ({
  redemanderAmeliorationAction: async () => {},
}));

import { formulesInterdites } from "@/features/apporteurs-reseau/challenge-textes-interdits";
import { BoutonRedemander } from "@/app/apporteur/dossier/[id]/[jeton]/ma-page/BoutonRedemander";
import { EtatAmelioration, MOTIFS_REPLI } from "../EtatAmelioration";

const T = new Date("2026-12-06T10:00:00Z");
const rendre = (p: Partial<Parameters<typeof EtatAmelioration>[0]> = {}) =>
  render(
    <EtatAmelioration
      memberId="m1"
      retour="/c"
      etat="aucune"
      motif={null}
      termineLe={null}
      ameliorerEncoreActif
      propositions={[]}
      {...p}
    />,
  ).container;
const boutons = (c: HTMLElement) => [...c.querySelectorAll("button")].map((b) => b.textContent);

describe("EtatAmelioration", () => {
  it("en cours", () => {
    expect(rendre({ etat: "en_cours" }).textContent).toContain("Mise en forme en cours…");
    expect(rendre({ etat: "en_attente" }).textContent).toContain("Mise en forme en cours…");
  });
  it("terminée, terminée en partie", () => {
    expect(rendre({ etat: "terminee", termineLe: T }).textContent).toContain(
      "Textes améliorés le 06/12/2026",
    );
    expect(
      rendre({ etat: "terminee_partielle", termineLe: T, sectionsGardees: 2 }).textContent,
    ).toContain("Textes améliorés le 06/12/2026 ; 2 section(s) gardée(s) telles qu'écrites");
  });
  it("repli : « Amélioration à refaire », motif en mots, bouton « Relancer »", () => {
    const c = rendre({ etat: "repli", motif: "plafond_page" });
    expect(c.textContent).toContain("Amélioration à refaire");
    expect(c.textContent).toContain("plafond du mois atteint pour cette page");
    expect(boutons(c)).toContain("Relancer");
    expect(MOTIFS_REPLI("http_503")).toBe("service indisponible");
    expect(MOTIFS_REPLI("delai")).toBe("service indisponible");
    expect(MOTIFS_REPLI("cles_epuisees")).toBe("service indisponible");
    expect(MOTIFS_REPLI("controle_illisible")).toBe("résultat refusé par le contrôle");
    expect(MOTIFS_REPLI("reponse_illisible")).toBe("résultat refusé par le contrôle");
    expect(MOTIFS_REPLI("file_absente")).toBe("la relecture n'a pas pu démarrer");
    expect(MOTIFS_REPLI("plafond_mois")).toBe("plafond du mois atteint");
  });
  it("éteinte", () => {
    expect(rendre({ etat: "eteinte" }).textContent).toContain("Amélioration éteinte");
  });
  it("« Améliorer encore » seulement si l'interrupteur est allumé", () => {
    expect(boutons(rendre({ etat: "terminee", termineLe: T }))).toContain("Améliorer encore");
    expect(
      boutons(rendre({ etat: "terminee", termineLe: T, ameliorerEncoreActif: false })),
    ).not.toContain("Améliorer encore");
  });
  it("propositions : Garder cette version / Écarter, formulaires natifs", () => {
    const c = rendre({ propositions: [{ id: "t1", section: "presentation", texte: "Proposé." }] });
    expect(boutons(c)).toEqual(expect.arrayContaining(["Garder cette version", "Écarter"]));
    expect(c.querySelectorAll("form").length).toBeGreaterThanOrEqual(2);
  });
  it("jamais « IA », « N sur M », « vous devez » ; zéro JavaScript client", () => {
    const tout = [
      rendre({ etat: "repli", motif: "http_500" }),
      rendre({ etat: "terminee_partielle", termineLe: T, sectionsGardees: 1 }),
      rendre({ etat: "eteinte" }),
    ]
      .map((c) => c.textContent ?? "")
      .join(" ");
    expect(tout).not.toMatch(/\bIA\b/);
    expect(tout).not.toMatch(/\d+ sur \d+/);
    expect(tout).not.toMatch(/vous devez/i);
    expect(formulesInterdites(tout)).toEqual([]);
  });
});

describe("BoutonRedemander", () => {
  const c = (p: { actif: boolean; limiteAtteinte: boolean }) =>
    render(<BoutonRedemander id="i" jeton="j" {...p} />).container;
  it("bouton et phrase facultative", () => {
    const x = c({ actif: true, limiteAtteinte: false });
    expect(boutons(x)).toEqual(["Redemander une mise en forme"]);
    expect(x.textContent).toContain("Facultatif. Vos réponses d'origine sont toujours gardées.");
  });
  it("limite atteinte : phrase à la place du bouton, sans compteur", () => {
    const x = c({ actif: true, limiteAtteinte: true });
    expect(boutons(x)).toEqual([]);
    expect(x.textContent).toContain(
      "Vous avez déjà demandé trois mises en forme ce mois-ci. Vous pouvez corriger le texte vous-même ou l'envoyer tel quel.",
    );
    expect(x.textContent).not.toMatch(/\d+ sur \d+/);
  });
  it("interrupteur éteint : rien n'est affiché ; jamais « IA »", () => {
    expect(c({ actif: false, limiteAtteinte: false }).textContent).toBe("");
    expect(c({ actif: true, limiteAtteinte: false }).textContent).not.toMatch(/\bIA\b/);
  });
});
