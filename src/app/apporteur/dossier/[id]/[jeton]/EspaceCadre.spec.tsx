// Le cadre de l'espace apporteur : onglets visibles, liens, déconnexion et
// vocabulaire interdit. Rendu serveur (renderToStaticMarkup), sans navigateur.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ commissions: true, challenges: true, carte: false }));

// L'action serveur simulée porte `$$FORM_ACTION` : React s'en sert pour écrire
// l'attribut `action` du formulaire rendu. Le marqueur qui en sort prouve que le
// composant transmet bien `seDeconnecterAction` (et non un « # » quelconque).
const ACTION_DECONNEXION = vi.hoisted(() => {
  const marqueur = "/__se-deconnecter";
  return {
    marqueur,
    seDeconnecterAction: Object.assign(
      vi.fn(async () => {}),
      {
        $$FORM_ACTION: () => ({ action: marqueur }),
      },
    ),
  };
});

vi.mock("@/features/apporteurs-reseau/interrupteur-mes-commissions", () => ({
  mesCommissionsActive: () => h.commissions,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-espace", () => ({
  challengesEspaceActifs: () => h.challenges,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-carte-visite", () => ({
  carteVisiteActive: () => h.carte,
}));
// L'action serveur parle à la base : le cadre n'a besoin que d'un formulaire.
vi.mock("./actions-deconnexion", () => ({
  seDeconnecterAction: ACTION_DECONNEXION.seDeconnecterAction,
}));

import { EspaceCadre, ongletsVisibles } from "./EspaceCadre";
import { ONGLETS, TEXTES_ESPACE, type Onglet } from "./textes-espace";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const JETON = "jeton-valide";
const BASE = `/apporteur/dossier/${ID}/${JETON}`;

/** F7 n'est pas encore livrée : liste locale des mots bannis de l'espace. */
const INTERDITS_ESPACE = [
  "moyenne",
  "classement",
  "rang",
  "salarié",
  // Les deux interdits nommés par l'en-tête de `textes-espace.ts` (« aucun mot de
  // pression ni de subordination ») : la subordination, et l'obligation qui la porte.
  "subordination",
  "pression",
  "obligation",
  "comparaison",
  "comparer",
  "comparatif",
  // Interdits de communication de Will : jamais le nom de la ville, jamais « aucun gain garanti ».
  "grenoble",
  "aucun gain garanti",
];

/** L'adresse de chaque onglet, sous l'espace personnel (id + jeton). */
const CHEMINS: Record<Onglet, string> = {
  accueil: BASE,
  entreprises: `${BASE}/entreprises`,
  mapage: `${BASE}/ma-page`,
  commissions: `${BASE}/mes-commissions`,
  stats: `${BASE}/stats`,
  challenge: `${BASE}/challenge`,
  documents: `${BASE}/documents`,
  supports: `${BASE}/supports`,
  factures: `${BASE}/factures`,
  aide: `${BASE}/aide`,
};

const rendre = (actif: Onglet = "accueil", prenom = "Ana"): string =>
  renderToStaticMarkup(
    <EspaceCadre
      actif={actif}
      base={BASE}
      id={ID}
      jeton={JETON}
      prenom={prenom}
      titre="Bonjour Ana"
    >
      <p>Contenu de la page</p>
    </EspaceCadre>,
  );

/** Rend le HTML dans le document jsdom de la suite. */
const analyser = (html: string): Document => {
  document.body.innerHTML = html;
  return document;
};

/** La barre du bas : le seul <nav> hors de l'aside. */
const barreDuBas = (doc: Document): Element => {
  const nav = [...doc.querySelectorAll("nav")].find((n) => n.closest("aside") === null);
  if (!nav) throw new Error("Barre du bas introuvable");
  return nav;
};

/** Vrai si `mot` apparaît comme mot entier, pluriels et formes fléchies compris. */
const contientMot = (texte: string, mot: string): boolean =>
  new RegExp(`(^|[^\\p{L}])${mot}\\p{L}*([^\\p{L}]|$)`, "iu").test(texte);

