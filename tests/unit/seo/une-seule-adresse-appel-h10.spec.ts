/**
 * H10 (plan exploration robots) — une seule adresse de réservation : `/appel`.
 *
 * Les boutons génériques ne portent plus `?depuis=` (les fiches collaborateur le gardent : il part dans `utm_term`) : l'emplacement part dans un événement Plausible
 * « Appel clic » (classes `plausible-event-*`, extension tagged-events déjà chargée : aucun
 * JavaScript ajouté). Les anciennes adresses continuent de fonctionner (lecture de
 * `?depuis=` dans `appel/page.tsx`).
 *
 * Mutation qui rougit : remettre `/appel?depuis=…` dans un bouton listé, retirer la lecture
 * de `depuis` côté page, ou laisser passer un repère non nettoyé dans la classe.
 */
import { depuisEquipe } from "@/lib/equipe/reponse-courte";
import { slugDeLaPageDeOrigine } from "@/server/calendly/origine-page";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { classeEvenementAppel, repereAppel } from "@/lib/appel/evenement-appel";

const lire = (rel: string) => readFileSync(join(process.cwd(), rel), "utf8");

const BOUTONS = [
  "src/components/nav/Header.tsx",
  "src/components/nav/Footer.tsx",
  "src/components/nav/v2027/HeaderV2027.tsx",
  "src/components/nav/v2027/FooterV2027.tsx",
  "src/components/services/audit/AuditHero.tsx",
  "src/components/services/implementation/ImplementationContactBand.tsx",
  "src/components/forms/UnifiedContactForm.tsx",
  "src/app/[locale]/page.tsx",
  "src/app/[locale]/un-a-un/page.tsx",
  "src/app/[locale]/formations/page.tsx",
  "src/app/[locale]/equipe/page.tsx",
];

describe("H10 — classeEvenementAppel", () => {
  it("pose l'événement « Appel clic » et la propriété depuis", () => {
    expect(classeEvenementAppel("entete-mobile")).toBe(
      "plausible-event-name=Appel+clic plausible-event-depuis=entete-mobile",
    );
  });
  it("ne produit aucune classe pour un repère invalide (pas d'injection)", () => {
    for (const v of ["", "A B", "x y", 'a"b', "-x", "é", "a".repeat(61), "x onclick=1"]) {
      expect(classeEvenementAppel(v)).toBe("");
    }
  });
});

describe("H10 — plus de ?depuis= sur les boutons vers /appel", () => {
  for (const f of BOUTONS) {
    it(`${f} : aucun lien /appel?depuis=`, () => {
      const src = lire(f);
      expect(src).not.toMatch(/\/appel\?depuis=/);
      expect(src).not.toMatch(/pathname:\s*ROUTES\.appel,\s*query:\s*\{\s*depuis/);
    });
  }
  it("le Header porte l'événement sur ses liens d'appel", () => {
    expect(lire("src/components/nav/Header.tsx")).toContain(
      "plausible-event-name=Appel+clic plausible-event-depuis=entete ",
    );
  });
});

describe("H10 — le header v2027 porte l'événement et reste sur la même adresse", () => {
  it("la classe vient du helper, pour l'en-tête et le menu téléphone, et le pied pour le pied", () => {
    const entete = lire("src/components/nav/v2027/HeaderV2027.tsx");
    for (const depuis of ["entete", "entete-mobile"])
      expect(entete).toContain(`classeEvenementAppel("${depuis}")`);
    expect(lire("src/components/nav/v2027/FooterV2027.tsx")).toContain(
      'classeEvenementAppel("pied")',
    );
  });
});

describe("H10 — les anciennes adresses restent servies", () => {
  it("la page /appel lit toujours ?depuis=", () => {
    const src = lire("src/app/[locale]/appel/page.tsx");
    expect(src).toMatch(/PARAM_DEPUIS|lireDepuis/);
  });
  it("aucun JavaScript ajouté : pas de onClick dans le helper", () => {
    expect(lire("src/lib/appel/evenement-appel.ts")).not.toMatch(
      /onClick|addEventListener|plausible\(/,
    );
  });
});

describe("H10 — les fiches collaborateur gardent ?depuis= (rattachement E8a/E8b)", () => {
  it("le bouton d'appel d'une fiche porte toujours /appel?depuis=equipe-<slug>", () => {
    expect(lire("src/components/equipe/ActionsFiche.tsx")).toContain("/appel?depuis=${depuis}");
  });
  it("trajet fiche → utm_term → slugDeLaPageDeOrigine", () => {
    // `appel/page.tsx` envoie `depuis` dans `utm_term` ; la console relit ce même repère.
    expect(depuisEquipe("marie-lyon")).toBe("equipe-marie-lyon");
    expect(slugDeLaPageDeOrigine({ utmTerm: depuisEquipe("marie-lyon"), utmContent: null })).toBe(
      "marie-lyon",
    );
  });
});

/**
 * Refonte 2027 (audit SEO/GEO du 22/12/2026, S1). Les pages 2027 passaient toutes par
 * `BoutonAppel`, qui écrivait `/fr/appel?depuis=…` : 205 liens sur 113 pages, et ce test ne
 * lisait aucun fichier 2027. Il lit désormais le bouton du socle et TOUS les fichiers de rendu
 * des dossiers `_v2027` (les `Corps*.tsx` et leurs pièces), trouvés sur le disque : une page
 * 2027 ajoutée demain est couverte sans toucher à cette liste.
 */
function fichiers2027(dossier: string): string[] {
  return readdirSync(join(process.cwd(), dossier), { withFileTypes: true }).flatMap((e) => {
    const rel = `${dossier}/${e.name}`;
    if (e.isDirectory()) return e.name === "__tests__" ? [] : fichiers2027(rel);
    return rel.includes("/_v2027/") && /\.tsx?$/.test(e.name) ? [rel] : [];
  });
}

const BOUTON_SOCLE = "src/components/pages-2027/socle/BoutonAppel.tsx";
const PAGES_2027 = [
  BOUTON_SOCLE,
  "src/components/prestation-ville-2027/CorpsPrestationVille.tsx",
  ...fichiers2027("src/app"),
];
const CORPS_2027 = PAGES_2027.filter((f) => /\/_v2027\/Corps[^/]*\.tsx$/.test(f));

/** Lien générique vers la réservation, avec `?depuis=` (jamais `/appel/apporteur`, parcours à part). */
const APPEL_AVEC_DEPUIS = /\/appel\?depuis=|RDV\.href\}\?depuis=|CHEMIN_APPEL(?:_FR)?\}\?depuis=/;

