/**
 * Lot 7-B1 : corrections d'affichage du nouvel espace (N3, N4, N5, N7). L'anneau (N1) est dans
 * `branchements-2g.spec.tsx`.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }) }));
vi.mock("../../actions-compte", () => ({
  annulerChangementCompteAction: vi.fn(),
  demanderChangementCompteAction: vi.fn(),
}));

import { MonCompteBancaire } from "../../MonCompteBancaire";
import { MES_SUPPORTS } from "../../_vues/textes-mes-supports";
import { HerosAccueil } from "../accueil/HerosAccueil";

const lire = (f: string) => readFileSync(join(__dirname, "..", f), "utf8");

describe("lot 7-B1 : affichage", () => {
  it("N3 : le bouton « Déclarer » du menu tient sur une ligne", () => {
    expect(lire("CadreV10.tsx")).toContain("mt-3 w-full px-1! text-[18px]! whitespace-nowrap");
  });

  it("N4 : le bandeau de l'accueil montre la photo ; en console, les initiales seules", () => {
    const rendre = (ctx: Parameters<typeof HerosAccueil>[0]["contexte"]) =>
      renderToStaticMarkup(<HerosAccueil prenom="Camille" contexte={ctx} />);
    expect(rendre({ mode: "apporteur", id: "i1", jeton: "j1", base: "/b" })).toContain(
      "/apporteur/dossier/i1/j1/photo/vignette",
    );
    expect(rendre({ mode: "console", id: "i1", base: "/b" })).not.toContain("photo/vignette");
  });

  it("N5 : « ? » et guillemets ne restent jamais seuls à la ligne", () => {
    const textes = JSON.stringify(MES_SUPPORTS, (_c, v: unknown) =>
      typeof v === "function" ? (v as (q: string) => string)("x") : v,
    );
    expect(textes).not.toMatch(/ \?|« | »/);
  });

  it("N7 : titre du compte bancaire en gras dans le nouvel espace seulement", () => {
    const rendre = (corps18: boolean) =>
      renderToStaticMarkup(
        <MonCompteBancaire
          id="i1"
          jeton="j1"
          corps18={corps18}
          vue={{ etat: "normal", fin4: "0143", demandeId: null }}
        />,
      );
    expect(rendre(true)).toContain("font-extrabold");
    expect(rendre(false)).toContain('class="font-display text-[24px]"');
    // La carte de l'e-mail est partagée avec l'espace actuel : la graisse vient du cadre V10.
    expect(lire("CadreV10.tsx")).toContain("[&_#email-titre]:font-extrabold");
  });
});