/** Toutes les valeurs d'attributs du document : le vocabulaire s'y lit aussi. */
const valeursAttributs = (doc: Document): string[] =>
  [...doc.querySelectorAll("*")].flatMap((el) => Array.from(el.attributes).map((a) => a.value));

beforeEach(() => {
  h.commissions = true;
  h.challenges = true;
  h.carte = false;
  document.body.innerHTML = "";
});

describe("ongletsVisibles", () => {
  it("suit les deux interrupteurs, dans l'ordre du menu", () => {
    expect(ongletsVisibles()).toEqual([
      "accueil",
      "entreprises",
      "mapage",
      "commissions",
      "stats",
      "challenge",
      "documents",
      "factures",
      "aide",
    ]);
    h.commissions = false;
    expect(ongletsVisibles()).toEqual([
      "accueil",
      "entreprises",
      "mapage",
      "challenge",
      "documents",
      "aide",
    ]);
    h.commissions = true;
    h.challenges = false;
    expect(ongletsVisibles()).toEqual([
      "accueil",
      "entreprises",
      "mapage",
      "commissions",
      "stats",
      "documents",
      "factures",
      "aide",
    ]);
    // Les deux interrupteurs éteints : ni commissions, ni stats, ni factures, ni challenge.
    h.commissions = false;
    expect(ongletsVisibles()).toEqual(["accueil", "entreprises", "mapage", "documents", "aide"]);
  });
});

describe("l'onglet Supports (carte de visite)", () => {
  it("absent tant que l'interrupteur est éteint", () => {
    expect(ongletsVisibles()).not.toContain("supports");
    expect(rendre()).not.toContain(`${BASE}/supports`);
  });
  it("allumé : juste après « documents », dans la colonne d'ordinateur", () => {
    h.carte = true;
    const o = ongletsVisibles();
    expect(o[o.indexOf("documents") + 1]).toBe("supports");
    const aside = [...analyser(rendre()).querySelectorAll("aside nav a")].map((a) =>
      a.getAttribute("href"),
    );
    expect(aside).toContain(`${BASE}/supports`);
  });
  it("jamais dans la barre du bas : elle garde six liens au plus (deux rangées de trois à 320 px)", () => {
    h.carte = true;
    const doc = analyser(rendre());
    expect(barreDuBas(doc).querySelectorAll("a").length).toBeLessThanOrEqual(6);
    expect(barreDuBas(doc).innerHTML).not.toContain("/supports");
  });
});

