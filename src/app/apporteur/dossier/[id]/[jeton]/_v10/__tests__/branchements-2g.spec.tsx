/** Lot 2-G : les réglages facultatifs sont BRANCHÉS par les écrans du nouvel espace, pas seulement acceptés par les composants. */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../../actions-deconnexion", () => ({
  seDeconnecterAction: Object.assign(
    vi.fn(async () => {}),
    { $$FORM_ACTION: () => ({ action: "/__x" }) },
  ),
}));

import type { ContexteEspace } from "../../_vues/contexte";
import { CadreV10 } from "../CadreV10";
import { AxeMois } from "../graphiques/AireMois";
import { Anneau } from "../graphiques/Anneau";
import { VueMesCommissionsV10 } from "../VueMesCommissionsV10";
import { ID, JETON, JEU_MIXTE } from "./commissions-jeux";

const lire = (f: string) => readFileSync(join(__dirname, "..", f), "utf8");

describe("lot 2-G : branchements", () => {
  it.each([
    ["entreprises/FeuilleDeclaration.tsx", /<Feuille [^>]*piege=\{<PiegeFeuille \/>\}/],
    ["entreprises/FeuilleDeclaration.tsx", /cloneElement\(formulaire, \{ sansTitre: true \}\)/],
    ["photo/FeuillePhoto.tsx", /piege=\{<PiegeFeuille \/>\}/],
    ["VueAideV10.tsx", /cloneElement\(formulaire, \{ corps18: true \}\)/],
    ["VueAccueilV10.tsx", /<BlocPourDemarrer [^>]*\bv10\b/],
    ["VueAccueilV10.tsx", /<DepotPiece\s+corps18\b/],
    ["VueAccueilV10.tsx", /<MonCompteBancaire\s+corps18\b/],
    ["VueMonCompteV10.tsx", /<DepotPiece\s+corps18\b/],
    // Toujours en 18 px : le bloc au style B ne sert que le nouvel espace.
    ["VueMonCompteV10.tsx", /<MonCompteBancaireB\b/],
    ["VueDemandesV10.tsx", /<BoutonRappel\s+corps18\b/],
    ["VueDemandesV10.tsx", /space-y-1 text-\[18px\] \[overflow-wrap:anywhere\]/],
    ["accueil/PourMesClientsCarte.tsx", /flex-wrap/],
    ["supports/CarteSupport.tsx", /\[overflow-wrap:anywhere\]/],
    ["graphiques/Entonnoir.tsx", /\bgrid-cols-2\b/],
    ["CadreBase.tsx", /data-cadre-v10=""/],
    ["CadreBase.tsx", /\[\.\.\.horsBarre, "aide"\]/],
    ["CadreBase.tsx", /sansAide && actif === "aide" \? o === "aide" : o === actifMenu/],
  ])("%s : %s", (fichier, motif) => {
    expect(lire(fichier)).toMatch(motif);
  });

  it("anneau : un montant de plus de quatre chiffres passe sous le dessin", () => {
    const h = (centre: string) =>
      renderToStaticMarkup(
        <Anneau
          id="a"
          titre="t"
          centre={centre}
          centreLibelle="HT"
          segments={[{ libelle: "a", valeur: 1, texte: "1", couleur: 1 }] as never}
        />,
      );
    expect(h("24,00 €")).toContain("absolute inset-0");
    // 7-B1 (N1) : dès 999,99 €, le texte est plus large que le trou.
    expect(h("999,99 €")).not.toMatch(/data-centre="" class="[^"]*absolute inset-0/);
    expect(h("2 155,56 €")).not.toMatch(/data-centre="" class="[^"]*absolute inset-0/);
    expect(h("1 234 567,89 €")).not.toMatch(/data-centre="" class="[^"]*absolute inset-0/);
  });

  it("axe des mois : chaque mois est sous sa barre", () => {
    const mois = ["o", "n", "d"].map((c) => ({
      cle: c,
      lettre: c,
      libelle: c,
      valeur: 1,
      texte: c,
    }));
    const h = renderToStaticMarkup(
      <AxeMois mois={mois as never} xs={[320 / 6, 160, (320 * 5) / 6]} />,
    );
    expect(h.match(/translateX\(-50%\)/g)).toHaveLength(3);
    const seul = renderToStaticMarkup(<AxeMois mois={mois.slice(0, 1) as never} xs={[160]} />);
    expect(seul).toContain("left:50%");
    const bords = renderToStaticMarkup(<AxeMois mois={mois as never} xs={[14, 160, 306]} />);
    expect(bords).toContain("left:0");
    expect(bords).toContain("right:0");
  });

  it("« Mon activité » : les deux séries de chiffres se coupent au lieu de déborder", () => {
    expect(
      lire("VueActiviteV10.tsx").match(/<b className="[^"]*\[overflow-wrap:anywhere\]/g),
    ).toHaveLength(2);
  });
});

