// Le cadre de l'espace apporteur : onglets visibles, liens, déconnexion et
// vocabulaire interdit. Rendu serveur (renderToStaticMarkup), sans navigateur.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ commissions: true, challenges: true }));

vi.mock("@/features/apporteurs-reseau/interrupteur-mes-commissions", () => ({
  mesCommissionsActive: () => h.commissions,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-espace", () => ({
  challengesEspaceActifs: () => h.challenges,
}));
// L'action serveur parle à la base : le cadre n'a besoin que d'un formulaire.
vi.mock("./actions-deconnexion", () => ({
  seDeconnecterAction: async () => {},
}));

import { EspaceCadre, ongletsVisibles } from "./EspaceCadre";
import type { Onglet } from "./textes-espace";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const JETON = "jeton-valide";
const BASE = `/apporteur/dossier/${ID}/${JETON}`;

/** F7 n'est pas encore livrée : liste locale des mots bannis de l'espace. */
const INTERDITS_ESPACE = ["moyenne", "classement", "rang", "salarié", "subordination"];

const rendre = (actif: Onglet = "accueil"): string =>
  renderToStaticMarkup(
    <EspaceCadre actif={actif} base={BASE} id={ID} jeton={JETON} prenom="Ana" titre="Bonjour Ana">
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

/** Vrai si `mot` apparaît comme mot entier (accents compris). */
const contientMot = (texte: string, mot: string): boolean =>
  new RegExp(`(^|[^\\p{L}])${mot}([^\\p{L}]|$)`, "iu").test(texte);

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
});

describe("vocabulaire", () => {
  it("(g) le texte ne contient aucun mot de la liste INTERDITS_ESPACE", () => {
    const doc = analyser(rendre());
    const texte = (doc.body.textContent ?? "").toLowerCase();
    for (const mot of INTERDITS_ESPACE) {
      expect(contientMot(texte, mot), mot).toBe(false);
    }
  });
});