describe("menu et onglets", () => {
  it("(a) l'aside fige la liste exacte des liens pour les quatre combinaisons", () => {
    const cas: Array<{ commissions: boolean; challenges: boolean; onglets: Onglet[] }> = [
      {
        commissions: true,
        challenges: true,
        onglets: [
          "accueil",
          "entreprises",
          "mapage",
          "commissions",
          "stats",
          "challenge",
          "documents",
          "factures",
          "aide",
        ],
      },
      {
        commissions: false,
        challenges: true,
        onglets: ["accueil", "entreprises", "mapage", "challenge", "documents", "aide"],
      },
      {
        commissions: true,
        challenges: false,
        onglets: [
          "accueil",
          "entreprises",
          "mapage",
          "commissions",
          "stats",
          "documents",
          "factures",
          "aide",
        ],
      },
      {
        commissions: false,
        challenges: false,
        onglets: ["accueil", "entreprises", "mapage", "documents", "aide"],
      },
    ];

    for (const c of cas) {
      h.commissions = c.commissions;
      h.challenges = c.challenges;
      const contexte = `commissions=${c.commissions}, challenges=${c.challenges}`;
      const liens = [...analyser(rendre()).querySelectorAll("aside nav a")];
      expect(
        liens.map((a) => a.textContent?.trim()),
        contexte,
      ).toEqual(c.onglets.map((o) => ONGLETS[o]));
      expect(
        liens.map((a) => a.getAttribute("href")),
        contexte,
      ).toEqual(c.onglets.map((o) => CHEMINS[o]));
    }
  });

  it("(b) l'onglet actif porte aria-current dans l'aside et dans la barre du bas", () => {
    const doc = analyser(rendre("stats"));
    const actifs = [...doc.querySelectorAll('a[aria-current="page"]')];
    expect(actifs).toHaveLength(2);
    expect(actifs.every((a) => a.getAttribute("href") === `${BASE}/stats`)).toBe(true);
    expect(doc.querySelector('aside a[aria-current="page"]')).not.toBeNull();
    expect(barreDuBas(doc).querySelector('a[aria-current="page"]')).not.toBeNull();
  });

  it("(c) mes-commissions éteint : ni mes-commissions, ni stats, ni factures", () => {
    h.commissions = false;
    const html = rendre();
    expect(html).not.toContain(`${BASE}/mes-commissions`);
    expect(html).not.toContain(`${BASE}/stats`);
    expect(html).not.toContain(`${BASE}/factures`);
  });

  it("(d) challenge éteint : aucun lien challenge", () => {
    h.challenges = false;
    expect(rendre()).not.toContain(`${BASE}/challenge`);
  });

  it("(f) la barre du bas a au plus six liens", () => {
    const doc = analyser(rendre());
    expect(barreDuBas(doc).querySelectorAll("a").length).toBeLessThanOrEqual(6);
  });

  it("(f bis) les deux nav portent le nom accessible TEXTES_ESPACE.menu", () => {
    const doc = analyser(rendre());
    const navs = [...doc.querySelectorAll("nav")];
    expect(navs).toHaveLength(2);
    expect(navs.map((n) => n.getAttribute("aria-label"))).toEqual([
      TEXTES_ESPACE.menu,
      TEXTES_ESPACE.menu,
    ]);
    // L'un est la colonne d'ordinateur (dans l'aside), l'autre la barre du bas.
    expect(navs[0]?.closest("aside")?.tagName).toBe("ASIDE");
    expect(navs[1]).toBe(barreDuBas(doc));
  });

  it("(g) « Ma page web » : colonne d'ordinateur, icône d'en-tête entre Factures et Aide, jamais dans la barre du bas", () => {
    const doc = analyser(rendre());
    const aside = [...doc.querySelectorAll("aside nav a")].map((a) => a.textContent?.trim());
    expect(aside).toContain("Ma page web");
    expect(barreDuBas(doc).textContent).not.toContain("Ma page web");
    const icones = [...doc.querySelectorAll("header a")].map((a) => a.getAttribute("aria-label"));
    expect(icones).toEqual(["Factures", "Ma page web", "Aide"]);
    expect(barreDuBas(doc).querySelectorAll("a")).toHaveLength(6);
  });

  it("(b bis) la barre du bas fige la liste exacte des onglets pour chaque combinaison", () => {
    const cas = [
      {
        commissions: true,
        challenges: true,
        libelles: ["Accueil", "Entreprises", "Commissions", "Stats", "Challenge", "Documents"],
        hrefs: [
          BASE,
          `${BASE}/entreprises`,
          `${BASE}/mes-commissions`,
          `${BASE}/stats`,
          `${BASE}/challenge`,
          `${BASE}/documents`,
        ],
      },
      {
        commissions: false,
        challenges: true,
        libelles: ["Accueil", "Entreprises", "Challenge", "Documents"],
        hrefs: [BASE, `${BASE}/entreprises`, `${BASE}/challenge`, `${BASE}/documents`],
      },
      {
        commissions: true,
        challenges: false,
        libelles: ["Accueil", "Entreprises", "Commissions", "Stats", "Documents"],
        hrefs: [
          BASE,
          `${BASE}/entreprises`,
          `${BASE}/mes-commissions`,
          `${BASE}/stats`,
          `${BASE}/documents`,
        ],
      },
      {
        commissions: false,
        challenges: false,
        libelles: ["Accueil", "Entreprises", "Documents"],
        hrefs: [BASE, `${BASE}/entreprises`, `${BASE}/documents`],
      },
    ];

    for (const c of cas) {
      h.commissions = c.commissions;
      h.challenges = c.challenges;
      const contexte = `commissions=${c.commissions}, challenges=${c.challenges}`;
      const liens = [...barreDuBas(analyser(rendre())).querySelectorAll("a")];
      expect(
        liens.map((a) => a.textContent?.trim()),
        contexte,
      ).toEqual(c.libelles);
      expect(
        liens.map((a) => a.getAttribute("href")),
        contexte,
      ).toEqual(c.hrefs);
    }
  });
});

