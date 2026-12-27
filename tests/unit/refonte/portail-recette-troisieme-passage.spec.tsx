/**
 * Portail 2027 et espace ressources, troisième passage de la recette à l'écran (27/12/2026) :
 * étoiles et tirets longs de D7, étiquette « Terminée » de D5, liste des documents de l'espace ressources au téléphone.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { Formations2027 } from "@/app/[locale]/portail/_v2027/Espace";
import { SatisfactionPortailForm } from "@/components/portail/SatisfactionPortailForm";
import { SatisfactionV2PortailForm } from "@/components/portail/SatisfactionV2PortailForm";

const lire = (f: string) => readFileSync(resolve(process.cwd(), f), "utf8");
const sansCommentaires = (s: string) =>
  s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, "");
const feuille = (cle: string) => sansCommentaires(lire(`public/refonte/pages/${cle}.css`));

describe("portail 2027, troisième passage de la recette", () => {
  it("D7 : les notes n'emploient plus le caractère étoile, une seule case est choisie", () => {
    const { container } = render(
      <>
        <SatisfactionPortailForm questionnaireId="q1" soumettreSatisfactionAction={vi.fn()} />
        <SatisfactionV2PortailForm
          questionnaireId="q2"
          type="satisfaction_chaud"
          objectifs={[]}
          soumettreAction={vi.fn()}
        />
      </>,
    );
    expect(container.textContent).not.toMatch(/[★☆]/);
    for (const nom of ["Note 4 sur 5", "Satisfaction globale : 4 sur 5"]) {
      const bouton = screen.getByRole("button", { name: nom });
      expect(within(bouton).getByText("4").className).toContain("note-chiffre");
      fireEvent.click(bouton);
      const rangee = bouton.closest<HTMLElement>(".note-r")!;
      expect(rangee.querySelectorAll('[aria-pressed="true"]')).toHaveLength(1);
      expect(bouton.getAttribute("aria-pressed")).toBe("true");
      expect(rangee.nextElementSibling?.textContent).toBe("Pas du tout satisfaitTrès satisfait");
    }
  });

  it("D7 : la feuille du portail montre le chiffre et cache l'étoile", () => {
    const css = feuille("portail");
    expect(css).toContain(".esp .note-etoile{display:none}");
    expect(css).toContain(".esp .note-chiffre{display:inline}");
    expect(css).toMatch(/\.note-r>button\[aria-pressed=true\]\{background:var\(--tc\)/);
  });

  it("D7 : aucun tiret long dans les refus renvoyés aux formulaires du portail", () => {
    for (const f of ["enquete-public", "portail"]) {
      const code = sansCommentaires(lire(`src/server/actions/qualiopi/${f}.ts`));
      const refus = [...code.matchAll(/error:\s*(["'`])([\s\S]*?)\1/g)].map((m) => m[2]!);
      expect(refus.length, f).toBeGreaterThan(3);
      expect(
        refus.filter((r) => r.includes("—")),
        f,
      ).toEqual([]);
    }
  });

  it("D5 : « Terminée » porte la coche verte de la maquette", () => {
    const espace = {
      formations: [
        {
          titre: "Formation IA",
          statut: "presente",
          dateDebut: new Date("2026-11-15"),
          dateFin: new Date("2026-11-16"),
        },
      ],
    } as unknown as Parameters<typeof Formations2027>[0]["espace"];
    render(<Formations2027 espace={espace} maintenant={new Date("2027-03-12T15:00:00Z")} />);
    expect(screen.getByText("Terminée").className).toBe("tag ok");
  });

  it("messages d'envoi réussi : le vert de la charte", () => {
    const css = feuille("pages-usage");
    expect(css).toMatch(
      /\.esp \.text-green-700[^{]*\.text-emerald-800 \{ color: var\(--color-pep-vert\); \}/,
    );
    expect(css).toContain(".esp .bg-emerald-50 { background: var(--color-pep-vert-soft); }");
  });

  it("espace ressources : au téléphone, les liens passent sous le titre du document", () => {
    const css = feuille("ressources-attestation");
    const mobile = /@media \(max-width:599px\)\{([\s\S]*?)\n\}/.exec(css)?.[1] ?? "";
    expect(mobile).toMatch(/\.lst-r li:has\(>\.acts\)\{flex-wrap:wrap/);
    expect(mobile).toMatch(/\.lst-r li>\.grow\{flex-basis:100%\}/);
    // Hors téléphone aussi, la note de version ne se colle pas au numéro de version.
    expect(css).toContain(".esp .lst-r .grow>span{display:block}");
  });
});
