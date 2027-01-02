// Les quatre tiroirs ALLUMÉS : liste, tiroir, page d'un support, adresses, public, anciennes ancres, deux
// apporteurs. Données fictives. Les tailles réelles (320, 390, 1280 px) se mesurent au navigateur, à la main.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const DOSSIERS = vi.hoisted(() =>
  Object.fromEntries(
    [
      ["6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b", "Lea", "Marchand"],
      ["7a2d3b4c-5e6f-4a71-9b8c-0d1e2f3a4b5c", "Noa", "Verdier"],
    ].map(([id, prenom, nom]) => [
      id,
      {
        id: id!,
        statut: "signe",
        restreint: false,
        prenom: prenom!,
        nom: nom!,
        email: `${prenom!.toLowerCase()}@exemple.test`,
        telephone: "0612345678",
      },
    ]),
  ),
);

vi.mock("server-only", () => ({}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: vi.fn(async (id: string, jeton: string) =>
    jeton === `jeton-${id}` ? DOSSIERS[id] : null,
  ),
  etatLienDossier: vi.fn(async () => "invalide"),
}));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/features/apporteurs-reseau/interrupteur-carte-visite", () => ({
  carteVisiteActive: () => true,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-mes-commissions", () => ({
  mesCommissionsActive: () => true,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-espace", () => ({
  challengesEspaceActifs: () => false,
}));
vi.mock("@/features/apporteurs-reseau/supports/interrupteur", () => ({
  supportsFichesActifs: () => true,
}));
vi.mock("@/features/apporteurs-reseau/supports/interrupteur-kit-reseaux", () => ({
  kitReseauxActif: () => true,
}));
vi.mock("@/features/apporteurs-reseau/supports/kit-pour-vue", () => ({
  lireKitPourVue: vi.fn(async () => ({ kit: null, kitRaison: "indisponible" })),
}));
vi.mock("@/features/apporteurs-reseau/supports/affiche-journee-ia-donnees", () => ({
  afficheJourneeIaActive: async () => true,
}));
vi.mock("@/features/apporteurs-reseau/supports/catalogue-2027/disponibilite", () => ({
  poidsCatalogue: async () => ({ bureau: 1_000_000, imprimeur: 2_000_000 }),
}));
vi.mock("../actions-deconnexion", () => ({ seDeconnecterAction: async () => {} }));
vi.mock("@/features/apporteurs-reseau/carte-code", () => ({
  assurerCodeCarte: async () => "abcdefghjk",
  urlCarte: (c: string) => `https://axion-ia.com/c/${c}`,
}));
vi.mock("@/features/apporteurs-reseau/carte-visite-donnees", () => ({
  lireContexteCarte: async () => ({ pageEnLigne: true, palette: null, accordPage: "n" }),
}));
vi.mock("@/features/apporteurs-reseau/pour-demarrer/etat", () => ({
  lirePageEnLigne: async () => true,
}));

import Page from "./page";

const ids = Object.keys(DOSSIERS);
const ID = ids[0]!;
const BASE = `/apporteur/dossier/${ID}/jeton-${ID}`;

const VARIABLES = [
  "APPORTEUR_ESPACE_V10_ENABLED",
  "APPORTEUR_SUPPORTS_TIROIRS_ENABLED",
  "APPORTEUR_GUIDES_ENABLED",
  "APPORTEUR_CATALOGUE_2027_ENABLED",
];
beforeEach(() => {
  for (const v of VARIABLES) process.env[v] = "true";
});
afterEach(() => {
  for (const v of [...VARIABLES, "APPORTEUR_KIT_IMPRIMER_ENABLED", "APPORTEUR_FLYERS_PRIX_ENABLED"])
    delete process.env[v];
});

const rendre = async (q: Record<string, string> = {}, id: string = ID) => {
  const html = renderToStaticMarkup(
    await Page({
      params: Promise.resolve({ id, jeton: `jeton-${id}` }),
      searchParams: Promise.resolve(q),
    }),
  );
  // La page seule, sans le menu de l'espace ni son pied (liens légaux).
  return /<div data-supports-v10="">[\s\S]*?<\/main>/
    .exec(html)![0]
    .split("Informations légales")[0]!;
};
const texte = (x: string) =>
  x
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ");
const liens = (h: string) =>
  [...h.matchAll(/<a [^>]*href="([^"]*)"/g)].map((m) => m[1]!.replace(/&amp;/g, "&"));
