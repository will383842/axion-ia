import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.fn();
const lireFicheMock = vi.fn();
vi.mock("@/auth", () => ({ auth: (...a: unknown[]) => auth(...a) }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  redirect: (u: string) => {
    throw new Error(`NEXT_REDIRECT:${u}`);
  },
}));
vi.mock("@/features/console-contenus/contrat-serveur", () => ({
  rafraichirCompteurs: vi.fn(),
  Cadre: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock("@/features/console-contenus/fiche/lire-fiche", () => ({
  lireFiche: (...a: unknown[]) => lireFicheMock(...a),
}));
vi.mock("@/features/console-contenus/fiche/actions", () => ({
  approuverDepuisFiche: async () => {},
  demanderModificationsDepuisFiche: async () => {},
  corrigerDepuisFiche: async () => null,
  ecarterDepuisFiche: async () => null,
  restaurerDepuisFiche: async () => null,
}));
const gestesMock = vi.fn(async () => null as unknown);
vi.mock("@/features/console-contenus/fiche/lire-gestes", () => ({
  lireGestes: (...a: unknown[]) => gestesMock(...(a as [])),
}));
vi.mock("@/features/console-contenus/fiche/actions-article", () => ({
  corrigerTexteDepuisFiche: async () => null,
  remplacerDepuisFiche: async () => null,
  retirerDeGoogleDepuisFiche: async () => null,
  retirerDuSiteDepuisFiche: async () => null,
  remettreEnLigneDepuisFiche: async () => null,
}));
vi.mock("@/features/console-contenus/fiche/fiche.css", () => ({}));
vi.mock("@/app/[locale]/actualites/[slug]/_v2027/Corps", () => ({
  CorpsActualite2027: ({ t }: { t: { title: string } }) => <h1>{t.title}</h1>,
}));
vi.mock("@/app/[locale]/guides/[slug]/_v2027/Corps", () => ({
  CorpsGuide2027: ({ guide }: { guide: { title: string } }) => <h1>{guide.title}</h1>,
}));
vi.mock("@/app/[locale]/blog/_v2027/CorpsArticle", () => ({
  CorpsArticle2027: ({ titre, html }: { titre: string; html: string }) => (
    <div data-gabarit>
      <h1>{titre}</h1>
      <div dangerouslySetInnerHTML={{ __html: html }} />
    </div>
  ),
}));

import PageFiche from "../../../../app/[locale]/(console-contenus)/[adminPrefix]/contenus/article/[cle]/page";

const VUE = {
  title: "Mon article",
  slug: "mon-article",
  isNews: false,
  featuredImage: "https://x/y.jpg",
};
const BASE = {
  titre: "Mon article",
  famille: "guide",
  view: VUE,
  html: "<p>Corps</p>",
  tocItems: [],
  chapo: null,
  tldr: null,
  gabarit: "analyse",
};
const FICHE_A = { genre: "a", ...BASE, lienSite: "/fr/blog/mon-article" };
const FICHE_J = {
  genre: "j",
  jobId: "j1",
  ...BASE,
  statutRelecture: "pending",
  aRelire: true,
  empreinte: "e".repeat(64),
};
const FICHE_S = {
  genre: "s",
  famille: "guide",
  sujet: {
    id: "E01",
    question: "Comment former mon équipe ?",
    motCle: "formation ia",
    jourCible: "2027-01-05",
    angle: "Un angle",
  },
};

async function rendre(cle: string, fiche: unknown, role = "super_admin") {
  auth.mockResolvedValue({ user: { role } });
  lireFicheMock.mockResolvedValue(fiche);
  const el = await PageFiche({
    params: Promise.resolve({ adminPrefix: "pfx", cle }),
    searchParams: Promise.resolve({}),
  });
  return renderToStaticMarkup(el);
}

describe("fiche d'un contenu", () => {
  beforeEach(() => {
    process.env.BLOG_GABARITS_V2 = "true";
    lireFicheMock.mockReset();
  });

  it("clé mal formée : 404 sans lire la base", async () => {
    await expect(rendre("x-123", FICHE_A)).rejects.toThrow("NEXT_NOT_FOUND");
    await expect(rendre("a-../etc", FICHE_A)).rejects.toThrow("NEXT_NOT_FOUND");
    expect(lireFicheMock).not.toHaveBeenCalled();
  });

  it("clé mal encodée (URIError) : 404", async () => {
    await expect(rendre("a-%E0%A4%A", FICHE_A)).rejects.toThrow("NEXT_NOT_FOUND");
    expect(lireFicheMock).not.toHaveBeenCalled();
  });

  it("libellés de relecture : absente, réécriture demandée, approuvée", async () => {
    const absente = await rendre("j-j1", { ...FICHE_J, statutRelecture: null, aRelire: false });
    expect(absente).toContain("Pas encore soumis à relecture");
    const reecrit = await rendre("j-j1", {
      ...FICHE_J,
      statutRelecture: "needs_edits",
      aRelire: false,
    });
    expect(reecrit).toContain("Réécriture demandée : il revient à relire ensuite");
    const ok = await rendre("j-j1", { ...FICHE_J, statutRelecture: "approved", aRelire: false });
    expect(ok).toContain("Approuvé : mise en ligne en cours ou faite");
  });

  it("contenu introuvable : 404", async () => {
    await expect(rendre("a-123", null)).rejects.toThrow("NEXT_NOT_FOUND");
  });

  it("a- publié : gabarit, « Voir sur le site » en nouvel onglet sûr, aucun bouton de décision", async () => {
    const h = await rendre("a-123", FICHE_A);
    expect(h).toContain("<h1>Mon article</h1>");
    expect(h.match(/<h1/g)).toHaveLength(1);
    expect(h).not.toContain("<main");
    const lien = /<a[^>]*href="\/fr\/blog\/mon-article"[^>]*>/.exec(h)?.[0] ?? "";
    expect(lien).toContain('target="_blank"');
    expect(lien).toContain('rel="noopener noreferrer"');
    expect(h).not.toContain("Approuver");
  });

  it("j- à relire : boutons pour qui peut écrire, empreinte en champ caché, mention des voisins", async () => {
    const h = await rendre("j-j1", FICHE_J);
    expect(h).toContain("Approuver");
    expect(h).toContain("Demander des modifications");
    expect(h).toContain(`name="empreinteTexte" value="${"e".repeat(64)}"`);
    expect(h).toContain("Dans l&#x27;article en ligne : articles voisins");
    expect(h.match(/<h1/g)).toHaveLength(1);
  });

  it("j- : boutons masqués pour un rôle sans écriture, ou si la relecture n'est plus en attente", async () => {
    const lecteur = await rendre("j-j1", FICHE_J, "lecteur");
    expect(lecteur).not.toContain("Approuver");
    const fait = await rendre("j-j1", { ...FICHE_J, statutRelecture: "approved", aRelire: false });
    expect(fait).not.toContain("Approuver");
  });

  it("j- : les boutons suivent fiche.aRelire (règle partagée), pas le statut brut", async () => {
    const oui = await rendre("j-j1", { ...FICHE_J, aRelire: true });
    expect(oui).toContain("Approuver");
    expect(oui).toContain("Demander des modifications");
    // Même statut brut « pending », mais la règle partagée dit non (ex. job plus en needs_review).
    const non = await rendre("j-j1", { ...FICHE_J, statutRelecture: "pending", aRelire: false });
    expect(non).not.toContain("Approuver");
    expect(non).not.toContain("Demander des modifications");
  });

  it("s- prévu : sujet, mot-clé, date, angle ; aucun bouton « Changer la date »", async () => {
    const h = await rendre("s-E01", FICHE_S);
    expect(h).toContain("Comment former mon équipe ?");
    expect(h).toContain("formation ia");
    expect(h).toContain("5 janvier 2027");
    expect(h).toContain("Un angle");
    expect(h).not.toMatch(/Changer la date|Approuver/);
    expect(h.match(/<h1/g)).toHaveLength(1);
  });

  it("s- sans date (liste prioritaire) : aucune « Date prévue »", async () => {
    const h = await rendre("s-E01", {
      ...FICHE_S,
      sujet: { ...FICHE_S.sujet, prioritaire: true },
    });
    expect(h).not.toContain("Date prévue");
    expect(h).not.toContain("5 janvier 2027");
  });

  it("actualité et guide : le composant de la page publique, un seul h1, gabarits v2 éteints compris", async () => {
    process.env.BLOG_GABARITS_V2 = "false";
    const news = { ...FICHE_A, view: { ...VUE, isNews: true } };
    const breve = await rendre("a-123", {
      ...news,
      actualite: { title: "La brève", slug: "la-breve" },
    });
    expect(breve.match(/<h1[^>]*>[^<]*/g)).toEqual(["<h1>La brève"]);
    const guide = await rendre("a-123", { ...FICHE_A, guide: { title: "Le guide", slug: "g" } });
    expect(guide.match(/<h1[^>]*>[^<]*/g)).toEqual(["<h1>Le guide"]);
    const illisible = await rendre("a-123", news);
    expect(illisible).toContain("Aperçu indisponible");
    expect(illisible).toContain('href="/fr/blog/mon-article"');
    expect(illisible.match(/<h1/g)).toHaveLength(1);
  });
});

describe("fiche d'un contenu : « Publier quand même » (super_admin)", () => {
  const lien = 'href="/fr/pfx/contenus/relire#fiche-rq9"';
  const aRelire = { ...FICHE_J, relectureId: "rq9" };
  const quarantaine = { ...aRelire, aRelire: false, quarantaine: true };

  it("à relire ou en quarantaine : lien vers la liste", async () => {
    expect(await rendre("j-j1", aRelire)).toContain(lien);
    const h = await rendre("j-j1", quarantaine);
    expect(h).toContain(lien);
    expect(h).toContain("en quarantaine");
    expect(h).not.toContain("plus à relire");
  });

  it("autre rôle : aucun lien", async () => {
    expect(await rendre("j-j1", quarantaine, "admin")).not.toContain(lien);
  });
});

describe("fiche d'un contenu : barre de décision", () => {
  const PLEINE = {
    ...FICHE_J,
    relectureId: "r1",
    versions: [
      {
        index: 0,
        enregistreeLe: "2026-12-30T10:00:00Z",
        note: 80,
        titre: "Avant",
        extrait: "Ancien",
      },
    ],
    nonTraites: ["Ajouter un exemple"],
    historique: { reviseLe: null, visibleGoogleLe: null, notes: "[correction à la main] x" },
  };

  it("propose corriger, écarter, version d'avant et historique, sans l'ancien écran", async () => {
    const html = await rendre("j-j1", PLEINE);
    for (const t of [
      "Approuver",
      "Demander des modifications",
      "Corriger un passage",
      "Écarter",
      "Version d&#x27;avant",
      "Historique",
      "Points non traités",
      "Remettre cette version",
    ]) {
      expect(html).toContain(t);
    }
    expect(html).not.toContain("content-gen");
    expect(html).toContain(`name="empreinteTexte" value="${"e".repeat(64)}"`);
    expect(html).toContain('name="versionDu" value="2026-12-30T10:00:00Z"');
  });

  it("lecteur : le texte et les versions se lisent, aucun bouton", async () => {
    const html = await rendre("j-j1", PLEINE, "reader");
    expect(html).toContain("Version d&#x27;avant");
    expect(html).not.toContain("<button");
  });
});

describe("fiche d'un article : gestes", () => {
  const DONNEES = {
    id: "art1",
    statut: "published",
    surGoogle: true,
    majVue: "2026-12-30T10:00:00.000Z",
    titre: "Mon article",
    slug: "mon-article",
    extrait: "",
    metaTitre: "",
    metaDescription: "",
    corps: "<p>Corps</p>",
    horsCorps: [],
  };

  it("en ligne : corriger, retirer de Google, retirer du site, sans suppression", async () => {
    gestesMock.mockResolvedValue(DONNEES);
    const html = await rendre("a-art1", FICHE_A);
    for (const t of ["Corriger le texte", "Retirer de Google", "Retirer du site"]) {
      expect(html).toContain(t);
    }
    expect(html).not.toContain("Remettre en ligne");
    expect(html).not.toContain("Supprimer");
  });

  it("retiré : remettre en ligne, sans aperçu ni lien vers le site", async () => {
    gestesMock.mockResolvedValue({ ...DONNEES, statut: "archived", surGoogle: false });
    const html = await rendre("a-art1", { genre: "r", titre: "Mon article", famille: "guide" });
    expect(html).toContain("Remettre en ligne");
    expect(html).not.toContain("Retirer du site");
    expect(html).not.toContain("Voir sur le site");
  });

  it("lecteur : aucun geste ; lecture en panne : « indisponibles »", async () => {
    gestesMock.mockClear();
    const html = await rendre("a-art1", FICHE_A, "reader");
    expect(html).not.toContain("Retirer du site");
    expect(gestesMock).not.toHaveBeenCalled();
    gestesMock.mockRejectedValue(new Error("base"));
    expect(await rendre("a-art1", FICHE_A)).toContain("Gestes indisponibles");
  });
});

describe("fiche : corrections après relecture", () => {
  const base = { ...FICHE_J, aRelire: false, relectureId: "rq1" };

  it.each([
    ["cancelled", "a été annulé"],
    ["failed", "est en panne"],
    ["quarantined_critical", "en quarantaine"],
  ])(
    "génération %s : phrase propre à l'état, pas de « Corriger un passage »",
    async (statut, p) => {
      const h = await rendre("j-j1", { ...base, statutJob: statut }, "admin");
      expect(h).toContain(p);
      expect(h).not.toContain("Corriger un passage");
      expect(h).toContain("Écarter");
    },
  );

  it("à relire : « Corriger un passage » est offert", async () => {
    expect(await rendre("j-j1", { ...FICHE_J, relectureId: "rq1" })).toContain(
      "Corriger un passage",
    );
  });
});

describe("fiche : « Relancez-le depuis En panne » seulement quand c'est possible", () => {
  const base = { ...FICHE_J, aRelire: false, relectureId: "rq1", statutJob: "failed" };
  const PHRASE = "Relancez-le depuis « À relire », rubrique « En panne »";

  it("dans « En panne » et relançable : la phrase", async () => {
    expect(await rendre("j-j1", { ...base, relance: { sorte: "en-panne" } })).toContain(PHRASE);
  });

  it("sujet du plan : Réglages, Rythme", async () => {
    const h = await rendre("j-j1", { ...base, relance: { sorte: "rythme" } });
    expect(h).not.toContain(PHRASE);
    expect(h).toContain('href="/fr/pfx/contenus/reglages/rythme"');
  });

  it("échec ancien : fiche de sa campagne ; campagne en pause : la reprendre", async () => {
    for (const [sorte, mot] of [
      ["campagne", "depuis la fiche de sa campagne"],
      ["campagne-en-pause", "reprenez-la"],
    ]) {
      const h = await rendre("j-j1", { ...base, relance: { sorte, campagneId: "c9" } });
      expect(h).not.toContain(PHRASE);
      expect(h).toContain(mot);
      expect(h).toContain('href="/fr/pfx/contenus/campagnes/c9"');
    }
  });

  it("rien ne permet de relancer : aucune promesse", async () => {
    const h = await rendre("j-j1", { ...base, relance: { sorte: "non" } });
    expect(h).not.toMatch(/Relancez|relancez-le/);
  });
});
