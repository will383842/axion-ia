// « Je ne souhaite pas de page » : écran, textes mot pour mot, réversibilité, brouillon gardé.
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

const base = { eligible: true, slug: null, aUnePhoto: false, motifPhoto: null, prenom: null };

async function rendre(recherche: Record<string, string> = {}): Promise<string> {
  const el = await MaPageApporteur({
    params: Promise.resolve({ id: ID, jeton: "jeton" }),
    searchParams: Promise.resolve(recherche),
  });
  return renderToStaticMarkup(el).replaceAll("&#x27;", "'");
}

beforeEach(() => {
  h.vue = { ...base, etat: "aucune" };
  h.vueV2 = { ...base, etat: "aucune", brouillon: null };
});

describe("« Je ne souhaite pas de page »", () => {
  it("le lien est sous l'intro, états aucune et brouillon, et mène à la confirmation", async () => {
    for (const etat of ["aucune", "brouillon"]) {
      h.vueV2 = { ...base, etat, brouillon: null };
      const html = await rendre();
      expect(html).toMatch(
        /<a [^>]*href="[^"]*ma-page\?refus=1"[^>]*>Je ne souhaite pas de page<\/a>/,
      );
      expect(html.indexOf("Je ne souhaite pas de page")).toBeGreaterThan(
        html.indexOf("Elle est facultative"),
      );
    }
  });

  it("(a) ?refus=1 : confirmation mot pour mot, boutons « Je ne souhaite pas de page » et « Revenir »", async () => {
    const html = await rendre({ refus: "1" });
    expect(html).toContain(
      "Vous ne souhaitez pas de page ? C'est votre choix, et il n'a aucune conséquence. Nous ne vous enverrons plus de message à ce sujet. Vous pourrez changer d'avis à tout moment.",
    );
    expect(html).toMatch(/<button[^>]*type="submit"[^>]*>Je ne souhaite pas de page<\/button>/);
    expect(html).toMatch(/<a [^>]*>Revenir<\/a>/);
    expect(html).toContain('name="id"');
    expect(html).toContain('name="jeton"');
  });

  it("(a) état refusee : phrase datée, bouton « Finalement… », pas de formulaire de page", async () => {
    h.vueV2 = {
      ...base,
      etat: "refusee",
      brouillon: null,
      refusDepuis: new Date("2026-12-05T10:00:00Z"),
    };
    const html = await rendre();
    expect(html).toContain(
      "Vous avez indiqué ne pas souhaiter de page le 05/12/2026. Nous ne vous en reparlerons pas.",
    );
    expect(html).toMatch(/<button[^>]*>Finalement, je souhaite créer ma page web<\/button>/);
    expect(html).not.toContain("groupe-photo");
    expect(html).not.toContain("refus=1");
  });

  it("(b) après « Finalement » : le formulaire revient, sans écran de refus", async () => {
    h.vueV2 = { ...base, etat: "aucune", brouillon: null };
    const html = await rendre();
    expect(html).toContain('id="groupe-photo"');
    expect(html).not.toContain("Nous ne vous en reparlerons pas");
  });

  it("(c) le brouillon survit : il réapparaît dans le formulaire", async () => {
    h.vueV2 = {
      ...base,
      etat: "brouillon",
      brouillon: {
        reponses: { prenom: "Camille" },
        afficherVille: false,
        aUnePhoto: false,
        photoAvertissement: null,
        majAt: new Date("2026-12-05T10:00:00Z"),
      },
    };
    expect(await rendre()).toContain('value="Camille"');
  });

  it("(d) textes sans formule interdite, « Axion-IA.com » seul, jamais « Axion-IA » nu", () => {
    const textes = [
      T.refuserLien,
      T.refusConfirmation,
      T.refusBouton,
      T.refusRevenir,
      T.refusAnnuler,
      T.refusEtat(new Date()),
    ];
    for (const t of textes) {
      expect(formulesInterdites(t)).toEqual([]);
      expect(t).not.toMatch(/Axion-IA(?!\.com)/);
    }
  });
});
