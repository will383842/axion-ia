// B3 — l'affiche dans l'espace : même rendu pour tous, aucune case qui se remplit, tout le texte
// vient du modèle, composant serveur sans état.
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { modeleAffiche, type RegleAffiche } from "@/features/apporteurs-reseau/challenge-affiche";
import { LIBELLES_AFFICHE } from "@/features/apporteurs-reseau/challenge-affiche-libelles";

import { AfficheChallenge } from "../AfficheChallenge";
import { VueChallenge } from "../VueChallenge";

const DECEMBRE: RegleAffiche = {
  titre: "Challenge de décembre",
  produit: "journee-ia",
  seuil: 10,
  primeHtCents: 200_000,
  debutLe: "2026-12-01",
  finLe: "2026-12-31",
  paiementJusquAu: "2027-03-31",
  affiche: null,
};
const LIENS = { reglement: "/r/1", a4: "/a/1" };
const rendre = (r: RegleAffiche = DECEMBRE, liens = LIENS) =>
  renderToStaticMarkup(<AfficheChallenge modele={modeleAffiche(r)} liens={liens} />);
const texte = (h: string) =>
  h
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();

describe("l'affiche de l'espace", () => {
  it("rendu identique pour deux apporteurs (aucune entrée personnelle)", () => {
    expect(rendre()).toBe(rendre());
  });

  it("aucune barre de progression, aucun « N sur M », aucun %", () => {
    const h = rendre();
    expect(h).not.toMatch(/<progress|role="progressbar"/i);
    expect(texte(h)).not.toMatch(/\d+ sur \d+|%|dernier jour/i);
  });

  it("les cases : exactement `seuil`, numérotées de 1 à N, mêmes classes, parent aria-hidden", () => {
    const h = rendre();
    const bloc = /<div aria-hidden="true"[^>]*>(.*?)<\/div>/.exec(h)!;
    const cases = [
      ...bloc[1]!.matchAll(
        /<span class="([^"]*)"><i class="[^"]*"><\/i><span class="[^"]*">(\d+)<\/span><\/span>/g,
      ),
    ];
    expect(cases).toHaveLength(10);
    expect(new Set(cases.map((c) => c[1])).size).toBe(1);
    expect(cases.map((c) => c[2])).toEqual(["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"]);
    // Le seuil est écrit hors du parent masqué : la phrase sous le montant et la note.
    expect(texte(h)).toContain("pour au moins 10 Journées IA facturées en décembre");
    expect(texte(h)).toContain("C'est la date de la facture qui compte.");
  });

  it("seuil 40 : pas de rangée, le seuil reste écrit", () => {
    const h = rendre({ ...DECEMBRE, seuil: 40 });
    expect(h).not.toContain('aria-hidden="true"');
    expect(texte(h)).toContain("pour au moins 40 Journées IA");
  });

  it("tout le texte du modèle est dans le HTML, et rien d'autre que les libellés fixes", () => {
    const m = modeleAffiche(DECEMBRE);
    const t = texte(rendre());
    const attendus = [
      m.entete.maison,
      m.entete.surtitre,
      m.hero.periode,
      m.hero.titre,
      m.hero.pour.avant,
      m.hero.pour.pastille,
      m.hero.pour.apres,
      m.seuil.note,
      ...m.etapes.flatMap((e) => [e.quand, e.texte]),
      ...m.cartes.flatMap((c) => [c.titre, c.texte]),
      m.rassurance.titre,
      m.rassurance.texte,
      m.pied.titre,
      m.pied.texte,
    ];
    let reste = t;
    for (const a of attendus) {
      expect(t, a).toContain(a);
      reste = reste.replace(a, "");
    }
    for (const l of Object.values(LIBELLES_AFFICHE)) reste = reste.replace(l, "");
    // Reste : montant, numéros d'étapes, ponctuation. Aucun mot hors du modèle.
    reste = reste.replace(/2 000 €|HT|\d+/g, "");
    expect(reste.replace(/[\s.]/g, "")).toBe("");
  });

  it("un seul h2 de titre, jamais de h1", () => {
    expect(rendre()).not.toContain("<h1");
    expect(rendre()).toContain('<h2 id="titre-affiche"');
  });

  it("mode console : aucun href, aucun jeton, liens inertes", () => {
    const h = renderToStaticMarkup(
      <VueChallenge
        ctx={{ mode: "console", id: "x", base: "/fr/admin/apporteurs/x/espace" }}
        affiche={{ enCours: { id: "c1", ...DECEMBRE }, aVenir: null }}
      />,
    );
    expect(h).not.toContain("href=");
    expect(h).not.toContain("/apporteur/dossier/");
    expect(h).toContain("data-lien-inerte");
  });

  it("la rubrique « À venir » apparaît seulement avec un challenge à venir", () => {
    const ctx = { mode: "apporteur", id: "i", jeton: "j", base: "/apporteur/dossier/i/j" } as const;
    const sans = renderToStaticMarkup(
      <VueChallenge ctx={ctx} affiche={{ enCours: { id: "c1", ...DECEMBRE }, aVenir: null }} />,
    );
    expect(texte(sans)).not.toContain("À venir");
    const avec = renderToStaticMarkup(
      <VueChallenge
        ctx={ctx}
        affiche={{
          enCours: { id: "c1", ...DECEMBRE },
          aVenir: { id: "c2", ...DECEMBRE, titre: "Janvier", debutLe: "2027-01-01" },
        }}
      />,
    );
    expect(texte(avec)).toContain("À venir");
    expect(texte(avec)).toContain("Janvier");
  });

  it("aucun challenge : la phrase neutre", () => {
    const ctx = { mode: "apporteur", id: "i", jeton: "j", base: "/b" } as const;
    expect(texte(renderToStaticMarkup(<VueChallenge ctx={ctx} affiche={null} />))).toContain(
      "Aucun challenge en cours.",
    );
  });

  it("garde statique : composant serveur, sans état, sans couleur en dur", () => {
    const src = readFileSync(join(__dirname, "../AfficheChallenge.tsx"), "utf8");
    expect(src).not.toMatch(/"use client"|useState|useEffect/);
    expect(src).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });
});

// D-04a (recette lot 3) : les liens du pied de l'affiche sont sur fond mocha ; le terracotta
// foncé y donne un contraste insuffisant (axe color-contrast). Ils prennent la teinte prévue
// pour le texte sur mocha.
describe("liens du pied de l'affiche : contraste sur mocha", () => {
  it("aucun lien du pied n'est en terracotta-deep", () => {
    const html = rendre(DECEMBRE, { ...LIENS, pdf: "/p/1" } as typeof LIENS);
    const liens = html.match(/<a\b[^>]*>/g) ?? [];
    expect(liens.length).toBeGreaterThan(0);
    expect(liens.filter((a) => a.includes("text-terracotta-deep"))).toEqual([]);
    expect(html).toContain("text-terracotta-on-mocha");
  });
});
