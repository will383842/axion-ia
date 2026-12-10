// DS-14 : l'écran « Pour moi » (E-18). Rendu serveur, deux modes, états de « Ma page web », interrupteurs.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ kit: false }));

vi.mock("@/features/apporteurs-reseau/interrupteur-mes-commissions", () => ({
  mesCommissionsActive: () => true,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-espace", () => ({
  challengesEspaceActifs: () => false,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-carte-visite", () => ({
  carteVisiteActive: () => true,
}));
vi.mock("@/features/apporteurs-reseau/supports/interrupteur", () => ({
  supportsFichesActifs: () => true,
}));
vi.mock("@/features/apporteurs-reseau/supports/interrupteur-kit-reseaux", () => ({
  kitReseauxActif: () => h.kit,
}));
vi.mock("@/features/apporteurs-reseau/supports/catalogue", async (importOriginal) => {
  const reel =
    await importOriginal<typeof import("@/features/apporteurs-reseau/supports/catalogue")>();
  // S11 et S17 sont validées par Will une à une : ici, les deux fiches « Pour moi » sont affichables.
  return {
    ...reel,
    fichesAffichables: () => reel.CATALOGUE_FICHES.filter((f) => f.audience === "apporteur"),
  };
});
vi.mock("../../actions-deconnexion", () => ({
  seDeconnecterAction: Object.assign(
    vi.fn(async () => {}),
    { $$FORM_ACTION: () => ({ action: "/__se-deconnecter" }) },
  ),
}));

import { VuePourMoiV10 } from "../VuePourMoiV10";
import { etatMaPageWeb, SOUS_TITRE_MA_PAGE_WEB } from "../pour-moi/lecture-ma-page-web";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const JETON = "jeton-valide";
const BASE = `/apporteur/dossier/${ID}/${JETON}`;
const dossier = { id: ID, prenom: "Camille", nom: "Durand" } as never;

function vue(extra: Partial<Parameters<typeof VuePourMoiV10>[0]> = {}): string {
  return renderToStaticMarkup(
    VuePourMoiV10({
      dossier,
      contexte: { mode: "apporteur", id: ID, jeton: JETON, base: BASE },
      etatPage: "a_remplir",
      ...extra,
    }),
  );
}

beforeEach(() => {
  h.kit = false;
  vi.stubEnv("APPORTEUR_ESPACE_V10_ENABLED", "true");
  vi.stubEnv("APPORTEUR_POUR_MOI_ENABLED", "true");
});
afterEach(() => vi.unstubAllEnvs());

describe("Pour moi : contenu", () => {
  it("carte d'identité, tuile Ma page web (adresse inchangée), Me former, Mon compte, Aide", () => {
    const html = vue();
    expect(html).toContain("Camille");
    expect(html).toContain("Ma page web");
    expect(html).toContain(SOUS_TITRE_MA_PAGE_WEB);
    expect(html).toContain(`href="${BASE}/ma-page"`);
    expect(html).toContain("Me former");
    expect(html).toContain(`href="${BASE}/supports/fiche/aide-memoire/pdf"`);
    expect(html).toContain(`href="${BASE}/supports/fiche/paiement/pdf"`);
    expect(html).toContain(`href="${BASE}/guide"`);
    expect(html).toContain(`href="${BASE}/documents"`);
    expect(html).toContain(`href="${BASE}/aide"`);
    expect(html).toContain("Se déconnecter");
  });

  it("Mes réseaux : le kit si son interrupteur est allumé, sinon Mes outils en ligne", () => {
    expect(vue()).toContain(`href="${BASE}/outils"`);
    expect(vue()).not.toContain("/supports/kit-reseaux");
    h.kit = true;
    expect(vue()).toContain(`href="${BASE}/supports/kit-reseaux"`);
  });

  it("publications, médias et avis : absents (leurs interrupteurs n'existent pas encore)", () => {
    const html = vue();
    expect(html).not.toMatch(/publications|médias|avis/i);
  });

  it("anneau absent, jamais « 0 sur 9 », aucune étape décomptée", () => {
    const html = vue();
    expect(html).not.toMatch(/\d+ sur \d+|étapes?\b/i);
    expect(html).not.toContain("Bien démarrer");
  });

  it("aucun texte ne promet une validation par l'apporteur ; aucun texte interdit", () => {
    for (const etat of [
      "a_remplir",
      "agents_preparent",
      "validation_axion",
      "en_ligne",
      "retiree",
    ] as const) {
      const html = vue({ etatPage: etat });
      expect(html, etat).not.toMatch(/vous validez|valider votre page|à valider|validez/i);
      expect(html, etat).not.toMatch(
        /!|il vous reste|Axion-IA(?!\.com)|bravo|indépendant|classement/i,
      );
    }
  });

  it("vue administrateur : lecture seule, aucun formulaire, liens sous contexte.base", () => {
    const html = vue({
      contexte: { mode: "console", id: ID, base: "/fr/console/apporteurs/x/espace" },
    });
    expect(html).not.toContain("<form");
    expect(html).toContain('href="/fr/console/apporteurs/x/espace/ma-page"');
    expect(html).not.toContain(JETON);
  });
});

describe("Pour moi : les cinq états de « Ma page web » (0e)", () => {
  const attendu: Array<[string, string]> = [
    ["a_remplir", "À remplir"],
    ["agents_preparent", "Nos agents préparent votre page"],
    ["validation_axion", "En cours de validation par Axion-IA.com"],
    ["en_ligne", "En ligne"],
    ["retiree", "Retirée"],
  ];
  for (const [etat, phrase] of attendu)
    it(`${etat} → « ${phrase} »`, () => {
      const html = vue({ etatPage: etat as never });
      expect(html).toContain(phrase);
      // Jamais de couleur seule : l'état est écrit.
      expect(html).toContain(`data-etat="${etat}"`);
    });

  it("la lecture locale range les états actuels dans ces cinq états", () => {
    expect(etatMaPageWeb("aucune")).toBe("a_remplir");
    expect(etatMaPageWeb("brouillon")).toBe("a_remplir");
    expect(etatMaPageWeb("photo_a_refaire")).toBe("a_remplir");
    expect(etatMaPageWeb("preparation")).toBe("agents_preparent");
    expect(etatMaPageWeb("apercu_pret")).toBe("agents_preparent");
    expect(etatMaPageWeb("en_relecture")).toBe("validation_axion");
    expect(etatMaPageWeb("en_ligne")).toBe("en_ligne");
    expect(etatMaPageWeb("retiree")).toBe("retiree");
  });
});