describe("lot 2-G : page « Aide », une seule rubrique allumée", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("« Mes documents » n'est jamais dit « page actuelle », l'en-tête et les menus disent « Aide »", () => {
    vi.stubEnv("APPORTEUR_SUPPORTS_FICHES_ENABLED", "true");
    const base = `/apporteur/dossier/${ID}/${JETON}`;
    const h = renderToStaticMarkup(
      <CadreV10 actif="aide" base={base} id={ID} jeton={JETON} prenom="Marie" titre="Aide">
        <p>x</p>
      </CadreV10>,
    );
    const actuels = (h.match(/<a [^>]*>/g) ?? []).filter((a) => a.includes('aria-current="page"'));
    // Panneau de l'ordinateur, en-tête du téléphone, sous-onglet, feuille « Plus ».
    expect(actuels).toHaveLength(4);
    for (const a of actuels) expect(a).toContain(`href="${base}/aide"`);
  });
});

describe("lot 2-G : longue liste de commissions", () => {
  const ctx: ContexteEspace = {
    mode: "apporteur",
    id: ID,
    jeton: JETON,
    base: `/apporteur/dossier/${ID}/${JETON}`,
  };
  const e0 = JEU_MIXTE.entreprises.find((e) => e.commissions.some((c) => c.etat === "facturee"))!;
  const c0 = e0.commissions.find((c) => c.etat === "facturee")!;
  const jour = (n: number) => new Date(Date.UTC(2026, 10, 1 + n));
  const e = (nom: string, le: Date, c: object) => ({
    ...e0,
    cle: nom,
    denomination: nom,
    presenteeLe: le,
    commissions: [{ ...c0, cle: nom, ...c }],
  });
  const due = { etat: "due", numeroFacture: null, factureLe: null };
  const rendre = (entreprises: unknown[]) =>
    renderToStaticMarkup(
      <VueMesCommissionsV10
        dossier={{ id: ID, prenom: "Marie" }}
        contexte={ctx}
        vue={
          {
            ...JEU_MIXTE,
            horsEntreprise: [],
            virements: [],
            entreprises,
          } as unknown as typeof JEU_MIXTE
        }
        releves={[]}
        sousContrat
      />,
    );
  const REPLI = /<details class="mt-3"/;

  it.each([
    ["une facture bientôt versée", { factureLe: jour(-60) }],
    ["un montant à déduire", { ...due, etat: "reprise_a_deduire", montantCents: -20_000 }],
  ])("au-delà de 20 : le reste est replié, jamais %s", (_, c) => {
    const h = rendre([
      ...Array.from({ length: 24 }, (_, i) => e(`Recente-${i}`, jour(i), due)),
      e("Ancienne-a-voir", jour(-90), c),
    ]);
    const coupe = h.search(REPLI);
    expect(coupe).toBeGreaterThan(0);
    expect(h.slice(coupe)).toContain("(5)");
    expect(h.indexOf("Ancienne-a-voir")).toBeLessThan(coupe);
    for (let i = 0; i < 24; i++) expect(h).toContain(`Recente-${i}<`);
  });

  it("plus de 20 factures à verser : toutes montrées, le nombre replié est juste", () => {
    const factures = Array.from({ length: 25 }, (_, i) =>
      e(`Facture-${i}`, jour(i), { factureLe: jour(i) }),
    );
    expect(rendre(factures)).not.toMatch(REPLI);
    const h = rendre([...factures, ...[0, 1, 2].map((i) => e(`Due-${i}`, jour(40 + i), due))]);
    const coupe = h.search(REPLI);
    expect(h.slice(coupe)).toContain("(3)");
    for (let i = 0; i < 25; i++) expect(h.indexOf(`Facture-${i}<`)).toBeLessThan(coupe);
  });
});
