// « Ma page web » v2 : rendu serveur (Prisma et interrupteur simulés).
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
  enregistrerBrouillonAutoAction: vi.fn(),
  preparerMaPageAction: vi.fn(),
  annulerRefusAction: vi.fn(),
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
      // Le nom d'un secteur n'est plus saisi : il vient des cases cochées.
      if (/^secteur_[1-5]_nom$/.test(id)) expect(html).not.toContain(`id="q-${id}"`);
      else expect(html).toContain(`id="q-${id}"`);
    }
    const toutes = [...QUESTIONS_COMMUNES_APPORTEUR_V2, ...QUESTIONS_APPORTEUR_V2];
    for (const q of toutes) {
      if (q.exemple) expect(html).toContain("Voir un exemple");
    }
    expect(html).toContain("Trois exemples de bonne photo");
    expect(html).toContain('name="accord"');
    expect(html).toContain("<form");
  });

  it("(b2) femme/homme, 36 secteurs à cocher, motivation avant le refus, prompt photo", async () => {
    const html = await rendre();
    expect(html).toContain("Êtes-vous une femme ou un homme ?");
    expect(html).toContain("Une femme");
    expect(html).toContain("Un homme");
    expect(html).toContain('value="collaboratrice"');
    expect(html).toContain('value="collaborateur"');
    expect((html.match(/name="q_secteurs_choix"/g) ?? []).length).toBe(36);
    const motivation = html.indexOf(TEXTES_MA_PAGE_V2.motivationPage);
    expect(motivation).toBeGreaterThan(-1);
    expect(motivation).toBeLessThan(html.indexOf("Je ne souhaite pas de page"));
    expect(TEXTES_MA_PAGE_V2.motivationPage).not.toContain("!");
    expect(TEXTES_MA_PAGE_V2.motivationPage).not.toMatch(/\d/);
    expect(html).toContain("Optimiser ma photo");
    expect(html).toContain(
      "Améliore cette photo de profil professionnelle : garde mon visage et mes traits STRICTEMENT identiques, ne change ni mes traits ni mon âge ; tenue professionnelle indispensable (veste ou chemise), fond neutre et lumineux, cadrage buste, lumière douce, rendu naturel.",
    );
    expect(html).not.toMatch(/(?<!Ma |ma |Votre |votre )page web|SEO|GEO/);
  });

  it("(b3) brouillon : les secteurs déjà cochés restent cochés", async () => {
    h.vueV2 = {
      ...base,
      etat: "brouillon",
      brouillon: {
        reponses: { secteurs_choix: "Hôtellerie ; Agroalimentaire" },
        afficherVille: false,
        aUnePhoto: false,
        photoAvertissement: null,
        majAt: new Date("2026-12-05T10:00:00Z"),
      },
    };
    const html = await rendre();
    expect(html).toMatch(/checked=""\s+value="Hôtellerie"/);
    expect(html).toMatch(/checked=""\s+value="Agroalimentaire"/);
    expect(html).not.toMatch(/checked=""\s+value="Commerce de détail"/);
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
    // Le groupe « terrain » est une étape de l'assistant (plus un <details>) : sa réponse reprise est dans le formulaire.
    expect(html).toMatch(/<section id="groupe-terrain" data-etape="terrain"/);
  });

  it("(e) ?e=presentation,etape : deux messages avec liens d'ancre", async () => {
    const html = await rendre({ e: "presentation,etape,inconnu" });
    expect(html).toContain('href="#q-presentation"');
    expect(html).toContain('href="#q-etape_1_periode"');
    expect(html).toContain(TEXTES_MA_PAGE_V2.manque);
  });

  it("(e1) ?e=etape : un seul élément par identifiant, la liste « année » du début est reliée au message", async () => {
    const html = await rendre({ e: "etape" });
    const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]!);
    const doublons = ids.filter((x, i) => ids.indexOf(x) !== i);
    expect(doublons).toEqual([]);
    expect(ids.filter((x) => x === "q-etape_1_periode-erreur")).toHaveLength(1);
    expect(html).toMatch(/id="q-etape_1_periode"[^>]*aria-describedby="q-etape_1_periode-erreur"/);
  });

  it("(e2) ?e=presentation,accord : encadré #erreurs, 2 champs avec ancres, message sous le champ", async () => {
    h.vueV2 = {
      ...base,
      etat: "brouillon",
      brouillon: {
        reponses: { presentation: "Trop court." },
        afficherVille: false,
        aUnePhoto: true,
        photoAvertissement: null,
        majAt: new Date("2026-12-05T10:00:00Z"),
      },
    };
    const html = await rendre({ e: "presentation,accord" });
    expect(html).toContain('id="erreurs"');
    expect(html).toContain("Il manque quelque chose avant de préparer votre page");
    expect(html).toContain('href="#q-presentation"');
    expect(html).toContain('href="#groupe-accord"');
    // Recette lot 5, D-11 : le message nomme le champ et la longueur attendue, à côté du champ.
    expect(html).toMatch(
      /Présentez-vous en quelques lignes : au moins 40 caractères, il en manque 29\./,
    );
  });

  it("(d2) D-11 : le champ fautif est relié à son message (aria-invalid, aria-describedby) pour un lecteur d'écran", async () => {
    h.vueV2 = {
      ...base,
      etat: "brouillon",
      brouillon: {
        reponses: { presentation: "Trop court." },
        afficherVille: false,
        aUnePhoto: true,
        photoAvertissement: null,
        majAt: new Date("2026-12-05T10:00:00Z"),
      },
    };
    const html = await rendre({ e: "presentation" });
    expect(html).toMatch(/<textarea[^>]*id="q-presentation"[^>]*aria-invalid="true"/);
    expect(html).toMatch(/<textarea[^>]*aria-describedby="q-presentation-erreur"/);
    expect(html).toMatch(/<p id="q-presentation-erreur" role="alert"/);
  });

  it.each([
    ["presentation", 40],
    ["chemin_ia", 30],
    ["pourquoi_axion", 20],
    ["etape_1_texte", 10],
  ] as const)("(e4) à l'écran, %s : minimum - 1 signalé, minimum accepté", async (id, min) => {
    const avec = async (n: number) => {
      h.vueV2 = {
        ...base,
        etat: "brouillon",
        brouillon: {
          reponses: { [id]: "x".repeat(n) },
          afficherVille: false,
          aUnePhoto: true,
          photoAvertissement: null,
          majAt: new Date("2026-12-05T10:00:00Z"),
        },
      };
      return rendre({ e: id === "etape_1_texte" ? "etape_courte" : id });
    };
    expect(await avec(min - 1)).toContain(`au moins ${min} caractères, il en manque 1.`);
    expect(await avec(min)).not.toContain("il en manque");
  });

  it("(e5) l'aide au micro suit chaque grand champ, masquée dès l'écran « sm » (donc absente sur ordinateur)", async () => {
    const html = await rendre();
    const aides = [...html.matchAll(/<p class="([^"]*)" data-aide-micro="">/g)];
    expect(aides.length).toBeGreaterThan(0);
    expect(aides.length).toBe(html.match(/<textarea/g)?.length);
    for (const m of aides) expect(m[1]!.split(" ")).toContain("sm:hidden");
    expect(html).toContain(TEXTES_MA_PAGE_V2.dicter);
  });

  it("(e3) le formulaire porte noValidate et aucun minLength ni required (seul aria-required du champ « Autre »)", async () => {
    const html = await rendre();
    expect(html).toMatch(/<form[^>]*noValidate=""/);
    expect(html).not.toMatch(/minLength|minlength|(?<!aria-)required/);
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

describe("textes de « Ma page web » v2", () => {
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
    expect(m![0]).toContain('rel="noopener noreferrer"');
    expect(html.indexOf("Voir un exemple de page")).toBeLessThan(
      html.indexOf("Les groupes de questions"),
    );
  });
});

