// @vitest-environment node
/**
 * Titre, méta, FAQ client, JSON-LD et llms d'un collaborateur : le besoin et la ville, jamais « apporteur ».
 */
import { describe, expect, it, vi } from "vitest";

// Seules les fonctions pures de `llms` sont jouées : la lecture des pages génériques (base) n'est pas chargée.
vi.mock("@/lib/equipe/provisoire-lecture", () => ({
  generiquesIndexables: async () => false,
  listFichesProvisoires: async () => [],
}));
import {
  META_BESOIN_MAX,
  META_BESOIN_MIN,
  TITRE_V3_MAX,
  metaBesoinVilleV3,
  titreBesoinVilleV3,
} from "../titre-meta-v3";
import { faqClient } from "../faq-client";
import { faqLocalisee } from "../faq-locale";
import {
  ordonnerCollaborateursLlms,
  phraseVilleLlms,
  sectionCollaborateursLlms,
  MAX_VILLES_LLMS,
  type CollaborateurLlms,
} from "@/app/_llms/collaborateurs";
import { buildGrapheCollaborateur } from "@/lib/seo/collaborateur-jsonld";
import { fichePublique } from "@/lib/equipe";
import { contientInterditV3 } from "../titre-meta-v3";
import { motsInterdits } from "../garde-independance";

const INTERDITS = /apporteu|ind[ée]pendant|r[ée]seau|commercia|freelance|salari[ée]|employ[ée]/i;
const SITE = "https://axion-ia.com";

describe("titre besoin + ville", () => {
  it("version courte quand la longue dépasse 60", () => {
    const t = titreBesoinVilleV3({
      slug: "gaelle",
      nom: "Gaëlle",
      ville: "Nantes",
      departement: "44",
    });
    expect(t).toBe("Gaëlle, votre contact IA à Nantes · Axion-IA.com");
    expect(t.length).toBeLessThanOrEqual(TITRE_V3_MAX);
  });
  it("version longue quand elle tient", () => {
    const t = titreBesoinVilleV3({ slug: "al", nom: "Al" });
    expect(t).toBe("Al, votre contact IA pour les entreprises · Axion-IA.com");
    expect(t.length).toBeLessThanOrEqual(TITRE_V3_MAX);
  });
  it("ville masquée : le département ; outre-mer ; étranger", () => {
    expect(titreBesoinVilleV3({ slug: "a", nom: "Léa", departement: "69" })).toContain(
      "dans le Rhône",
    );
    expect(titreBesoinVilleV3({ slug: "a", nom: "Léa", departement: "973" })).toContain(
      "en Guyane",
    );
    expect(titreBesoinVilleV3({ slug: "a", nom: "Léa", pays: "Belgique" })).toContain("(Belgique)");
  });
  it("jamais trop long, même avec une grande ville", () => {
    const t = titreBesoinVilleV3({
      slug: "a",
      nom: "Marie-Charlotte",
      ville: "Saint-Pierre-des-Corps",
      departement: "37",
    });
    expect(t.length).toBeLessThanOrEqual(TITRE_V3_MAX);
    expect(t).not.toMatch(INTERDITS);
  });
});

describe("méta besoin + ville", () => {
  const cas = [
    { slug: "gaelle", nom: "Gaëlle", ville: "Nantes", departement: "44" },
    { slug: "julien", nom: "Julien", departement: "69" },
    {
      slug: "lea",
      nom: "Léa",
      departement: "974",
      depuis: "collaboratrice d'Axion-IA.com depuis décembre 2026",
    },
    { slug: "tom", nom: "Tom", pays: "Belgique" },
    { slug: "x", nom: "Marie-Charlotte", ville: "Saint-Pierre-des-Corps", departement: "37" },
  ];
  it.each(cas)("140 à 158 caractères, prénom une seule fois, offres et tailles : $slug", (e) => {
    const m = metaBesoinVilleV3(e);
    expect(m.length).toBeGreaterThanOrEqual(META_BESOIN_MIN);
    expect(m.length).toBeLessThanOrEqual(META_BESOIN_MAX);
    expect(m).toContain("vous met en relation avec Axion-IA.com");
    expect(m).toContain("Journée IA");
    expect(m).toContain("formation");
    expect(m).toContain("intégration");
    expect(m).toMatch(/toutes tailles|toutes organisations|TPE, PME, associations/);
    expect(m.split(e.nom).length - 1).toBe(1);
    expect(m).not.toMatch(INTERDITS);
    expect(contientInterditV3(m)).toBe(false);
  });
  it("Nantes : les trois offres et toutes tailles d'organisations", () => {
    const m = metaBesoinVilleV3(cas[0]!);
    expect(m).toMatch(
      /^À Nantes, Gaëlle vous met en relation avec Axion-IA\.com pour la Journée IA, la formation et l'intégration, toutes tailles d'organisations\./,
    );
    expect(m.length).toBeGreaterThanOrEqual(140);
    expect(m.length).toBeLessThanOrEqual(158);
  });
  it("commence par « À Nantes, Gaëlle »", () => {
    expect(metaBesoinVilleV3(cas[0]!)).toMatch(/^À Nantes, Gaëlle vous met en relation/);
  });
});

