// « Ma page web » v2, état `accord_a_renouveler` : encadré, champs pré-remplis par les réponses v1, photo existante.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const h = vi.hoisted(() => ({
  vue: {} as Record<string, unknown>,
  vueV2: {} as Record<string, unknown>,
}));

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  useParams: () => ({}),
  useRouter: () => ({ refresh: () => undefined }),
  usePathname: () => "/",
  redirect: vi.fn(),
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: vi.fn(async () => ({
    id: ID,
    prenom: "Marie",
    nom: "Dupont",
    statut: "signe",
    restreint: undefined,
    ibanMasque: null,
    pieces: [],
  })),
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-ma-page-v2", () => ({
  maPageV2Active: vi.fn(async () => true),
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
  enregistrerBrouillonAutoAction: vi.fn(),
  preparerMaPageAction: vi.fn(),
  refuserMaPageAction: vi.fn(),
  annulerRefusAction: vi.fn(),
}));

import MaPageApporteur from "./page";
import { formulesInterdites } from "@/features/apporteurs-reseau/challenge-textes-interdits";
import { TEXTES_MA_PAGE_V2 as T } from "./textes-v2";

const base = { eligible: true, slug: "julie", aUnePhoto: true, motifPhoto: null, prenom: "Julie" };

async function rendre(): Promise<string> {
  const el = await MaPageApporteur({
    params: Promise.resolve({ id: ID, jeton: "jeton" }),
    searchParams: Promise.resolve({}),
  });
  return renderToStaticMarkup(el).replaceAll("&#x27;", "'");
}

const pre = {
  reponses: { prenom: "Julie", presentation: "Ma présentation v1.", etape_1_texte: "Comptable" },
  afficherVille: true,
  aUnePhoto: true,
  photoAvertissement: null,
  majAt: new Date("2026-12-05T10:00:00Z"),
};

beforeEach(() => {
  h.vue = { ...base, etat: "en_relecture" };
  h.vueV2 = { ...base, etat: "accord_a_renouveler", brouillon: null, preRemplissage: pre };
});

describe("accord à renouveler", () => {
  it("(a) encadré mot pour mot + formulaire pré-rempli par les réponses v1, photo enregistrée", async () => {
    const html = await rendre();
    expect(html).toContain("Votre page attend un nouvel accord");
    expect(html).toContain(
      "Nous avons fait évoluer les pages et leur accord de publication. Vos réponses sont gardées. Quelques questions nouvelles complètent la page ; vous la voyez ensuite telle qu'elle sera publiée, avant de l'envoyer.",
    );
    expect(html).toContain('value="Julie"');
    expect(html).toContain("Ma présentation v1.");
    expect(html).toContain("Comptable");
    expect(html).toContain("Votre photo est enregistrée. Vous pouvez la changer.");
    expect(html).toContain('name="accord"');
    // Pas de phrase de reprise : ce n'est pas un brouillon.
    expect(html).not.toContain("Vous aviez commencé le");
    // Fiche existante : pas de lien de refus.
    expect(html).not.toContain("refus=1");
  });

  it("(a) un brouillon réel prime sur les réponses v1 et garde sa phrase de reprise", async () => {
    h.vueV2 = {
      ...base,
      etat: "accord_a_renouveler",
      brouillon: { ...pre, reponses: { prenom: "Camille" } },
      preRemplissage: null,
    };
    const html = await rendre();
    expect(html).toContain('value="Camille"');
    expect(html).toContain("Vous aviez commencé le 05/12/2026");
  });

  it("(b) fiche déjà en v2 (aperçu / relecture) : pas d'encadré, l'écran v1 comme avant", async () => {
    h.vueV2 = { ...base, etat: "en_apercu", brouillon: null };
    const html = await rendre();
    expect(html).not.toContain("Votre page attend un nouvel accord");
  });

  it("textes : aucune formule interdite, « Axion-IA.com » seul", () => {
    for (const t of [T.accordTitre, T.accordTexte]) {
      expect(formulesInterdites(t)).toEqual([]);
      expect(t).not.toMatch(/Axion-IA(?!\.com)/);
    }
  });
});