describe("un geste raté se dit sur chaque écran sans formulaire", () => {
  const lu = (html: string) => html.replace(/&#x27;/g, "'");

  it("en ligne : le retrait raté dit que la page est toujours là", async () => {
    h.vueV2 = { ...base, etat: "en_ligne", slug: "camille-lyon", brouillon: null };
    const html = lu(await rendre({ e: "erreur" }));
    expect(html).toContain('role="alert"');
    expect(html).toContain("Votre page n'a pas été retirée");
  });

  it("refusée : le refus en emprunt est dit", async () => {
    h.vueV2 = { ...base, etat: "refusee", brouillon: null };
    expect(lu(await rendre({ e: "emprunt" }))).toContain(
      "Cette action doit être faite par l'apporteur lui-même.",
    );
    expect(lu(await rendre({ e: "erreur" }))).toContain("Cela n'a pas été enregistré");
  });

  it("en relecture : l'échec est dit", async () => {
    h.vueV2 = { ...base, etat: "en_relecture", brouillon: null };
    expect(lu(await rendre({ e: "erreur" }))).toContain("Cela n'a pas été enregistré");
    expect(await rendre()).not.toContain('role="alert"');
  });

  it("photo à refaire : l'écran dit pourquoi", async () => {
    h.vueV2 = { ...base, etat: "photo_a_refaire", motifPhoto: "floue", brouillon: null };
    const html = lu(await rendre());
    expect(html).toContain("Votre photo est à refaire.");
    expect(html).toContain("La photo est floue");
    h.vueV2 = {
      ...base,
      aUnePhoto: true,
      etat: "photo_a_refaire",
      motifPhoto: null,
      brouillon: null,
    };
    expect(lu(await rendre())).toContain("Merci d'envoyer une autre photo.");
  });

  it("ni photo ni motif : la page attend une photo, jamais « à refaire »", async () => {
    h.vueV2 = { ...base, etat: "photo_a_refaire", brouillon: null };
    const html = lu(await rendre());
    expect(html).toContain("Votre page attend une photo.");
    expect(html).not.toContain("Votre photo est à refaire.");
    expect(html).not.toContain("une autre photo");
  });
});