describe("titre, contenu et en-tête", () => {
  it("(c bis) le titre « Bonjour Ana » est dans le h1 et le contenu dans main#contenu", () => {
    const doc = analyser(rendre());
    expect(doc.querySelector("main#contenu")).not.toBeNull();
    expect(doc.querySelector("main#contenu h1")?.textContent).toBe("Bonjour Ana");
    expect(doc.querySelector("main#contenu")?.textContent).toContain("Contenu de la page");
  });

  it("(e bis) l'en-tête rend les liens Factures, Aide et le bouton Quitter, sur les quatre combinaisons", () => {
    const cas: Array<{ commissions: boolean; challenges: boolean }> = [
      { commissions: true, challenges: true },
      { commissions: false, challenges: true },
      { commissions: true, challenges: false },
      { commissions: false, challenges: false },
    ];

    for (const c of cas) {
      h.commissions = c.commissions;
      h.challenges = c.challenges;
      const contexte = `commissions=${c.commissions}, challenges=${c.challenges}`;
      const entete = analyser(rendre()).querySelector("header");
      if (!entete) throw new Error("En-tête introuvable");

      // Factures suit « Mes commissions », Aide est toujours là, le challenge n'y paraît jamais.
      const attendus: Onglet[] = c.commissions
        ? ["factures", "mapage", "aide"]
        : ["mapage", "aide"];
      const liens = [...entete.querySelectorAll("a")];
      expect(
        liens.map((a) => a.getAttribute("href")),
        contexte,
      ).toEqual(attendus.map((o) => CHEMINS[o]));
      expect(
        liens.map((a) => a.getAttribute("aria-label")),
        contexte,
      ).toEqual(attendus.map((o) => ONGLETS[o]));

      const bouton = entete.querySelector("button");
      expect(bouton?.textContent?.trim(), contexte).toBe(TEXTES_ESPACE.quitterCourt);
      // WCAG 2.5.3 : le nom accessible est le texte visible « Quitter », sans aria-label.
      expect(bouton?.getAttribute("aria-label"), contexte).toBeNull();
    }
  });

  it("(d bis) l'initiale du prénom gère le prénom vide et les espaces autour", () => {
    const initiale = (prenom: string): string | null | undefined =>
      analyser(rendre("accueil", prenom)).querySelector('aside span[aria-hidden="true"]')
        ?.textContent;
    expect(initiale("")).toBe("·");
    expect(initiale(" ana ")).toBe("A");
  });
});

describe("déconnexion", () => {
  it("(e) un formulaire dans l'aside, l'autre dans l'en-tête, avec les champs cachés id et jeton", () => {
    const doc = analyser(rendre());
    const dansAside = doc.querySelector("aside form");
    const dansEntete = doc.querySelector("header form");
    if (!dansAside || !dansEntete) throw new Error("Formulaire de déconnexion introuvable");
    // Un FormDeconnexion par emplacement, dans cet ordre : aside puis en-tête.
    const formulaires = [...doc.querySelectorAll("form")];
    expect(formulaires).toHaveLength(2);
    expect(formulaires[0]).toBe(dansAside);
    expect(formulaires[1]).toBe(dansEntete);

    for (const [formulaire, libelle] of [
      [dansAside, TEXTES_ESPACE.quitter],
      [dansEntete, TEXTES_ESPACE.quitterCourt],
    ] as const) {
      const id = formulaire.querySelector<HTMLInputElement>('input[type="hidden"][name="id"]');
      const jeton = formulaire.querySelector<HTMLInputElement>(
        'input[type="hidden"][name="jeton"]',
      );
      expect(id?.value).toBe(ID);
      expect(jeton?.value).toBe(JETON);
      // Le nom accessible est le libellé visible (WCAG 2.5.3), jamais un aria-label.
      const bouton = formulaire.querySelector("button");
      expect(bouton?.textContent?.trim()).toBe(libelle);
      expect(bouton?.getAttribute("aria-label")).toBeNull();
    }
  });

  it("(h) les formulaires portent l'action seDeconnecterAction", () => {
    const doc = analyser(rendre());
    const formulaires = [...doc.querySelectorAll("form")];
    expect(formulaires.length).toBeGreaterThanOrEqual(2);
    for (const formulaire of formulaires) {
      // Une action « # » (ou toute autre valeur) ferait rougir cette assertion.
      expect(formulaire.getAttribute("action")).toBe(ACTION_DECONNEXION.marqueur);
    }
  });
});

