// Le menu (interrupteur des fiches allumé) : Accueil, Ma page web, Mes entreprises, Mes supports,
// Mes commissions, Mon compte. LOT DS-27, décision du fondateur du 10/12 (« fais selon tes recommandations ») :
// « Ma page web » devient une entrée à part, donc « cinq entrées au plus » passe à SIX pour la barre latérale ;
// la barre du bas du téléphone reste à quatre cases (les autres assertions ne changent pas). Éteint : le menu d'avant, inchangé (couvert par `EspaceCadre.spec.tsx`).
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ commissions: true, challenges: true, carte: true, fiches: true }));

vi.mock("@/features/apporteurs-reseau/interrupteur-mes-commissions", () => ({
  mesCommissionsActive: () => h.commissions,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-espace", () => ({
  challengesEspaceActifs: () => h.challenges,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-carte-visite", () => ({
  carteVisiteActive: () => h.carte,
}));
vi.mock("@/features/apporteurs-reseau/supports/interrupteur", () => ({
  supportsFichesActifs: () => h.fiches,
}));
vi.mock("./actions-deconnexion", () => ({ seDeconnecterAction: async () => {} }));

import { EspaceCadre, ongletsVisibles } from "./EspaceCadre";
import type { Onglet } from "./textes-espace";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const BASE = `/apporteur/dossier/${ID}/jeton-valide`;

const rendre = (actif: Onglet): string =>
  renderToStaticMarkup(
    <EspaceCadre actif={actif} base={BASE} id={ID} jeton="jeton-valide" prenom="Lea" titre="Titre">
      <p>corps</p>
    </EspaceCadre>,
  );

const texte = (x: string) => x.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

beforeEach(() => {
  h.commissions = true;
  h.challenges = true;
  h.carte = true;
  h.fiches = true;
});

describe("menu à cinq entrées", () => {
  it("tout allumé : exactement six entrées, dans l'ordre (DS-27 : « Ma page web » après « Accueil »)", () => {
    expect(ongletsVisibles()).toEqual([
      "accueil",
      "mapage",
      "entreprises",
      "supports",
      "commissions",
      "documents",
    ]);
  });

  it("commissions éteintes : « Mes commissions » disparaît", () => {
    h.commissions = false;
    expect(ongletsVisibles()).toEqual([
      "accueil",
      "mapage",
      "entreprises",
      "supports",
      "documents",
    ]);
  });

  it("fiches éteintes : le menu d'avant, inchangé (Stats, Ma page, Aide…)", () => {
    h.fiches = false;
    h.carte = false;
    const o = ongletsVisibles();
    expect(o).toContain("stats");
    expect(o).toContain("mapage");
    expect(o).not.toContain("supports");
    expect(texte(rendre("accueil"))).not.toContain("Mon compte");
  });

  it("carte éteinte, fiches allumées : « Mes supports » reste (les fiches y sont)", () => {
    h.carte = false;
    expect(ongletsVisibles()).toContain("supports");
  });

  it("libellés longs sur ordinateur, courts dans la barre du bas, marque « Axion-IA.com »", () => {
    const html = rendre("accueil");
    const t = texte(html);
    for (const l of [
      "Ma page web",
      "Mes entreprises",
      "Mes supports",
      "Mes commissions",
      "Mon compte",
    ]) {
      expect(t).toContain(l);
    }
    expect(html).toContain("Axion-IA.com");
    expect(html).not.toContain("AXION");
    // Barre du bas : quatre cases (« Ma page web » est dans l'en-tête, DS-27), « Compte » aussi, avec son texte visible.
    const bas = /<nav aria-label="Navigation de l&#x27;espace" class="bg-mocha[\s\S]*?<\/nav>/.exec(
      html,
    )?.[0];
    expect((bas?.match(/<a /g) ?? []).length).toBe(4);
    expect(html).toContain(">Compte<");
    expect(html).toContain("text-[12px] min-[360px]:text-[13px]");
  });

  it("le titre est grand : 36 px sur téléphone, 44 px sur ordinateur", () => {
    expect(rendre("accueil")).toContain("text-[36px]");
    expect(rendre("accueil")).toContain("min-[900px]:text-[44px]");
  });

  it("les pages sans entrée de menu se rejoignent par une rangée de liens", () => {
    const factures = rendre("factures");
    expect(factures).toContain(`href="${BASE}/factures"`);
    expect(factures).toContain(`href="${BASE}/stats"`);
    expect(factures).toContain("Mon année en chiffres");
    expect(factures).toContain('aria-current="page"');
    const compte = texte(rendre("documents"));
    for (const l of ["Mes documents", "Ma page sur le site", "Challenge du mois", "Aide"]) {
      expect(compte).toContain(l);
    }
    // Pas de rangée sous « Accueil ».
    expect(rendre("accueil")).not.toContain("Dans cette rubrique");
  });

  it("l'entrée active suit la rubrique : « stats » allume « Mes commissions »", () => {
    const html = rendre("stats");
    expect(html).toMatch(/aria-current="page"[^>]*>(?:(?!<\/a>).)*Mes commissions/s);
  });

  it("aucun « ! » dans le menu", () => {
    expect(texte(/<nav[\s\S]*?<\/nav>/.exec(rendre("documents"))?.[0] ?? "")).not.toContain("!");
  });
});
