// DS-14 : le menu de la maquette n'existe QUE si le V10 ET l'interrupteur « Pour moi » sont allumés.
// Table de vérité, adresses inchangées, jamais plus de cinq entrées, barre du bas, interrupteur éteint = main.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ commissions: true, challenges: false, carte: true, fiches: true }));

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
vi.mock("../../actions-deconnexion", () => ({
  seDeconnecterAction: Object.assign(
    vi.fn(async () => {}),
    { $$FORM_ACTION: () => ({ action: "/__se-deconnecter" }) },
  ),
}));

import { CadreV10 } from "../CadreV10";
import type { Onglet } from "../../textes-espace";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const JETON = "jeton-valide";
const BASE = `/apporteur/dossier/${ID}/${JETON}`;

function cadre(actif: Onglet = "accueil", extra: object = {}): string {
  return renderToStaticMarkup(
    <CadreV10 actif={actif} base={BASE} id={ID} jeton={JETON} prenom="Camille" titre="T" {...extra}>
      <p>Contenu</p>
    </CadreV10>,
  );
}
const aside = (html: string) => /<aside[\s\S]*?<\/aside>/.exec(html)?.[0] ?? "";
const barre = (html: string) =>
  /<nav aria-label="Navigation de l&#x27;espace" class="bg-mocha[\s\S]*?<\/nav>/.exec(html)?.[0] ??
  "";
const entete = (html: string) => /<header[\s\S]*?<\/header>/.exec(html)?.[0] ?? "";

beforeEach(() => {
  Object.assign(h, { commissions: true, challenges: false, carte: true, fiches: true });
});
afterEach(() => vi.unstubAllEnvs());

function regler(v10: boolean, pourMoi: boolean) {
  vi.stubEnv("APPORTEUR_ESPACE_V10_ENABLED", v10 ? "true" : "");
  vi.stubEnv("APPORTEUR_ESPACE_V10_PILOTES", "");
  vi.stubEnv("APPORTEUR_POUR_MOI_ENABLED", pourMoi ? "true" : "");
}

describe("menu de la maquette : table de vérité des deux interrupteurs", () => {
  for (const [v10, pourMoi, maquette] of [
    [false, false, false],
    [true, false, false],
    [false, true, false],
    [true, true, true],
  ] as const)
    it(`V10=${v10} pourMoi=${pourMoi} → menu maquette ${maquette}`, () => {
      regler(v10, pourMoi);
      const colonne = aside(cadre());
      expect(colonne.includes("Pour moi")).toBe(maquette);
      expect(colonne.includes("Pour mes clients")).toBe(maquette);
      expect(colonne.includes(`href="${BASE}/pour-moi"`)).toBe(maquette);
      // Sentinelle : éteint, les entrées sont celles d'avant (Mes supports, Ma page web).
      expect(colonne.includes("Mes supports")).toBe(!maquette);
      expect(colonne.includes("Ma page web")).toBe(!maquette);
    });

  it("un apporteur pilote voit le menu maquette interrupteur général éteint", () => {
    vi.stubEnv("APPORTEUR_ESPACE_V10_ENABLED", "");
    vi.stubEnv("APPORTEUR_ESPACE_V10_PILOTES", `autre, ${ID}`);
    vi.stubEnv("APPORTEUR_POUR_MOI_ENABLED", "true");
    expect(aside(cadre())).toContain("Pour moi");
  });
});

