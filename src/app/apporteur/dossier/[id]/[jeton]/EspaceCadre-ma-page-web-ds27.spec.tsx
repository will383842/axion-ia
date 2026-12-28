// LOT DS-27 : « Ma page web » est une entrée à part du menu, juste après « Accueil », vers l'adresse existante
// /ma-page (aucune route neuve). Ancien cadre ET cadre V10. Décision du fondateur du 10/12 (« fais selon tes
// recommandations »). Rendu serveur, sans navigateur ; le non-chevauchement à 360/390 px est dans
// tests/e2e/apporteurs-ui/24-ma-page-web-menu.spec.ts.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ commissions: true, challenges: false, carte: false, fiches: true }));

vi.mock("@/features/apporteurs-reseau/interrupteur-mes-commissions", () => ({
  mesCommissionsActive: () => h.commissions,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-espace", () => ({
  challengesEspaceActifs: () => h.challenges,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-carte-visite", () => ({
  carteVisiteActive: () => h.carte,
}));
vi.mock("@/features/apporteurs-reseau/supports/interrupteur", () => ({
  supportsFichesActifs: () => h.fiches,
}));
vi.mock("./actions-deconnexion", () => ({
  seDeconnecterAction: Object.assign(
    vi.fn(async () => {}),
    { $$FORM_ACTION: () => ({ action: "/__se-deconnecter" }) },
  ),
}));

import { EspaceCadre, ongletsVisibles } from "./EspaceCadre";
import { CadreV10 } from "./_v10/CadreV10";
import type { Onglet } from "./textes-espace";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const JETON = "jeton-valide";
const BASE = `/apporteur/dossier/${ID}/${JETON}`;
const HREF = `${BASE}/ma-page`;

const ancien = (actif: Onglet = "accueil"): string =>
  renderToStaticMarkup(
    <EspaceCadre actif={actif} base={BASE} id={ID} jeton={JETON} prenom="Lea" titre="Titre">
      <p>corps</p>
    </EspaceCadre>,
  );
const v10 = (actif: Onglet = "accueil"): string =>
  renderToStaticMarkup(
    <CadreV10 actif={actif} base={BASE} id={ID} jeton={JETON} prenom="Lea" titre="Titre">
      <p>corps</p>
    </CadreV10>,
  );

const LES_DEUX: [string, (a?: Onglet) => string][] = [
  ["ancien cadre", ancien],
  ["cadre V10", v10],
];

/** Les liens de la navigation latérale, dans l'ordre : [libellé, href, actif]. */
function liensLateraux(html: string): [string, string, boolean][] {
  const bloc = /<aside[\s\S]*?<\/aside>/.exec(html)?.[0] as string;
  return [...bloc.matchAll(/<a ([^>]*)>([\s\S]*?)<\/a>/g)]
    .filter((m) => /href="[^"]*(?:dossier\/[^"]+)"/.test(m[1] ?? ""))
    .map((m) => [
      (m[2] ?? "")
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim(),
      /href="([^"]*)"/.exec(m[1] ?? "")?.[1] ?? "",
      /aria-current="page"/.test(m[1] ?? ""),
    ]);
}

beforeEach(() => {
  h.commissions = true;
  h.challenges = false;
  h.carte = false;
  h.fiches = true;
});