describe("vocabulaire", () => {
  it("(g) ni le texte ni les valeurs d'attributs ne portent un mot de INTERDITS_ESPACE", () => {
    const doc = analyser(rendre());
    const texte = (doc.body.textContent ?? "").toLowerCase();
    for (const mot of INTERDITS_ESPACE) {
      expect(contientMot(texte, mot), mot).toBe(false);
    }
    // Les attributs (href, aria-label, class…) sont scannés comme le texte visible.
    for (const valeur of valeursAttributs(doc)) {
      for (const mot of INTERDITS_ESPACE) {
        expect(contientMot(valeur.toLowerCase(), mot), `${mot} dans « ${valeur} »`).toBe(false);
      }
    }
  });

  it("(g bis) les textes de textes-espace.ts sont propres et la marque est figée", () => {
    const textes: string[] = [
      ...Object.values(ONGLETS),
      ...Object.values(TEXTES_ESPACE).map((v) => (typeof v === "string" ? v : v("Ana"))),
    ];
    for (const texte of textes) {
      for (const mot of INTERDITS_ESPACE) {
        expect(contientMot(texte.toLowerCase(), mot), `${mot} dans « ${texte} »`).toBe(false);
      }
    }
    // La marque, avec son « · » : elle paraît entière deux fois (aside + en-tête).
    expect(TEXTES_ESPACE.marque).toBe("AXION·IA");
    expect(analyser(rendre()).body.textContent?.split(TEXTES_ESPACE.marque)).toHaveLength(3);
  });

  it("(g ter) les deux interdits nommés par textes-espace.ts sont dans la liste", () => {
    // « Aucun mot de pression ni de subordination ne doit y entrer » (textes-espace.ts).
    for (const mot of ["pression", "subordination"]) {
      expect(INTERDITS_ESPACE, `${mot} doit être dans INTERDITS_ESPACE`).toContain(mot);
    }
  });

  it("(a bis) contientMot attrape les pluriels et formes fléchies", () => {
    const cas: Array<[string, string]> = [
      ["les classements du mois", "classement"],
      ["des comparaisons chiffrées", "comparaison"],
      ["les rangs publiés", "rang"],
      ["des moyennes par équipe", "moyenne"],
      ["les salariés concernés", "salarié"],
    ];
    for (const [texte, mot] of cas) {
      expect(contientMot(texte, mot), `${mot} dans « ${texte} »`).toBe(true);
    }
    // Le radical reste ancré sur un début de mot : « orange » ne contient pas « rang ».
    expect(contientMot("une orange", "rang")).toBe(false);
  });

  it("(h bis) comparaison, comparer et comparatif sont interdits et détectés", () => {
    const doc = analyser(rendre());
    const texte = (doc.body.textContent ?? "").toLowerCase();
    for (const mot of ["comparaison", "comparer", "comparatif"]) {
      expect(INTERDITS_ESPACE, `${mot} doit être dans INTERDITS_ESPACE`).toContain(mot);
      // Rougit si l'un de ces mots (ou une forme fléchie) apparaît dans le cadre.
      expect(contientMot(texte, mot), mot).toBe(false);
    }
    expect(contientMot("une comparaison des profils", "comparaison")).toBe(true);
    expect(contientMot("comparer deux offres", "comparer")).toBe(true);
    expect(contientMot("un avantage comparatif", "comparatif")).toBe(true);
  });
});