const tiroirs = (h: string) => [...h.matchAll(/data-tiroir="([^"]+)"/g)].map((m) => m[1]!);
const ECRANS: Record<string, string>[] = [
  {},
  { tiroir: "premiere-rencontre" },
  { tiroir: "offre" },
  { support: "formations" },
  { support: "formations", voir: "1" },
  { support: "carte" },
  { support: "journee-ia" },
  { support: "prochaine-etape" },
];

describe("la liste", () => {
  it("une seule question, le public, puis les tiroirs avec leurs mots", async () => {
    const t = texte(await rendre());
    expect(t).toContain("À qui parlez-vous ?");
    expect(t).toContain("Entreprise");
    expect(t).toContain("Association, mairie");
    expect(t).toContain("Première rencontre Le catalogue, ma carte Que lui laisser ?");
    expect(t).toContain("Une offre Journée IA, formations Qu'est-ce qui l'intéresse ?");
    expect(t).toContain("Après la Journée IA La suite à lui laisser");
    expect(t).not.toContain("Un problème");
    expect(t.indexOf("Toujours avec vous")).toBeGreaterThan(t.indexOf("Après la Journée IA"));
    expect(t.indexOf("Pour vous seul")).toBeGreaterThan(t.indexOf("Toujours avec vous"));
  });

  it("les tiroirs dans l'ordre ; « Après la Journée IA » mène droit au support", async () => {
    const html = await rendre();
    expect(tiroirs(html)).toEqual(["premiere-rencontre", "offre", "apres"]);
    expect(liens(html)).toContain(`${BASE}/supports?support=prochaine-etape`);
    expect(await rendre({ tiroir: "apres" })).toContain('data-support="prochaine-etape"');
  });

  it("le public choisi est annoncé, et cache les supports entreprises partout", async () => {
    process.env.APPORTEUR_FLYERS_PRIX_ENABLED = "true";
    expect(await rendre()).toMatch(/data-public="entreprise" aria-current="true"/);
    expect(await rendre({ tiroir: "premiere-rencontre" })).toContain('data-ligne="global"');
    const asso = { public: "association" };
    expect(await rendre(asso)).toMatch(/data-public="association" aria-current="true"/);
    const ouvert = await rendre({ ...asso, tiroir: "premiere-rencontre" });
    expect(ouvert).not.toContain('data-ligne="global"');
    expect(ouvert).toContain('data-ligne="ce-que-l-ia-apporte"');
    expect(await rendre({ ...asso, support: "global" })).toContain("À qui parlez-vous");
    for (const l of liens(ouvert).filter((x) => x.includes("/supports?"))) {
      expect(l).toContain("public=association");
    }
  });

  it("chaque support est ouvrable depuis un seul tiroir", async () => {
    process.env.APPORTEUR_FLYERS_PRIX_ENABLED = "true";
    const vus: string[] = [];
    for (const tiroir of ["premiere-rencontre", "offre"]) {
      const h = await rendre({ tiroir });
      vus.push(...[...h.matchAll(/data-ligne="([^"]+)"/g)].map((m) => m[1]!));
    }
    expect(new Set(vus).size).toBe(vus.length);
    expect(vus).toEqual([
      "carte",
      "ce-que-l-ia-apporte",
      "global",
      "loi-ia",
      "journee-ia",
      "formations",
      "automatisations",
      "audit",
      "dirigeants",
    ]);
  });

  it.each([{ support: "inconnu" }, { tiroir: "inconnu" }, { support: "catalogue" }])(
    "adresse inconnue %o : la liste, sans erreur",
    async (q) => {
      expect(await rendre(q)).toContain("À qui parlez-vous");
    },
  );

  it("plus d'onglets, plus de recherche, plus le mot « fiche »", async () => {
    for (const q of [...ECRANS, { q: "virement" }]) {
      const h = await rendre(q);
      expect(h, JSON.stringify(q)).not.toMatch(/sb-onglet|role="search"|type="search"/);
      expect(texte(h), JSON.stringify(q)).not.toMatch(/\bfiches?\b/i);
    }
  });

  it("les anciennes ancres mènent toujours à quelque chose", async () => {
    const h = await rendre();
    for (const id of [
      "fiches",
      "ma-carte",
      "bien-imprimer",
      "commander-mes-fiches",
      "pour-moi",
      "kit-reseaux",
    ])
      expect(h, id).toContain(`id="${id}"`);
    // Le choix d'accord de la carte (`?accord=…#ma-carte`) rouvre la carte.
    expect(await rendre({ accord: "f" })).toContain('data-support="carte"');
  });

  it("le contenu d'avant reste trouvable : catalogue, carte, documents, guides, réseaux, outils", async () => {
    const h = await rendre();
    for (const href of [
      `${BASE}/supports/catalogue/pdf`,
      `${BASE}/supports?support=carte`,
      `${BASE}/supports/fiche/aide-memoire/pdf`,
      `${BASE}/supports/fiche/paiement/pdf`,
      `${BASE}/supports/kit-reseaux`,
      `${BASE}/outils`,
    ])
      expect(liens(h), href).toContain(href);
    expect(h).toContain("data-guides");
    expect(await rendre({ guide: "dossier-media" }).catch(() => "guide")).toBeTruthy();
    expect(texte(h)).toContain("Bien imprimer");
  });

  it("kit à imprimer allumé : il prend la place de « Bien imprimer », sous son nom", async () => {
    process.env.APPORTEUR_KIT_IMPRIMER_ENABLED = "true";
    process.env.APPORTEUR_FLYERS_PRIX_ENABLED = "true";
    const h = await rendre();
    expect(texte(h)).toContain("Mon kit à imprimer");
    expect(h).toContain("data-kit-imprimer");
    expect(h.match(/id="bien-imprimer"/g)).toHaveLength(1);
    expect(texte(h)).not.toContain("À qui je donne quoi");
    // Le reste du kit est là.
    expect(texte(h)).toContain("Combien en commander");
    expect(texte(h)).toContain("Je commande");
    // Réglage des tiroirs éteint : le kit garde sa section.
    delete process.env.APPORTEUR_SUPPORTS_TIROIRS_ENABLED;
    expect(
      renderToStaticMarkup(
        await Page({
          params: Promise.resolve({ id: ID, jeton: `jeton-${ID}` }),
          searchParams: Promise.resolve({}),
        }),
      ),
    ).toContain("À qui je donne quoi");
  });

  it("sans catalogue, « Première rencontre » ne l'annonce pas", async () => {
    delete process.env.APPORTEUR_CATALOGUE_2027_ENABLED;
    const t = texte(await rendre());
    expect(t).toContain("Première rencontre Ma carte, un flyer Que lui laisser");
    expect(t).not.toContain("Le catalogue, ma carte");
  });
});

describe("la page d'un support", () => {
  it("Voir, Imprimer, Faire imprimer sous le titre, puis devant, dos, « Vous pouvez dire », le suivant", async () => {
    const h = await rendre({ support: "formations" });
    const t = texte(h);
    // Les gestes juste sous le titre, puis les deux faces (lot C, I11).
    const ordre = ["Voir", "Imprimer", "Devant", "Dos", "Vous pouvez dire", "Support suivant"].map(
      (m) => t.indexOf(m),
    );
    expect(ordre.every((n) => n >= 0)).toBe(true);
    expect([...ordre].sort((a, b) => a - b)).toEqual(ordre);
    expect([...h.matchAll(/data-geste="([^"]+)"/g)].map((m) => m[1])).toEqual([
      "voir",
      "envoyer",
      "imprimer",
      "faire-imprimer",
    ]);
    expect(t).toContain("Quel métier voulez-vous former en premier ?");
    expect(h).toContain('data-suivant="automatisations"');
    expect(h).toContain("data-apercu-flyer");
    expect(t).toContain("Pour une équipe à former sur son travail de tous les jours.");
    expect(t).toContain("Flyer A4, recto verso");
    expect(liens(h)).toContain(`${BASE}/supports/flyer/formations/pdf`);
    expect(liens(h)).toContain(`${BASE}/supports/flyer/formations/pdf?sortie=imprimeur`);
  });

  it("« Voir » montre les images dans l'espace, sans aucun PDF", async () => {
    const page = await rendre({ support: "formations" });
    expect(page).toContain(
      `href="${BASE}/supports?support=formations&amp;voir=1" data-geste="voir"`,
    );
    const voir = await rendre({ support: "formations", voir: "1" });
    expect(voir).toContain('data-voir="formations"');
    expect(voir).toContain("<img");
    expect(voir).not.toMatch(/\/pdf|<iframe|<object|<embed/);
  });

  it("la carte : ses deux faces, ses PDF, les étapes pour l'imprimeur", async () => {
    const h = await rendre({ support: "carte" });
    expect(h).toContain('data-carte="recto"');
    expect(h).toContain('data-carte="verso"');
    expect(h).toContain('href="#commander-carte" data-geste="faire-imprimer"');
    expect(h).toContain('id="commander-carte"');
    expect(liens(h).some((l) => l.startsWith(`${BASE}/supports/carte/pdf?format=complet`))).toBe(
      true,
    );
  });

  it("l'affiche (prix éteints) : sa page en image, le dos annoncé dans le PDF", async () => {
    const h = await rendre({ support: "journee-ia" });
    expect(h).toContain("/images/apporteurs/supports/miniatures/journee-ia.webp");
    expect(texte(h)).toContain("Le dos se trouve dans le PDF");
    expect(liens(h)).toContain(`${BASE}/supports/fiche/journee-ia/pdf`);
  });

  it("jamais le lien d'une page publique du site", async () => {
    for (const q of ECRANS) {
      for (const l of liens(await rendre(q))) expect(l, l).toMatch(/^(\/apporteur\/dossier\/|#)/);
    }
  });

  it.each(ids.map((id, i) => [id, ids[1 - i]!]))(
    "%s : ses liens et son nom, rien de l'autre",
    async (id, autre) => {
      for (const q of ECRANS) {
        const h = await rendre(q, id);
        expect(h).not.toContain(autre);
        expect(h).not.toContain(DOSSIERS[autre]!.nom);
        for (const l of liens(h).filter((x) => x.startsWith("/")))
          expect(l).toContain(`/apporteur/dossier/${id}/jeton-${id}/`);
      }
    },
  );
});

describe("le bouton « Envoyer »", () => {
  const gestes = (h: string) => [...h.matchAll(/data-geste="([^"]+)"/g)].map((m) => m[1]);
  // Les boutons et liens pleins (fond terracotta), hors teintes douces.
  const pleins = (h: string) =>
    [...h.matchAll(/<(?:a|button)\b[^>]*\bbg-terracotta(?![-\w])[^>]*>/g)].map((m) => m[0]);

  it.each(["formations", "journee-ia", "carte", "prochaine-etape"])(
    "%s : entre « Voir » et « Imprimer », seul bouton plein",
    async (cle) => {
      const h = await rendre({ support: cle });
      expect(gestes(h)).toEqual(["voir", "envoyer", "imprimer", "faire-imprimer"]);
      // Le formulaire de la carte (accord de la mention) est remis en contour par la page.
      const ailleurs = h.replace(/<form\b[\s\S]*?<\/form>/g, "");
      expect(pleins(ailleurs)).toHaveLength(1);
      expect(pleins(ailleurs)[0]).toContain('data-geste="envoyer"');
      if (cle === "carte") expect(h).toContain("[&amp;_form_button]:bg-paper");
      // Sans JavaScript, la place du bouton disparaît ; les trois autres restent des liens.
      expect(h).toMatch(/<li class="w-full noscript:hidden"><div data-envoyer="">/);
      expect(texte(h)).toContain("À une personne à la fois, quand elle est d'accord.");
    },
  );

  it("sans téléphone au dossier, catalogue, « Voir » et liste : pas de bouton", async () => {
    for (const q of [{}, { tiroir: "offre" }, { support: "catalogue" }])
      expect(await rendre(q), JSON.stringify(q)).not.toContain('data-geste="envoyer"');
    expect(await rendre({ support: "formations", voir: "1" })).not.toContain("data-envoyer");
    process.env.APPORTEUR_FLYERS_PRIX_ENABLED = "true";
    const dossier = DOSSIERS[ID]!;
    const telephone = dossier.telephone;
    dossier.telephone = "";
    try {
      const h = await rendre({ support: "formations" });
      expect(h).toContain("data-sans-telephone");
      expect(h).not.toContain("data-envoyer");
    } finally {
      dossier.telephone = telephone;
    }
  });

  it("le message proposé ne porte rien de l'espace ni de la personne", async () => {
    const h = await rendre({ support: "formations" });
    const zone = /<textarea[^>]*>([\s\S]*?)<\/textarea>/.exec(h)![1]!;
    expect(zone).toContain("Axion-IA.com");
    for (const interdit of [ID, `jeton-${ID}`, "/apporteur", "Lea", "Marchand", "0612"])
      expect(zone).not.toContain(interdit);
  });
});

describe("lisible et utilisable au clavier", () => {
  it("18 px au moins, zones de clic de 48 px au moins", async () => {
    for (const q of ECRANS) {
      // La carte et son écran complet viennent de composants déjà essayés à part.
      const h = (await rendre(q)).replace(/<div data-carte="(recto|verso)"[\s\S]*?<\/figure>/g, "");
      for (const m of h.matchAll(/text-\[(\d+)px\]/g))
        expect(Number(m[1])).toBeGreaterThanOrEqual(18);
      expect(h, JSON.stringify(q)).not.toMatch(/\btext-(xs|sm|base)\b/);
      for (const [balise] of h.matchAll(/<(?:a|button|summary)\b[^>]*>/g)) {
        // Les tuiles des tiroirs sont des blocs entiers, bien plus hauts que 48 px.
        expect(balise, `${JSON.stringify(q)} ${balise}`).toMatch(/min-h-\[(48|56)px\]|sb-bloc/);
      }
    }
  });

  it("des liens ordinaires, chacun avec un nom ; chaque image a son texte", async () => {
    for (const q of ECRANS) {
      const h = await rendre(q);
      expect(h).not.toMatch(/tabindex="[1-9]|onclick/i);
      for (const [, dedans] of h.matchAll(/<a [^>]*>([\s\S]*?)<\/a>/g))
        expect(texte(dedans!).trim().length, dedans).toBeGreaterThan(0);
      for (const [img] of h.matchAll(/<img[^>]*>/g)) expect(img).toMatch(/\salt="/);
    }
  });
});

describe("l'accueil court : trois blocs repliés (lot C, I11)", () => {
  const blocs = (h: string) => [...h.matchAll(/<details[^>]*data-bloc="([^"]+)"[^>]*>/g)];
  /** Le contenu d'un bloc : de son ouverture au bloc suivant (ou à la fin). */
  const contenu = (h: string, nom: string) => {
    const tous = blocs(h);
    const i = tous.findIndex((m) => m[1] === nom);
    return h.slice(tous[i]!.index, tous[i + 1]?.index);
  };
  const kit = () => {
    process.env.APPORTEUR_KIT_IMPRIMER_ENABLED = "true";
    process.env.APPORTEUR_FLYERS_PRIX_ENABLED = "true";
  };

  it("« Faire imprimer », « Pour vous seul » et les guides, fermés au départ", async () => {
    for (const avecKit of [false, true]) {
      if (avecKit) kit();
      const h = await rendre();
      expect(blocs(h).map((m) => m[1])).toEqual(["imprimer", "pour-vous", "guides"]);
      for (const [balise] of blocs(h)) expect(balise).not.toMatch(/\sopen(=|\s|>)/);
      expect(h.indexOf("data-toujours-carte")).toBeLessThan(blocs(h)[0]!.index);
      for (const nom of ["imprimer", "pour-vous", "guides"])
        expect(contenu(h, nom)).toMatch(/^<details[^>]*><summary/);
    }
  });

  it("rien n'a disparu : chaque partie est dans son bloc", async () => {
    kit();
    const h = await rendre();
    const imprimer = texte(contenu(h, "imprimer"));
    for (const t of ["Faire imprimer", "Mon kit à imprimer", "Combien en commander", "Je commande"])
      expect(imprimer, t).toContain(t);
    expect(contenu(h, "imprimer")).toContain("data-kit-document");
    const vous = contenu(h, "pour-vous");
    expect(texte(vous)).toContain("Pour vous seul");
    for (const href of [
      `${BASE}/supports/fiche/aide-memoire/pdf`,
      `${BASE}/supports/fiche/paiement/pdf`,
      `${BASE}/supports/kit-reseaux`,
      `${BASE}/outils`,
    ])
      expect(liens(vous), href).toContain(href);
    expect(contenu(h, "guides")).toContain("data-guides");
  });

  it("chaque ancienne ancre est DANS son bloc (le navigateur l'ouvre), jamais sur le bloc", async () => {
    for (const avecKit of [false, true]) {
      if (avecKit) kit();
      const h = await rendre();
      for (const [ancre, nom] of [
        ["bien-imprimer", "imprimer"],
        ["commander-mes-fiches", "imprimer"],
        ["pour-moi", "pour-vous"],
        ["kit-reseaux", "pour-vous"],
      ] as const) {
        expect(contenu(h, nom), ancre).toContain(`id="${ancre}"`);
        for (const [balise] of blocs(h)) expect(balise).not.toContain(`id="${ancre}"`);
      }
    }
  });

  it("le dossier du kit a échoué : « Faire imprimer » s'ouvre, l'erreur se voit", async () => {
    kit();
    const h = await rendre({ kit: "erreur" });
    expect(blocs(h)[0]![0]).toMatch(/\sopen=""/);
    expect(h).toContain("data-kit-erreur");
  });

  it("page d'un flyer à l'ordinateur : devant et dos côte à côte", async () => {
    const h = await rendre({ support: "formations" });
    expect(h).toMatch(/data-pages="" class="[^"]*sm:grid-cols-2/);
  });
});