describe.each(LES_DEUX)("DS-27 « Ma page web » : %s", (nom, rendre) => {
  it("présence et rang : juste après « Accueil », avant « Mes entreprises »", () => {
    expect(ongletsVisibles().slice(0, 3)).toEqual(["accueil", "mapage", "entreprises"]);
    const libelles = liensLateraux(rendre()).map(([l]) => l);
    // (le cadre V10 porte avant la liste le bouton « Déclarer une entreprise » : on compare les rangs entre eux)
    const accueil = libelles.indexOf("Accueil");
    expect(accueil).toBeGreaterThanOrEqual(0);
    expect(libelles.indexOf("Ma page web")).toBe(accueil + 1);
    expect(libelles.indexOf("Mes entreprises")).toBe(accueil + 2);
  });

  it("le lien porte le bon id et le bon jeton, vers l'adresse existante ma-page", () => {
    const l = liensLateraux(rendre()).find(([x]) => x === "Ma page web");
    expect(l?.[1]).toBe(HREF);
    expect(HREF).toContain(ID);
    expect(HREF).toContain(JETON);
  });

  it.each(["/ma-page", "/ma-page/apercu", "/ma-page/corriger", "/ma-page/retirer"])(
    "état actif sur %s (onglet mapage) : « Ma page web » seule est active",
    () => {
      const actifs = liensLateraux(rendre("mapage")).filter(([, , a]) => a);
      expect(actifs.map(([l]) => l)).toEqual(["Ma page web"]);
    },
  );

  it("« Ma page web » n'est pas active ailleurs ; « Mon compte » ne l'allume plus pour ma-page", () => {
    for (const o of ["accueil", "entreprises", "documents", "commissions"] as Onglet[]) {
      const actifs = liensLateraux(rendre(o)).filter(([, , a]) => a);
      expect(actifs.map(([l]) => l)).not.toContain("Ma page web");
    }
    expect(
      liensLateraux(rendre("mapage")).filter(([l, , a]) => a && l === "Mon compte"),
    ).toHaveLength(0);
  });

  it("téléphone : la barre du bas n'a pas « Ma page web » (dans la feuille « Plus »), l'en-tête la porte", () => {
    const html = rendre();
    const bas =
      /<nav aria-label="Navigation de l&#x27;espace" class="bg-(?:mocha|paper)[\s\S]*?<\/nav>/.exec(
        html,
      )?.[0] as string;
    const casesBarre = bas.replace(/<(dialog|details)[\s\S]*$/, "");
    // Ancien cadre : 4 liens. V10 : 3 liens (Accueil, Entreprises, Commissions) + le bouton « Plus » = 4 cases à 18 px.
    const v10 = nom === "cadre V10";
    expect((casesBarre.match(/<a /g) ?? []).length).toBe(v10 ? 3 : 4);
    // Lot 2-G : le HTML du serveur porte « Plus » en <details> (il s'ouvre sans JavaScript).
    if (v10) expect(bas).toContain(">Plus</span>");
    expect(casesBarre).not.toContain("Ma page web");
    const entete = /<header[\s\S]*?<\/header>/.exec(html)?.[0] as string;
    expect(entete).toContain(`href="${HREF}"`);
    expect(entete).toContain('aria-label="Ma page web"');
  });

  it("téléphone : l'entrée de l'en-tête est active sur ma-page", () => {
    const entete = /<header[\s\S]*?<\/header>/.exec(rendre("mapage"))?.[0] as string;
    expect(entete).toMatch(
      /<a [^>]*aria-current="page"[^>]*aria-label="Ma page web"|<a [^>]*aria-label="Ma page web"[^>]*aria-current="page"/,
    );
  });

  it("aucun « ! » ni « Axion-IA » sans « .com » dans le texte de l'entrée", () => {
    const t = rendre().replace(/<[^>]+>/g, " ");
    expect(t).not.toContain("!");
    expect(t.replace(/Axion-IA\.com/g, "")).not.toContain("Axion-IA");
  });

  it("interrupteur des fiches éteint : le menu d'avant, sans l'entrée DS-27 juste après « Accueil »", () => {
    h.fiches = false;
    const html = rendre();
    // Lot 1 : l'ancienne entrée « Ma page » se lit désormais « Ma page web », à sa place d'avant (après « Entreprises »).
    const liens = liensLateraux(html).map(([l]) => l);
    expect(liens.indexOf("Ma page web")).toBeGreaterThan(liens.indexOf("Entreprises"));
    expect(liens.filter((l) => l === "Ma page web")).toHaveLength(1);
  });
});

describe("DS-27 : ancien cadre, texte de la barre latérale à 18 px", () => {
  it("les entrées de l'aside, « Ma page web » comprise, sont à 18 px", () => {
    const aside = /<aside[\s\S]*?<\/aside>/.exec(ancien())?.[0] as string;
    const lien = new RegExp(`<a href="${HREF}"[^>]*class="([^"]*)"`).exec(aside)?.[1] ?? "";
    expect(lien).toContain("text-[18px]");
  });
});

describe("DS-27 : la vue administrateur (console) garde son menu sans jeton", () => {
  it("lien sous contexte.base, aucun jeton", () => {
    const html = renderToStaticMarkup(
      <EspaceCadre
        actif="accueil"
        base="/fr/console/apporteurs/x/espace"
        id={ID}
        prenom="Lea"
        titre="Titre"
        contexte={{ mode: "console", id: ID, base: "/fr/console/apporteurs/x/espace" }}
      >
        <p>corps</p>
      </EspaceCadre>,
    );
    expect(html).toContain('href="/fr/console/apporteurs/x/espace/ma-page"');
    expect(html).not.toContain(JETON);
  });
});