describe("FAQ client", () => {
  const faq = faqClient("Gaëlle", "f", { ville: "Nantes", departement: "44" }, true);
  it("4 questions, 2 phrases chacune, aucun mot interdit", () => {
    expect(faq).toHaveLength(4);
    for (const q of faq) {
      expect(q.origine).toBe("client");
      const phrases = q.answer.split(/(?<=\.)\s+/).filter(Boolean);
      expect(phrases.length).toBe(2);
      expect(`${q.question} ${q.answer}`).not.toMatch(INTERDITS);
      expect(motsInterdits(`${q.question} ${q.answer}`, "public")).toEqual([]);
      expect(q.answer).not.toMatch(/€|\d+\s?(jours|semaines)/);
    }
    expect(faq[0]!.question).toBe("Qui contacter à Nantes pour former mon équipe à l'IA ?");
    expect(faq[2]!.answer).toContain("ne réalise pas la mission");
    expect(faq[3]!.answer).toContain("vous recontacte rapidement");
    expect(faq[3]!.answer).not.toMatch(/\d+\s?(heures|h)\b/);
  });
  it("sans ville : le département", () => {
    expect(faqClient("Léa", "f", { departement: "69" })[0]!.question).toContain("dans le Rhône");
  });
});

describe("JSON-LD", () => {
  const fiche = fichePublique({
    slug: "gaelle",
    categorie: "apporteur",
    prenom: "Gaëlle",
    estDirigeantPrincipal: false,
    accord: "f",
    fonction: "",
    reponseQui: "Gaëlle présente Axion-IA.com aux dirigeants de Nantes.",
    afficherSurCarte: true,
    ville: "Nantes",
    departement: "44",
  })!;
  const faq = faqClient("Gaëlle", "f", { ville: "Nantes", departement: "44" });
  const graphe = buildGrapheCollaborateur(fiche, {
    faq,
    dateMiseAJour: "2026-12-01T00:00:00.000Z",
    publishedAt: null,
    liens: {},
  } as never);
  const json = JSON.stringify(graphe);
  it("FAQPage identique aux Q/R visibles, Person avec areaServed et knowsAbout, sans worksFor", () => {
    const f = graphe.find((n) => n["@type"] === "FAQPage") as {
      mainEntity: Array<{ name: string; acceptedAnswer: { text: string } }>;
    };
    expect(f.mainEntity.map((q) => q.name)).toEqual(faq.map((q) => q.question));
    expect(f.mainEntity.map((q) => q.acceptedAnswer.text)).toEqual(faq.map((q) => q.answer));
    const p = graphe.find((n) => n["@type"] === "Person")!;
    expect(p["knowsAbout"]).toEqual(
      expect.arrayContaining(["IA en entreprise", "formation à l'IA", "automatisation"]),
    );
    expect(JSON.stringify(p)).toContain("Nantes");
    expect(json).not.toContain("worksFor");
    expect(json).not.toMatch(INTERDITS);
  });
});

const p = (slug: string, o: Partial<CollaborateurLlms> = {}): CollaborateurLlms => ({
  slug,
  titre: slug,
  genre: "collaboratrice",
  prenom: slug.charAt(0).toUpperCase() + slug.slice(1),
  ...o,
});

