/**
 * Pages « carrières et candidatures » v2027 : interrupteur ouvert (clés à « nouvelle » dans `pages.ts`, allumage lot 4), feuilles sans couleur en
 * dur, aucun JavaScript client nouveau, valeurs interdites, un seul H1, formulaires reçus tels quels, widget aux mêmes
 * adresses que l'ancien.
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

import { REFONTE } from "@/lib/refonte/pages";

import {
  sansCommentaires,
  textesDe,
  trouverInterdits,
} from "../../../../../../tests/unit/refonte/outils/garde-valeurs";
import type { JobOffer } from "../../../../../../prisma/generated/client";
import { CorpsSupprimerCandidature2027 } from "../../../candidature/supprimer/_v2027/Corps";
import {
  CorpsCompleterCandidature2027,
  CorpsLienInvalide2027,
} from "../../../completer-ma-candidature/_v2027/Corps";
import { CorpsDossierApporteur2027 } from "../../../devenir-commercial-ia/candidature/_v2027/Corps";
import { CorpsPostuler2027 } from "../../[slug]/postuler/_v2027/Corps";
import { CorpsCandidatureSpontanee2027 } from "../../candidature-spontanee/_v2027/Corps";
import { CorpsWidgetBuilder2027 } from "../../widget-builder/_v2027/Corps";
import { CorpsWidgetOffres2027 } from "../../widget/_v2027/Corps";
import * as cles from "../cles";
import * as contenu from "../contenu-2027";

// Le `Link` de next-intl (configurateur) ne se charge pas hors de Next : lien simple, préfixe « /fr » comme en ligne.
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, ...reste }: { href: string; children: ReactNode }) => (
    <a href={`/fr${href === "/" ? "" : href}`} {...reste}>
      {children}
    </a>
  ),
}));

const RACINE = resolve(__dirname, "../../../../../..");
const APP = join(RACINE, "src/app/[locale]");
const FEUILLES = [
  "carrieres",
  "carriere-offre",
  "carriere-postuler",
  "candidature-spontanee",
  "carrieres-widget",
  "carrieres-widget-builder",
  "completer-candidature",
  "candidature-supprimer",
  "apporteur-dossier",
  "candidature-formulaire",
];
const DOSSIERS = [
  "carrieres/_v2027",
  "carrieres/[slug]/_v2027",
  "carrieres/[slug]/postuler/_v2027",
  "carrieres/candidature-spontanee/_v2027",
  "carrieres/widget/_v2027",
  "carrieres/widget-builder/_v2027",
  "completer-ma-candidature/_v2027",
  "candidature/supprimer/_v2027",
  "devenir-commercial-ia/candidature/_v2027",
];

function fichiers(dossier: string): string[] {
  return readdirSync(dossier).flatMap((n) => {
    const f = join(dossier, n);
    if (statSync(f).isDirectory()) return n === "__tests__" ? [] : fichiers(f);
    return /\.tsx?$/.test(n) ? [f] : [];
  });
}

const texteDe = (html: string) =>
  html
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<style[\s\S]*?<\/style>/g, " ")
    .replace(/<[^>]+>/g, " ");

function sansInterdit(html: string) {
  const texte = texteDe(html);
  expect(trouverInterdits(texte)).toEqual([]);
  expect(texte).not.toMatch(/Qualiopi|garanti|offert|certifié|Diagnostic IA/i);
  expect(texte.replace(/Axion-IA\.com/g, "")).not.toMatch(/Axion-IA\b/);
}

const offre = (surcharge: Partial<JobOffer>): JobOffer =>
  ({
    id: "o1",
    slug: "formateur-ia",
    titleFr: "Formateur IA chez Axion-IA",
    titleEn: "AI trainer",
    summaryFr: "Vous animez nos formations.",
    summaryEn: "",
    category: "conseil",
    workMode: "remote",
    city: null,
    contractLabel: "CDI",
    salaryVisible: false,
    datePosted: new Date("2026-01-01"),
    jobLocations: null,
    ...surcharge,
  }) as unknown as JobOffer;

describe("carrières et candidatures v2027", () => {
  it("les neuf clés sont dans pages.ts, à « nouvelle » (allumage lot 4), chacune avec sa feuille", () => {
    const proposees = Object.entries(cles)
      .filter(([nom]) => nom.startsWith("CLE_"))
      .map(([, v]) => v as string);
    expect(proposees).toHaveLength(9);
    for (const c of proposees) {
      expect((REFONTE.pages as Readonly<Record<string, string>>)[c], c).toBe("nouvelle");
      expect(existsSync(join(RACINE, `public/refonte/pages/${c}.css`)), c).toBe(true);
    }
  });

  it("les feuilles n'ont ni hex, ni rgb(), ni règle hors de .p27", () => {
    for (const f of FEUILLES) {
      const css = readFileSync(join(RACINE, `public/refonte/pages/${f}.css`), "utf8").replace(
        /\/\*[\s\S]*?\*\//g,
        "",
      );
      expect(css, f).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(css, f).not.toMatch(/rgba?\(|hsla?\(/);
      const selecteurs = css
        .replace(/@keyframes[^{]+\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, "")
        .match(/(^|[};])\s*([^{}@;]+)\{/g);
      for (const s of selecteurs ?? []) {
        const sel = s.replace(/^[};]?\s*/, "").replace(/\{$/, "");
        for (const un of sel.split(",")) {
          // Seule sortie permise : la page d'offre finit par « Postuler », elle efface la carte d'appel du pied
          // (le pied est hors de `.p27`). Sélecteur exact, ancré sur une ancre propre à cette page.
          if (f === "carriere-offre" && un.trim() === "body:has(.p27 #postuler) .pd-pied .pd-appel")
            continue;
          expect(un.trim(), `${f} : ${un}`).toMatch(/^\.p27\b/);
        }
      }
    }
  });

  it("aucun fichier v2027 n'est un composant client, n'importe de CSS ni ne touche pages.ts", () => {
    for (const d of DOSSIERS) {
      for (const f of fichiers(join(APP, d))) {
        const src = sansCommentaires(readFileSync(f, "utf8"));
        expect(src, f).not.toMatch(/["']use client["']/);
        expect(src, f).not.toMatch(/import\s+["'][^"']+\.css["']/);
        expect(src, f).not.toMatch(/#[0-9a-fA-F]{6}\b/);
      }
    }
  });

  it("les textes de la page liste ne portent aucune valeur interdite, et la FAQ garde ses cinq questions", () => {
    // « Grenoble » : le siège est dit une fois, avec « partout en France » (brief du 22/12 : jamais caché).
    expect(
      trouverInterdits(textesDe(contenu).join("\n")).filter((mot) => mot !== "Grenoble"),
    ).toEqual([]);
    expect(contenu.FRANCE.texte).toMatch(/Grenoble.*partout en France/);
    expect(contenu.FAQ).toHaveLength(5);
    expect(
      `${contenu.H1.debut}${contenu.H1.insecable} ${contenu.H1.accent} ${contenu.H1.marque}`,
    ).toBe("Emploi IA\u00a0: rejoignez Axion-IA.com");
  });

  it("marqueComplete écrit « Axion-IA.com » sans toucher une adresse ni une balise", () => {
    expect(cles.marqueComplete("la méthode Axion-IA, chez Axion-IA.com")).toBe(
      "la méthode Axion-IA.com, chez Axion-IA.com",
    );
    expect(cles.marqueCompleteHtml('<a href="/Axion-IA/x">Axion-IA</a>')).toBe(
      '<a href="/Axion-IA/x">Axion-IA.com</a>',
    );
  });

  it("postuler et candidature spontanée : un H1, le formulaire reçu tel quel, aucun mot interdit", () => {
    const formulaire = <form data-temoin="formulaire-existant" />;
    for (const html of [
      renderToStaticMarkup(
        <CorpsPostuler2027 slug="formateur-ia" titre="Formateur IA" variante="intervenant">
          {formulaire}
        </CorpsPostuler2027>,
      ),
      renderToStaticMarkup(
        <CorpsCandidatureSpontanee2027>{formulaire}</CorpsCandidatureSpontanee2027>,
      ),
    ]) {
      expect(html.match(/<h1[ >]/g)).toHaveLength(1);
      expect(html).toContain('data-temoin="formulaire-existant"');
      expect(html).toContain('data-refonte="2027"');
      sansInterdit(html);
    }
    // Une offre d'intervenant ne promet pas un « CV optionnel » (L14).
    const intervenant = renderToStaticMarkup(
      <CorpsPostuler2027 slug="f" titre="Formateur" variante="intervenant">
        {formulaire}
      </CorpsPostuler2027>,
    );
    expect(texteDe(intervenant)).not.toMatch(/CV optionnel/);
  });

  it("compléter : le lien invalide ne dit rien d'un dossier ; l'écran valide porte les formulaires", () => {
    const invalide = renderToStaticMarkup(<CorpsLienInvalide2027 expire={false} />);
    expect(invalide).toContain("Ce lien n’est pas valide.");
    expect(invalide).toContain("mailto:contact@axion-ia.com");
    expect(invalide.match(/<h1[ >]/g)).toHaveLength(1);
    const ok = renderToStaticMarkup(
      <CorpsCompleterCandidature2027 prenom="Camille" poste="Monteur vidéo">
        <form data-temoin="tarifs" />
      </CorpsCompleterCandidature2027>,
    );
    expect(ok).toContain('data-temoin="tarifs"');
    expect(texteDe(ok)).toContain("Camille · Monteur vidéo");
    sansInterdit(ok);
  });

  it("supprimer : la page affiche, le geste reste un formulaire ; un lien inutilisable ne montre aucun poste", () => {
    const pret = renderToStaticMarkup(
      <CorpsSupprimerCandidature2027
        etat="plein"
        titre={{ avant: "Supprimer votre ", accent: "candidature" }}
        appui="Rien n’est encore supprimé. Vérifiez le poste, puis confirmez."
        poste="Formateur IA"
        formulaire={
          <form>
            <input type="hidden" name="token" value="jeton" />
            <button type="submit" data-cta="candidature_supprimer_confirmer">
              Supprimer
            </button>
          </form>
        }
      />,
    );
    expect(pret).toContain('name="token"');
    expect(pret).toContain("candidature_supprimer_confirmer");
    expect(texteDe(pret)).toContain("définitive");
    expect(pret.match(/<h1[ >]/g)).toHaveLength(1);
    const neutre = renderToStaticMarkup(
      <CorpsSupprimerCandidature2027
        etat="inconnu"
        titre={{ avant: "Votre ", accent: "demande" }}
        appui="Nous ne pouvons pas traiter ce lien."
        message="Ce lien n’est pas ou plus utilisable."
        retour
      />,
    );
    expect(neutre).not.toContain("Poste concerné");
    expect(neutre).not.toContain("<form");
    sansInterdit(pret);
    sansInterdit(neutre);
  });

  it("widget : mêmes adresses absolues que l'ancien, nouvel onglet, classe racine de l'embed, nom complet", () => {
    const html = renderToStaticMarkup(
      <CorpsWidgetOffres2027
        offres={[offre({}), offre({ id: "o2", slug: "dev", titleFr: "Développeur" })]}
        variante="compact"
        nombre={1}
        theme="dark"
        ville={null}
        baseUrl="https://axion-ia.com"
      />,
    );
    expect(html).toContain("axion-offers-embed-shell");
    expect(html).toContain('href="https://axion-ia.com/fr/carrieres/formateur-ia"');
    expect(html).not.toContain("/fr/carrieres/dev");
    expect(html).toContain('data-theme="dark"');
    expect(html.match(/<h1[ >]/g)).toHaveLength(1);
    expect(html).toContain('<h1 class="sr-only">Offres d’emploi Axion-IA.com</h1>');
    const liens = html.match(/<a [^>]+>/g) ?? [];
    expect(liens.length).toBeGreaterThan(2);
    for (const a of liens) {
      expect(a).toContain('target="_blank"');
      expect(a).toContain('rel="noopener"');
    }
    // Aucune photo : la seule image du widget est le logo officiel de la charte.
    const images = html.match(/<img [^>]+>/g) ?? [];
    expect(images).toHaveLength(1);
    expect(images[0]).toContain('src="/images/axion-ia-logo-vectoriel-couleur.svg"');
    sansInterdit(html);
  });

  it("configurateur et dossier apporteur : un H1, l'enfant reçu tel quel, montants lus des chiffres", () => {
    const wb = renderToStaticMarkup(
      <CorpsWidgetBuilder2027>
        <div data-temoin="configurateur" />
      </CorpsWidgetBuilder2027>,
    );
    expect(wb.match(/<h1[ >]/g)).toHaveLength(1);
    expect(wb).toContain('data-temoin="configurateur"');
    expect(wb).toContain('id="builder"');
    expect(wb).toContain('href="/fr/carrieres"');
    expect(wb).toContain("BreadcrumbList");
    // Cliquet du bundle public : ni cette page ni « compléter » n'embarquent `next/link`.
    for (const f of [
      "carrieres/widget-builder/_v2027/Corps.tsx",
      "completer-ma-candidature/_v2027/Corps.tsx",
      "carrieres/_v2027/ZoneFormulaire.tsx",
    ]) {
      expect(readFileSync(join(APP, f), "utf8"), f).not.toMatch(
        /from "next\/link"|socle\/FilAriane/,
      );
    }
    sansInterdit(wb);

    const faq = [{ question: "Que demande le dossier ?", reponse: "Huit questions." }];
    const rendu = (commissionPublique: boolean) =>
      renderToStaticMarkup(
        <CorpsDossierApporteur2027
          p={{ prix: "PRIX", commission: "COMMISSION", commissionPublique }}
          faq={faq}
          jsonLd={[]}
        >
          <div data-temoin="dossier" />
        </CorpsDossierApporteur2027>,
      );
    const avec = rendu(true);
    expect(avec.match(/<h1[ >]/g)).toHaveLength(1);
    expect(avec).toContain('data-temoin="dossier"');
    expect(texteDe(avec)).toContain("COMMISSION HT");
    expect(texteDe(avec)).toContain("Que demande le dossier ?");
    // Interrupteur R7 éteint : aucun montant de commission ne sort.
    expect(texteDe(rendu(false))).not.toContain("COMMISSION");
    sansInterdit(avec);
  });
});
