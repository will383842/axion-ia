// « Ma page » v2 : rendu serveur (Prisma et interrupteur simulés).
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const h = vi.hoisted(() => ({
  dossier: null as Record<string, unknown> | null,
  vue: {} as Record<string, unknown>,
  vueV2: {} as Record<string, unknown>,
  actif: false,
}));

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  useParams: () => ({}),
  useRouter: () => ({ refresh: () => undefined }),
  usePathname: () => "/",
  redirect: vi.fn(),
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: vi.fn(async () => h.dossier),
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-ma-page-v2", () => ({
  maPageV2Active: vi.fn(async () => h.actif),
}));
vi.mock("@/features/apporteurs-reseau/page-equipe-lecture", () => ({
  lireVuePageEquipe: vi.fn(async () => h.vue),
  lireVuePageEquipeV2: vi.fn(async () => h.vueV2),
}));
vi.mock("@/server/equipe/page-exemple-serveur", () => ({
  lecteurPagesExemple: () => ({ slugs: async () => ["camille-lyon"], estPublie: async () => true }),
}));
vi.mock("./actions", () => ({ demanderMaPageAction: vi.fn() }));
vi.mock("./actions-v2", () => ({
  enregistrerBrouillonAction: vi.fn(),
  preparerMaPageAction: vi.fn(),
}));

import MaPageApporteur from "./page";
import { formulesInterdites } from "@/features/apporteurs-reseau/challenge-textes-interdits";
import {
  ORDRE_AFFICHAGE_MA_PAGE_V2,
  QUESTIONS_APPORTEUR_V2,
  QUESTIONS_COMMUNES_APPORTEUR_V2,
} from "@/lib/equipe/donnees/questionnaires";
import { TEXTES_MA_PAGE_V2 } from "./textes-v2";

const dossier = {
  id: ID,
  prenom: "Marie",
  nom: "Dupont",
  statut: "signe",
  restreint: undefined,
  ibanMasque: "FR76 •••• 1234",
  pieces: [],
};
const base = { eligible: true, slug: null, aUnePhoto: false, motifPhoto: null, prenom: null };

async function rendre(recherche: Record<string, string> = {}): Promise<string> {
  const el = await MaPageApporteur({
    params: Promise.resolve({ id: ID, jeton: "jeton" }),
    searchParams: Promise.resolve(recherche),
  });
  return renderToStaticMarkup(el);
}

beforeEach(() => {
  h.dossier = { ...dossier };
  h.actif = true;
  h.vue = { ...base, etat: "aucune" };
  h.vueV2 = { ...base, etat: "aucune", brouillon: null };
});

describe("Ma page v2", () => {
  it("(a) interrupteur éteint : l'écran v1", async () => {
    h.actif = false;
    const html = await rendre();
    expect(html).toContain("Je confirme la clause");
    expect(html).not.toContain("groupe-photo");
  });

  it("(b) allumé, sans brouillon : 9 groupes + accord, chaque question avec exemple et « à éviter »", async () => {
    const html = await rendre();
    for (const g of [
      "photo",
      "vous",
      "presentation",
      "parcours",
      "secteurs",
      "ia",
      "region",
      "terrain",
      "pour_finir",
      "accord",
    ]) {
      expect(html).toContain(`id="groupe-${g}"`);
    }
    for (const id of ORDRE_AFFICHAGE_MA_PAGE_V2) {
      expect(html).toContain(`id="q-${id}"`);
    }
    const toutes = [...QUESTIONS_COMMUNES_APPORTEUR_V2, ...QUESTIONS_APPORTEUR_V2];
    for (const q of toutes) {
      if (q.exemple) expect(html).toContain("Voir un exemple");
    }
    expect(html).toContain("Trois exemples de bonne photo");
    expect(html).toContain('name="accord"');
    expect(html).toContain("<form");
  });

  it("(c) aucun « obligatoire » ni « Apporteurs d'affaires » ; « Axion-IA.com »", async () => {
    const html = await rendre();
    expect(html.toLowerCase()).not.toContain("obligatoire");
    expect(html).not.toMatch(/apporteurs? d'affaires/i);
    expect(html).toContain("Axion-IA.com");
  });

  it("(d) brouillon : valeurs reprises et phrase de reprise", async () => {
    h.vueV2 = {
      ...base,
      etat: "brouillon",
      brouillon: {
        reponses: { prenom: "Camille", terrain_phrase: "Ils perdent du temps." },
        afficherVille: true,
        aUnePhoto: true,
        photoAvertissement: "floue",
        majAt: new Date("2026-12-05T10:00:00Z"),
      },
    };
    const html = await rendre();
    expect(html).toContain("Vous aviez commencé le 05/12/2026");
    expect(html).toContain('value="Camille"');
    expect(html).toContain("Ils perdent du temps.");
    expect(html).toContain("Votre photo est enregistrée. Vous pouvez la changer.");
    expect(html).toContain("semble un peu floue");
    expect(html).toMatch(/<details id="groupe-terrain" open/);
  });

  it("(e) ?e=presentation,etape : deux messages avec liens d'ancre", async () => {
    const html = await rendre({ e: "presentation,etape,inconnu" });
    expect(html).toContain('href="#q-presentation"');
    expect(html).toContain('href="#q-etape_1_periode"');
    expect(html).toContain(TEXTES_MA_PAGE_V2.manque);
  });

  it("(f) le bouton brouillon porte formNoValidate ; un seul formulaire natif", async () => {
    const html = await rendre();
    expect(html).toMatch(/<button[^>]*formNoValidate=""[^>]*>Enregistrer et continuer plus tard/);
    expect(html).not.toContain("onSubmit");
  });

  it("états d'aperçu et de relecture : l'écran v1, rien d'inventé", async () => {
    h.vueV2 = { ...base, etat: "en_apercu", brouillon: null };
    h.vue = { ...base, etat: "en_relecture", aUnePhoto: true };
    const html = await rendre();
    expect(html).toContain("Votre page est en relecture");
    expect(html).not.toContain("groupe-photo");
  });
});

describe("textes de « Ma page » v2", () => {
  it("aucune formule interdite, tout texte visible dit « Axion-IA.com »", () => {
    const valeurs: string[] = [];
    const parcourir = (v: unknown) => {
      if (typeof v === "string") valeurs.push(v);
      else if (v && typeof v === "object") Object.values(v).forEach(parcourir);
    };
    parcourir(TEXTES_MA_PAGE_V2);
    valeurs.push(TEXTES_MA_PAGE_V2.reprise(new Date()));
    for (const t of valeurs) {
      expect(formulesInterdites(t)).toEqual([]);
      expect(t).not.toMatch(/Axion-IA(?!\.com)/);
    }
  });

  it("(g) lien « Voir un exemple de page » en tête, nouvel onglet, avant les pastilles", async () => {
    const html = await rendre();
    const m = html.match(
      /<a [^>]*href="\/fr\/equipe\/camille-lyon"[^>]*>Voir un exemple de page<\/a>/,
    );
    expect(m).not.toBeNull();
    expect(m![0]).toContain('target="_blank"');
    expect(m![0]).toContain('rel="noopener"');
    expect(html.indexOf("Voir un exemple de page")).toBeLessThan(
      html.indexOf("Les groupes de questions"),
    );
  });
});