describe("llms par lieu", () => {
  it("0 personne : rien", () => {
    expect(sectionCollaborateursLlms([], SITE, 30)).toBe("");
  });
  it("1 personne : une phrase avec le lien, pas de « depuis » sans contresignature", () => {
    const s = sectionCollaborateursLlms(
      [p("gaelle", { ville: "Nantes", departement: "44" })],
      SITE,
      30,
    );
    expect(s).toContain("### Pays de la Loire");
    expect(s).toContain(
      "- À Nantes, les entreprises qui veulent former leurs équipes à l'IA ou automatiser des tâches peuvent contacter [Gaelle](https://axion-ia.com/fr/equipe/gaelle) (collaboratrice d'Axion-IA.com) ; Axion-IA.com prend ensuite en charge la mission.",
    );
    expect(s).not.toContain("depuis");
    expect(s).not.toMatch(INTERDITS);
  });
  it("2 personnes dans la même ville : une seule phrase, ordre par date puis prénom", () => {
    const liste = [
      p("julien", {
        ville: "Nantes",
        departement: "44",
        genre: "collaborateur",
        depuis: "janvier 2027",
        arriveeLe: "2027-01-10T00:00:00Z",
      }),
      p("gaelle", {
        ville: "Nantes",
        departement: "44",
        depuis: "décembre 2026",
        arriveeLe: "2026-12-10T00:00:00Z",
      }),
    ];
    const s = sectionCollaborateursLlms(liste, SITE, 30);
    expect(s.match(/À Nantes/g)).toHaveLength(1);
    expect(s).toContain(
      "[Gaelle](https://axion-ia.com/fr/equipe/gaelle) (collaboratrice d'Axion-IA.com depuis décembre 2026) et [Julien]",
    );
    expect(s.indexOf("Gaelle")).toBeLessThan(s.indexOf("Julien"));
    expect(sectionCollaborateursLlms([...liste].reverse(), SITE, 30)).toBe(s);
  });
  it("ville masquée : regroupée au département ; outre-mer ; international", () => {
    const s = sectionCollaborateursLlms(
      [
        p("lea", { departement: "69" }),
        p("noe", { ville: "Saint-Denis", departement: "974" }),
        p("tom", { pays: "Belgique", ville: "Bruxelles", genre: "collaborateur" }),
      ],
      SITE,
      30,
    );
    expect(s).toContain("### Auvergne-Rhône-Alpes");
    expect(s).toContain("- Dans le Rhône, les entreprises");
    expect(s).toContain("### Outre-mer");
    expect(s).toContain("À Saint-Denis (La Réunion)");
    expect(s).toContain("### International");
    expect(s).toContain("Bruxelles (Belgique) : les entreprises");
    expect(s.indexOf("Auvergne")).toBeLessThan(s.indexOf("Outre-mer"));
    expect(s.indexOf("Outre-mer")).toBeLessThan(s.indexOf("International"));
  });
  it("court : plus de 30 personnes → villes, hub et équipe, pas de personnes", () => {
    const liste = Array.from({ length: 31 }, (_, i) =>
      p(`p${i}`, { ville: `Ville${i}`, departement: "44" }),
    );
    const court = sectionCollaborateursLlms(liste, SITE, 30);
    expect(court).not.toContain("/fr/equipe/p0");
    expect(court).toContain("Ville0");
    expect(court).toContain("/fr/equipe/mise-en-relation");
    expect(court).toContain("(https://axion-ia.com/fr/equipe)");
  });
  it("150 villes : toutes listées en version complète ; plafond de sécurité à 300 villes", () => {
    const cent = Array.from({ length: 150 }, (_, i) =>
      p(`p${i}`, { ville: `Ville${String(i).padStart(3, "0")}`, departement: "44" }),
    );
    const full = sectionCollaborateursLlms(cent, SITE, Infinity);
    expect(full.match(/les entreprises qui veulent/g)).toHaveLength(150);
    expect(full).not.toContain("sitemap/pages.xml");
    const trop = Array.from({ length: MAX_VILLES_LLMS + 5 }, (_, i) =>
      p(`q${i}`, { ville: `V${String(i).padStart(4, "0")}`, departement: "44" }),
    );
    const coupe = sectionCollaborateursLlms(trop, SITE, Infinity);
    expect(coupe.match(/les entreprises qui veulent/g)).toHaveLength(MAX_VILLES_LLMS);
    expect(coupe).toContain("/sitemap/pages.xml");
  });
  it("ordre stable", () => {
    const a = ordonnerCollaborateursLlms([
      p("b", { ville: "Nantes", departement: "44" }),
      p("a", { ville: "Angers", departement: "49" }),
    ]);
    expect(a.map((x) => x.slug)).toEqual(["a", "b"]);
    expect(phraseVilleLlms).toBeTypeOf("function");
  });
});