describe("vue administrateur (contexte console)", () => {
  const BASE_CONSOLE = `/fr/gestion/apporteurs/${ID}/espace`;
  const rendreConsole = (actif: Onglet = "accueil", sansLien: readonly Onglet[] = []): string =>
    renderToStaticMarkup(
      <EspaceCadre
        actif={actif}
        base={BASE_CONSOLE}
        id={ID}
        prenom="Ana"
        titre="Bonjour Ana"
        contexte={{ mode: "console", id: ID, base: BASE_CONSOLE }}
        ongletsSansLien={sansLien}
      >
        <p>Contenu de la page</p>
      </EspaceCadre>,
    );

  it("ne rend aucun formulaire, aucun bouton, aucun champ", () => {
    const doc = analyser(rendreConsole());
    expect(doc.querySelectorAll("form, button, input, select, textarea")).toHaveLength(0);
    expect(rendreConsole()).not.toContain("<form");
  });

  it("ne rend ni jeton, ni chemin de l'espace de l'apporteur, ni déconnexion", () => {
    const html = rendreConsole();
    expect(html).not.toContain('name="jeton"');
    expect(html).not.toContain(JETON);
    expect(html).not.toContain("/apporteur/dossier/");
    expect(html).not.toContain(TEXTES_ESPACE.quitter);
    expect(html).not.toContain(TEXTES_ESPACE.quitterCourt);
  });

  it("même si un jeton est transmis par erreur, il n'est jamais rendu", () => {
    const html = renderToStaticMarkup(
      <EspaceCadre
        actif="accueil"
        base={BASE_CONSOLE}
        id={ID}
        jeton={JETON}
        prenom="Ana"
        titre="Bonjour Ana"
        contexte={{ mode: "console", id: ID, base: BASE_CONSOLE }}
      >
        <p>x</p>
      </EspaceCadre>,
    );
    expect(html).not.toContain(JETON);
    expect(html).not.toContain("<form");
  });

  it("construit les liens des onglets depuis la base de la console", () => {
    const doc = analyser(rendreConsole());
    const hrefs = [...doc.querySelectorAll("aside nav a")].map((a) => a.getAttribute("href"));
    expect(hrefs).toHaveLength(9);
    expect(hrefs[0]).toBe(BASE_CONSOLE);
    expect(hrefs.every((h) => h?.startsWith(BASE_CONSOLE))).toBe(true);
  });

  it("rend sans lien un onglet absent de la console", () => {
    const doc = analyser(rendreConsole("accueil", ["challenge"]));
    const textes = [...doc.querySelectorAll("aside nav a")].map((a) => a.textContent?.trim());
    expect(textes).not.toContain(ONGLETS.challenge);
    expect(doc.querySelector("aside nav")?.textContent).toContain(ONGLETS.challenge);
  });

  it("n'est ni collé à la hauteur de l'écran ni fixé : il reste dans la page console", () => {
    const html = rendreConsole();
    expect(html).toContain("h-auto min-h-[640px]");
    expect(html).not.toContain("h-dvh");
    expect(html).not.toContain("fixed");
  });
});

describe("sans contexte : l'espace de l'apporteur reste inchangé", () => {
  it("garde la déconnexion, les champs cachés et la barre fixe", () => {
    const html = rendre();
    expect(html).toContain("sticky top-0 hidden h-dvh");
    expect(html).toContain("fixed");
    expect(html).toContain(TEXTES_ESPACE.quitter);
    expect(html).toContain(`name="jeton" value="${JETON}"`);
  });

  it("un contexte « apporteur » donne le même HTML que l'absence de contexte", () => {
    const avec = renderToStaticMarkup(
      <EspaceCadre
        actif="accueil"
        base={BASE}
        id={ID}
        jeton={JETON}
        prenom="Ana"
        titre="Bonjour Ana"
        contexte={{ mode: "apporteur", id: ID, jeton: JETON, base: BASE }}
      >
        <p>Contenu de la page</p>
      </EspaceCadre>,
    );
    expect(avec).toBe(rendre());
  });
});
