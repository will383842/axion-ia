import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/actions/content-gen/pilotage-explorees", () => ({
  arreterEssaiExplorees: vi.fn(),
  demarrerEssaiExplorees: vi.fn(),
  ecarterExploree: vi.fn(),
  fusionnerExploree: vi.fn(),
  marquerExploreeEnrichie: vi.fn(),
  reecrireExploree: vi.fn(),
}));

vi.mock("@/server/actions/content-gen/pilotage-decider", () => ({
  validerPropositionSeo: vi.fn(),
  refuserPropositionSeo: vi.fn(),
  annulerEnMesureSeo: vi.fn(),
}));

import type { EssaiVu } from "@/server/seo-pilotage/explorees/lecture";
import { mesurerEssai } from "@/server/seo-pilotage/explorees/mesure";
import { calendrierEssai, type ArticleEssai } from "@/server/seo-pilotage/explorees/modele";
import { article, essai, jours } from "@/server/seo-pilotage/explorees/__tests__/essai-fabrique";
import { ArticlesExplores, type DonneesExplorees } from "../_v2/ArticlesExplores";

const cible = { articleId: "c", chemin: "/fr/blog/arrivee", titre: "Arrivée" };
const vu = (articles: ArticleEssai[], quand = jours(2), o = {}): EssaiVu => {
  const e = essai(articles, o);
  return {
    essai: e,
    calendrier: calendrierEssai(e, quand),
    resultat: mesurerEssai(e, { lignes: [], derniere: quand }, new Map(), [], quand),
  };
};
const rendre = (d: Partial<DonneesExplorees>, autorise = true) =>
  renderToStaticMarkup(
    <ArticlesExplores
      donnees={{
        essai: "aucun",
        releve: "a-calculer",
        redirectionsActives: true,
        iaActive: true,
        ...d,
      }}
      autorise={autorise}
      adminPrefix="adm"
      lienCalcul="?releve=explorees"
    />,
  );
const theme = (id: string, enrichir: number, fusionner = 0) => ({
  id,
  nom: `Thème ${id}`,
  concernes: enrichir + fusionner,
  enrichir,
  fusionner,
  laisser: 0,
});
const releve = (themes: ReturnType<typeof theme>[]) => ({
  themes,
  articles: [],
  sansTheme: 2,
  inspectionsDepuis: "2026-09-01",
});
const trio = [
  article("a"),
  article("f", { action: "fusionner", cible }),
  article("t", { groupe: "temoin" }),
];

describe("ArticlesExplores", () => {
  it("avant : le calcul attend un clic, aucun bouton", () => {
    const h = rendre({});
    expect(h).toContain("Calculer le relevé");
    expect(h).not.toContain("<summary");
  });
  it("tableau : thème conseillé en premier, avertit sous 20 articles à enrichir", () => {
    const h = rendre({ releve: releve([theme("x", 25), theme("y", 3), theme("z", 1)]) });
    expect(h.match(/Conseillé/g)).toHaveLength(1);
    expect(h.match(/on pourra constater, pas conclure/g)).toHaveLength(1);
    // Thème « z » : un seul article à traiter, pas d'essai possible.
    expect(h.match(/name="themeId"/g)).toHaveLength(2);
    expect(h).toContain("2 article(s) sans thème");
  });
  it("illisible n'est ni un zéro, ni « aucun essai »", () => {
    expect(rendre({ releve: null })).toContain("ce n&#x27;est pas un zéro");
    const h = rendre({ essai: null, releve: releve([theme("x", 25)]) });
    expect(h).toContain("indisponible");
    expect(h).not.toContain("themeId");
    expect(rendre({ releve: { ...releve([]), inspectionsDepuis: null } })).toContain(
      "aucune inspection Google",
    );
  });
  it("en cours : un témoin n'a aucun bouton, un article traité a les siens", () => {
    const h = rendre({ essai: vu(trio) });
    expect(h).not.toContain('value="t"');
    expect(h).toContain("/fr/adm/content-gen/publications/a/edit");
    for (const t of [
      "C&#x27;est enrichi",
      "(payant)",
      "Fusionner",
      "Écarter",
      "Arrêter l&#x27;essai",
    ])
      expect(h).toContain(t);
    expect(h).toContain('href="/fr/blog/f"');
    expect(h).toContain('href="/fr/blog/arrivee"');
    // La cible n'est jamais envoyée par le formulaire.
    expect(h).not.toContain('name="cible"');
    expect(h).not.toContain("Calculer le relevé");
  });
  it("redirections éteintes : pas de bouton « Fusionner », et c'est dit ; IA éteinte : pas de bouton", () => {
    const h = rendre({ essai: vu(trio), redirectionsActives: false, iaActive: false });
    expect(h).not.toContain("Oui, fusionner");
    expect(h).toContain("l&#x27;interrupteur des redirections est éteint");
    expect(h).not.toContain("payant");
  });
  it("éditeur, 14 jours passés ou essai arrêté : aucun geste", () => {
    const l = [article("a", { fait: "enrichi" }), ...trio.slice(1)];
    expect(rendre({ essai: vu(l) }, false)).not.toContain("<summary");
    const fini = rendre({ essai: vu(l, jours(15)) });
    expect(fini).not.toContain("articleId");
    expect(fini).toContain("Arrêter l&#x27;essai");
    const arrete = rendre({ essai: vu(l, jours(2), { arreteLe: jours(1).toISOString() }) });
    expect(arrete).not.toContain("<summary");
    // Terminé ou arrêté : un nouvel essai peut se préparer.
    expect(arrete).toContain("Calculer le relevé");
  });
  it("résultat figé : la date est dite ; calculé à l'instant : rien n'est annoncé", () => {
    const v = vu([article("a", { fait: "enrichi" })], jours(40));
    expect(rendre({ essai: v })).not.toContain("figé");
    const h = rendre({ essai: { ...v, resultat: { ...v.resultat, figeLe: jours(36) } } });
    expect(h).toContain("Résultat figé le");
  });
  it("mesuré : effectifs, verdict, limite de l'essai, écartés à part", () => {
    const l = [
      article("a", { fait: "enrichi" }),
      article("b", { fait: "ecarte" }),
      article("t", { groupe: "temoin" }),
    ];
    const h = rendre({ essai: vu(l, jours(30)) });
    expect(h).toContain("Résultat provisoire");
    expect(h).toContain("Trop peu d&#x27;articles");
    expect(h).toContain("1 écarté(s)");
    expect(h).toContain("grands effets");
    expect(h).toContain("Ne pas y toucher avant le");
    // Mesure finie : plus de consigne avec une date passée.
    const fini = rendre({ essai: vu(l, jours(40)) });
    expect(fini).toContain("Résultat définitif");
    expect(fini).not.toContain("Ne pas y toucher");
    expect(fini).toContain("ils peuvent être modifiés");
  });
});

describe("ArticlesExplores : fusion déjà annulée", () => {
  const annulee = () => article("f", { action: "fusionner", cible, fusionAnnulee: true });
  it("aucun bouton « Fusionner » qui serait refusé à coup sûr, et l'écran dit pourquoi", () => {
    const h = rendre({ essai: vu([annulee(), article("t", { groupe: "temoin" })]) });
    expect(h).not.toContain("Oui, fusionner");
    expect(h).toContain("Fusion déjà annulée pour cette adresse");
    // « Écarter » reste le moyen de décider l'article.
    expect(h).toContain("Écarter");
  });
});
