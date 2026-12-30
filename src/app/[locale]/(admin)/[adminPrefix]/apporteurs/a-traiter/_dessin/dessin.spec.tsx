/** « À traiter » au nouveau dessin : mêmes lignes et mêmes liens que l'écran actuel. */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import {
  CLES_FILES_A_TRAITER,
  type CompteursATraiter,
} from "@/server/admin/apporteurs-compteurs-a-traiter";
import type { AjoutATraiter } from "@/server/admin/apporteurs-complement-a-traiter";

import { ATraiterDessin } from "./ATraiterDessin";

const MAINTENANT = new Date("2026-12-20T12:00:00Z");
const ilYA = (j: number) => new Date(MAINTENANT.getTime() - j * 86_400_000);

const compteurs = (valeurs: Record<string, number | null> = {}) =>
  Object.fromEntries(
    CLES_FILES_A_TRAITER.map((cle) => [
      cle,
      { cle, compte: cle in valeurs ? valeurs[cle] : 0, filtre: "" },
    ]),
  ) as unknown as CompteursATraiter;

const ajout = (cle: string, nombre: number | null, plusAncien: Date | null): AjoutATraiter => ({
  cle,
  famille: "Dossiers",
  libelle: `Libellé ${cle}`,
  aide: `Aide ${cle}`,
  href: `/fr/p/x/${cle}`,
  nombre,
  plusAncien,
});

const rendre = (props: Partial<React.ComponentProps<typeof ATraiterDessin>> = {}) =>
  renderToStaticMarkup(
    <ATraiterDessin
      base="/fr/p"
      compteurs={compteurs()}
      active={null}
      maintenant={MAINTENANT}
      {...props}
    />,
  );

describe("« À traiter » au nouveau dessin", () => {
  it("chaque ligne est montrée une fois, avec son aide", () => {
    const html = rendre({ ajouts: [ajout("pieces-a-juger", 2, ilYA(5))] });
    for (const cle of [...CLES_FILES_A_TRAITER, "pieces-a-juger"]) {
      expect(html.split(`data-ligne="${cle}"`)).toHaveLength(2);
    }
    expect(html).toContain("Aide pieces-a-juger");
  });

  it("le retard d'abord, le reste ensuite, les zéros en dernier", () => {
    const html = rendre({
      compteurs: compteurs({ "a-qualifier": 1 }),
      ages: { "a-qualifier": ilYA(1) },
      ajouts: [ajout("pieces-a-juger", 2, ilYA(5))],
    });
    expect(html).toContain("1 sujet en retard, 1 sujet à faire");
    expect(html.indexOf('data-ligne="pieces-a-juger"')).toBeLessThan(
      html.indexOf('data-ligne="a-qualifier"'),
    );
    expect(html.indexOf('data-ligne="a-qualifier"')).toBeLessThan(
      html.indexOf('data-ligne="a-verser"'),
    );
    expect(html).toContain('href="/fr/p/apporteurs/commissions?file=a-qualifier"');
  });

  it("une lecture en panne se dit, jamais un zéro ; « ou plus » gardé", () => {
    const html = rendre({
      compteurs: compteurs({ "a-verser": null }),
      ajouts: [{ ...ajout("commandes-a-attribuer", 100, null), ouPlus: true }],
    });
    expect(html).toContain("Nombre indisponible pour le moment.");
    expect(html).toContain("1 lecture en panne");
    expect(html).toContain("100 ou plus");
  });

  it("versement en retard lu sur les échéances, pas sur l'âge", () => {
    const html = rendre({
      compteurs: compteurs({ "a-verser": 1 }),
      ages: { "a-verser": ilYA(2) },
      versementEnRetard: true,
    });
    expect(html).toContain("Le plus ancien : 2 j · en retard");
  });

  it("sans droit sur les collaborateurs : aucun lien vers leurs écrans", () => {
    const html = rendre({
      compteurs: compteurs({ "pages-web-a-valider": 1 }),
      sansLiensReserves: true,
    });
    expect(html).not.toContain("/collaborateurs/");
  });

  it("cartes en retard : le titre est toujours sous le nombre, court ou long", () => {
    const html = rendre({ ajouts: [ajout("pieces-a-juger", 2, ilYA(5))] });
    expect(html).toMatch(/<p class="[^"]*\bflex-col\b[^"]*"><span class="grand /);
  });

  it("passage quotidien en erreur : un message en tête, sans lien", () => {
    const html = rendre({ compteurs: compteurs({ "passage-quotidien-en-erreur": 1 }) });
    expect(html).toContain("Passage quotidien en erreur");
    expect(html).not.toContain("file=passage-quotidien-en-erreur");
    expect(html).toContain("Tout est fait.");
  });
});