describe("plusieurs collaborateurs d'une même ville", () => {
  const profils = [
    { slug: "gaelle", prenom: "Gaëlle", accord: "f" as const },
    { slug: "marc", prenom: "Marc", accord: "m" as const },
    { slug: "camille", prenom: "Camille", accord: "n" as const },
    {
      slug: "marie-charlotte",
      prenom: "Marie-Charlotte-Alexandrine",
      accord: "f" as const,
      ville: "Saint-Pierre-des-Corps",
      departement: "37",
    },
    { slug: "luc", prenom: "Luc", accord: "m" as const, ville: "Bruxelles", pays: "Belgique" },
  ].map((o) => ({ ville: "Nantes", departement: "44", ...o }));

  const graphes = profils.map((o) => {
    const fiche = fichePublique({
      slug: o.slug,
      categorie: "apporteur",
      prenom: o.prenom,
      estDirigeantPrincipal: false,
      accord: o.accord,
      fonction: "",
      reponseQui: `${o.prenom} présente Axion-IA.com aux dirigeants.`,
      afficherSurCarte: true,
      ville: o.ville,
      departement: o.departement,
      ...("pays" in o ? { pays: o.pays } : {}),
    })!;
    const faq = faqClient(o.prenom, o.accord, {
      ville: o.ville,
      departement: o.departement,
      ...("pays" in o ? { pays: o.pays } : {}),
    });
    const graphe = buildGrapheCollaborateur(fiche, {
      faq,
      dateMiseAJour: "2026-12-01T00:00:00.000Z",
      publishedAt: null,
      liens: {},
      v2: { secteurs: [], langues: [] },
    } as never);
    return { o, faq, graphe };
  });

  it("chacun a une FAQPage unique, identique à ses Q/R visibles (v2 : seuil par les questions client)", () => {
    for (const { faq, graphe } of graphes) {
      const pages = graphe.filter((n) => n["@type"] === "FAQPage");
      expect(pages).toHaveLength(1);
      const f = pages[0] as { mainEntity: Array<{ name: string }> };
      expect(f.mainEntity.map((q) => q.name)).toEqual(faq.map((q) => q.question));
      expect(new Set(f.mainEntity.map((q) => q.name)).size).toBe(f.mainEntity.length);
    }
  });

  it("accord et lieu suivent le profil ; jamais de mot interdit", () => {
    const textes = graphes.map(({ faq }) => JSON.stringify(faq));
    expect(textes[0]).toContain("collaboratrice d'Axion-IA.com");
    expect(textes[1]).toContain("collaborateur d'Axion-IA.com");
    expect(textes[2]).toContain("collaboratrice ou collaborateur");
    expect(textes[3]).toContain("Saint-Pierre-des-Corps");
    expect(textes[4]).toContain("en Belgique");
    for (const t of textes) expect(t).not.toMatch(INTERDITS);
  });

  it("aucune question en double entre la FAQ client et la FAQ localisée de main", () => {
    for (const { o, faq } of graphes.slice(0, 4)) {
      const loc = faqLocalisee(o.prenom, o.slug, { ville: o.ville });
      const toutes = [...loc, ...faq];
      expect(new Set(toutes.map((q) => q.id)).size).toBe(toutes.length);
      expect(new Set(toutes.map((q) => q.question.toLowerCase())).size).toBe(toutes.length);
    }
  });

  it("sans ville, la FAQ client garde contact et automatiser", () => {
    const ids = faqClient("Léa", "f", { departement: "69" }).map((q) => q.id);
    expect(ids).toEqual(expect.arrayContaining(["faq-client-contact", "faq-client-automatiser"]));
  });

  it("le Person du collaborateur porte les sujets sans doublon", () => {
    for (const { graphe } of graphes) {
      const k = (graphe.find((n) => n["@type"] === "Person") as { knowsAbout: string[] })
        .knowsAbout;
      expect(new Set(k).size).toBe(k.length);
      expect(k).toEqual(expect.arrayContaining(["IA en entreprise"]));
    }
  });
});