describe("H10 — pages 2027 : lien nu /fr/appel, emplacement dans l'événement Plausible", () => {
  it("la liste lit le bouton du socle et les Corps.tsx des dossiers _v2027 (garde anti-test-vide)", () => {
    expect(PAGES_2027).toContain(BOUTON_SOCLE);
    expect(CORPS_2027.length).toBeGreaterThan(100);
    expect(CORPS_2027).toContain("src/app/[locale]/journee-ia/_v2027/Corps.tsx");
    expect(CORPS_2027).toContain("src/app/[locale]/audit/_v2027/Corps.tsx");
  });

  it("aucun fichier 2027 n'écrit /appel?depuis=", () => {
    const fautifs = PAGES_2027.filter((f) => APPEL_AVEC_DEPUIS.test(lire(f)));
    expect(fautifs).toEqual([]);
  });

  it("le motif attrape les trois écritures relevées par l'audit, et épargne le parcours apporteur", () => {
    for (const faute of [
      'href="/fr/appel?depuis=guide-ia"',
      "href={`/fr${RDV.href}?depuis=${encodeURIComponent(depuis)}`}",
      "href={`/fr/appel?depuis=${depuis}`}",
    ]) {
      expect(faute, faute).toMatch(APPEL_AVEC_DEPUIS);
    }
    expect("href={`/fr/appel/apporteur?depuis=${depuis}`}").not.toMatch(APPEL_AVEC_DEPUIS);
    expect('href="/fr/appel"').not.toMatch(APPEL_AVEC_DEPUIS);
  });

  it("BoutonAppel : adresse nue, classe venue du helper, aucun JavaScript ajouté", () => {
    const src = lire(BOUTON_SOCLE);
    expect(src).toContain("const href = `/fr${RDV.href}`;");
    expect(src).toContain("classeEvenementAppel(repereAppel(depuis))");
    expect(src).toContain("prefetch={false}");
    expect(src).not.toMatch(/onClick|addEventListener|plausible\(|"use client"/);
  });

  it("repereAppel rend toujours un repère que le helper accepte (slug à tiret bas, majuscules, longueur)", () => {
    expect(repereAppel("secteur-btp_immobilier")).toBe("secteur-btp-immobilier");
    expect(repereAppel("Stack-IA-ChatGPT")).toBe("stack-ia-chatgpt");
    expect(repereAppel("tarifs-hero")).toBe("tarifs-hero");
    for (const v of [
      "secteur-btp_immobilier",
      "x y",
      "_a",
      "é-b",
      "a".repeat(80),
      'a"b onclick=1',
    ]) {
      const r = repereAppel(v);
      expect(classeEvenementAppel(r), v).toBe(
        r ? `plausible-event-name=Appel+clic plausible-event-depuis=${r}` : "",
      );
      expect(r).toMatch(/^[a-z0-9-]{0,60}$/);
    }
  });

  it("les liens écrits à la main dans les pages 2027 portent eux aussi l'événement", () => {
    for (const [f, depuis] of [
      ["src/app/[locale]/guide-ia/_v2027/Corps.tsx", "guide-ia"],
      ["src/app/[locale]/formations/_v2027/CorpsHub.tsx", "formations-regulier"],
      ["src/app/[locale]/ce-que-l-ia-fait/_v2027/Corps.tsx", "ce-que-l-ia-fait"],
      ["src/app/[locale]/audit/demande/_v2027/Corps.tsx", "audit-demande-alternative"],
    ] as const) {
      expect(lire(f), f).toContain(`classeEvenementAppel("${depuis}")`);
    }
    for (const f of [
      "src/app/[locale]/audit/_v2027/pieces.tsx",
      "src/app/[locale]/implementation/_v2027/ui-2027.tsx",
      "src/app/[locale]/faq/_v2027/BarreAppel.tsx",
      "src/app/[locale]/un-a-un/_v2027/BarreAppelPouce.tsx",
    ]) {
      expect(lire(f), f).toContain("classeEvenementAppel(repereAppel(depuis))");
    }
  });
});