describe("menu de la maquette allumé", () => {
  beforeEach(() => regler(true, true));

  it("ordinateur : deux groupes, cinq entrées, puis Mon compte, Aide, Se déconnecter", () => {
    const colonne = aside(cadre());
    const ordre = [
      "Mon travail",
      "Accueil",
      "Mes entreprises",
      "Mes commissions",
      "Mes ressources",
      "Pour mes clients",
      "Pour moi",
      "Mon compte",
      "Aide",
      "Se déconnecter",
    ];
    let pos = -1;
    for (const t of ordre) {
      const i = colonne.indexOf(t, pos + 1);
      expect(i, t).toBeGreaterThan(pos);
      pos = i;
    }
    const liens = [...colonne.matchAll(/<a href="([^"]*)"/g)].map((m) => m[1]!);
    expect(liens).toContain(`${BASE}/supports`);
    expect(liens).toContain(`${BASE}/pour-moi`);
    expect(liens).toContain(`${BASE}/documents`);
    expect(liens).toContain(`${BASE}/aide`);
    const menu = liens.filter((l) => !l.endsWith("#declarer"));
    expect(menu.length).toBe(7); // 5 entrées + Mon compte + Aide
  });

  it("jamais plus de cinq entrées dans le menu principal, quels que soient les autres interrupteurs", () => {
    for (const commissions of [false, true])
      for (const carte of [false, true])
        for (const fiches of [false, true]) {
          Object.assign(h, { commissions, carte, fiches });
          const colonne = aside(cadre());
          const principal = colonne.slice(
            colonne.indexOf("Mon travail"),
            colonne.indexOf('<a href="' + BASE + '/documents"'),
          );
          expect((principal.match(/<a /g) ?? []).length).toBeLessThanOrEqual(5);
        }
  });

  it("« Ma page web » n'est plus une entrée : Pour moi y mène ; l'adresse /ma-page allume Pour moi", () => {
    const colonne = aside(cadre("mapage"));
    expect(colonne).not.toContain(`href="${BASE}/ma-page"`);
    expect(colonne).toMatch(/aria-current="page"[^>]*>(?:(?!<\/a>)[\s\S])*Pour moi/);
  });

  it("l'entrée active : stats → Mes commissions, documents → Mon compte, aide → Aide, supports → Pour mes clients", () => {
    const actifs: Array<[Onglet, string]> = [
      ["stats", "Mes commissions"],
      ["documents", "Mon compte"],
      ["aide", "Aide"],
      ["supports", "Pour mes clients"],
    ];
    for (const [onglet, libelle] of actifs) {
      const colonne = aside(cadre(onglet));
      expect(colonne.match(/aria-current="page"/g)?.length, onglet).toBe(1);
      expect(colonne, onglet).toMatch(
        new RegExp(`aria-current="page"[^>]*>(?:(?!</a>)[\\s\\S])*${libelle}`),
      );
    }
  });

  it("téléphone : barre du bas Accueil · Entreprises · Clients · Commissions · Moi, 14 px, sans chevauchement", () => {
    const bas = barre(cadre());
    expect((bas.match(/<a /g) ?? []).length).toBe(5);
    const textes = [...bas.matchAll(/<span class="text-center[^>]*>([^<]*)<\/span>/g)].map(
      (m) => m[1],
    );
    expect(textes).toEqual(["Accueil", "Entreprises", "Clients", "Commissions", "Moi"]);
    expect(bas).toContain("0.875rem");
    expect(bas).toContain("env(safe-area-inset-bottom)");
    expect(bas).toContain(`href="${BASE}/pour-moi"`);
    // Colonnes dimensionnées par le contenu : aucune largeur fixe de 72 px qui couperait « Commissions ».
    expect(bas).not.toMatch(/w-\[?72px/);
    // « Moi » = les initiales.
    expect(bas).toContain(">C<");
  });

  it("téléphone : l'en-tête porte Aide et les initiales (Mon compte), pas d'icône Ma page web", () => {
    const e = entete(cadre());
    expect(e).toContain(`href="${BASE}/aide"`);
    expect(e).toContain(">Aide<");
    expect(e).toContain(`href="${BASE}/documents"`);
    expect(e).not.toContain("/ma-page");
  });

  it("vue administrateur : mêmes entrées sous contexte.base, aucun formulaire", () => {
    const html = cadre("accueil", {
      contexte: { mode: "console", id: ID, base: "/fr/console/apporteurs/x/espace" },
    });
    expect(aside(html)).toContain('href="/fr/console/apporteurs/x/espace/pour-moi"');
    expect(html).not.toContain("<form");
  });

  it("aucun texte interdit dans le menu", () => {
    const html = cadre();
    expect(html).not.toMatch(/!|il vous reste|Axion-IA(?!\.com)|bravo|indépendant/i);
    expect(html).not.toMatch(/challenge/i);
  });
});
