// Le cadre de l'espace apporteur : onglets visibles, liens, déconnexion et
// vocabulaire interdit. Rendu serveur (renderToStaticMarkup), sans navigateur.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ commissions: true, challenges: true }));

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
// L'action serveur parle à la base : le cadre n'a besoin que d'un formulaire.
vi.mock("./actions-deconnexion", () => ({
  seDeconnecterAction: ACTION_DECONNEXION.seDeconnecterAction,
}));

import { EspaceCadre, ongletsVisibles } from "./EspaceCadre";
import type { Onglet } from "./textes-espace";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const JETON = "jeton-valide";
const BASE = `/apporteur/dossier/${ID}/${JETON}`;

/** F7 n'est pas encore livrée : liste locale des mots bannis de l'espace. */
const INTERDITS_ESPACE = [
  "moyenne",
  "classement",
  "rang",
  "salarié",
  "subordination",
  "comparaison",
  "comparer",
  "comparatif",
];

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

beforeEach(() => {
  h.commissions = true;
  h.challenges = true;
  document.body.innerHTML = "";
});

describe("ongletsVisibles", () => {
  it("suit les deux interrupteurs, dans l'ordre du menu", () => {
    expect(ongletsVisibles()).toEqual([
      "accueil",
      "entreprises",
      "commissions",
      "stats",
      "challenge",
      "documents",
      "factures",
      "aide",
    ]);
    h.commissions = false;
    expect(ongletsVisibles()).toEqual(["accueil", "entreprises", "challenge", "documents", "aide"]);
    h.commissions = true;
    h.challenges = false;
    expect(ongletsVisibles()).toEqual([
      "accueil",
      "entreprises",
      "commissions",
      "stats",
      "documents",
      "factures",
      "aide",
    ]);
  });
});

describe("menu et onglets", () => {
  it("(a) les deux interrupteurs allumés : huit liens dans l'aside, avec les bons href", () => {
    const doc = analyser(rendre());
    const liens = [...doc.querySelectorAll("aside nav a")];
    expect(liens).toHaveLength(8);
    expect(liens.map((a) => a.getAttribute("href"))).toEqual([
      BASE,
      `${BASE}/entreprises`,
      `${BASE}/mes-commissions`,
      `${BASE}/stats`,
      `${BASE}/challenge`,
      `${BASE}/documents`,
      `${BASE}/factures`,
      `${BASE}/aide`,
    ]);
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

  it("(e bis) l'en-tête rend les liens Factures, Aide et le bouton Quitter", () => {
    const doc = analyser(rendre());
    const entete = doc.querySelector("header");
    if (!entete) throw new Error("En-tête introuvable");

    const liens = [...entete.querySelectorAll("a")];
    expect(liens.map((a) => a.getAttribute("href"))).toEqual([`${BASE}/factures`, `${BASE}/aide`]);
    expect(liens.map((a) => a.getAttribute("aria-label"))).toEqual(["Factures", "Aide"]);
    expect(entete.querySelector('button[aria-label="Se déconnecter"]')?.textContent?.trim()).toBe(
      "Quitter",
    );

    h.commissions = false;
    const sansFactures = analyser(rendre()).querySelector("header");
    if (!sansFactures) throw new Error("En-tête introuvable");
    expect([...sansFactures.querySelectorAll("a")].map((a) => a.getAttribute("href"))).toEqual([
      `${BASE}/aide`,
    ]);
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
  it("(e) le formulaire contient les champs cachés id et jeton", () => {
    const doc = analyser(rendre());
    const formulaires = [...doc.querySelectorAll("form")];
    expect(formulaires.length).toBeGreaterThanOrEqual(2);
    for (const formulaire of formulaires) {
      const id = formulaire.querySelector<HTMLInputElement>('input[type="hidden"][name="id"]');
      const jeton = formulaire.querySelector<HTMLInputElement>(
        'input[type="hidden"][name="jeton"]',
      );
      expect(id?.value).toBe(ID);
      expect(jeton?.value).toBe(JETON);
      expect(formulaire.querySelector('button[aria-label="Se déconnecter"]')).not.toBeNull();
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
  it("(g) le texte ne contient aucun mot de la liste INTERDITS_ESPACE", () => {
    const doc = analyser(rendre());
    const texte = (doc.body.textContent ?? "").toLowerCase();
    for (const mot of INTERDITS_ESPACE) {
      expect(contientMot(texte, mot), mot).toBe(false);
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
