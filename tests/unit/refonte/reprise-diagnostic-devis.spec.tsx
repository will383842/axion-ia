/**
 * Reprise du 22/12 (famille « Audit et pages de conversion ») : « Score IA TPE-PME » (/diagnostic), « Demande de devis »
 * et sa confirmation. Non-régression : un seul H1, feuille propre à la page chargée, visuel du premier écran nourri par
 * les VRAIES données (poids, niveaux), interdits de texte, ancres visées par le code, feuilles sans couleur en dur.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@/env", () => ({ env: {} }));
vi.mock("@/components/forms/UnifiedContactForm", () => ({
  UnifiedContactForm: () => <form data-test="formulaire-reel-devis" />,
}));
vi.mock("@/components/score-ia-pme/RetraitBloc", () => ({
  RetraitBloc: () => <form data-test="retrait-reel" />,
}));

import {
  CorpsConfirmationDevis2027,
  CorpsDemandeDevis2027,
} from "../../../src/app/[locale]/demande-devis/_v2027/Corps";
import * as devis from "../../../src/app/[locale]/demande-devis/_v2027/contenu-2027";
import { CorpsDiagnostic2027 } from "../../../src/app/[locale]/diagnostic/_v2027/Corps";
import * as diag from "../../../src/app/[locale]/diagnostic/_v2027/contenu-2027";
import { CRITERES_LIBELLES } from "@/content/score-ia-pme/textes";
import { plagesNiveaux } from "@/lib/score-ia-pme/affichage-formule";
import { POIDS } from "@/lib/score-ia-pme/formule";

const RACINE = resolve(__dirname, "../../..");
const texteDe = (html: string) =>
  html
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<style[\s\S]*?<\/style>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;|&#39;/g, "’")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ");

/** Interdits du brief du 22/12 (en plus de la garde commune, jouée par `formulaires-b2.spec.tsx`). */
const INTERDITS_2212 =
  /\bETI\b|grands groupes|cas clients|garanti|\boffert|qualiopi|certifi|\bCPF\b|interlocuteur unique|recouvrement|par mois|abonnement|AXION IA SAS|animée par Williams|Axion-IA(?!\.com)/i;

const score = () =>
  renderToStaticMarkup(
    <CorpsDiagnostic2027 dateMaj="19 décembre 2026" flux={<div data-test="flux-reel" />} />,
  );
const demande = () => renderToStaticMarkup(<CorpsDemandeDevis2027 />);
const confirmation = () => renderToStaticMarkup(<CorpsConfirmationDevis2027 />);

describe("Score IA TPE-PME : le cadran", () => {
  it("un seul H1, qui garde le nom de l'outil et porte le gain ; feuille de la page chargée après la famille", () => {
    const html = score();
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    const h1 = texteDe(html.match(/<h1[\s\S]*?<\/h1>/)![0]);
    expect(h1).toContain(diag.NOM);
    expect(h1).toContain(`${diag.H1_AVANT}${diag.H1_ACCENT}`);
    expect(html).toContain('id="hero-heading"');
    expect(html.indexOf("/refonte/pages/diagnostic.css")).toBeGreaterThan(
      html.indexOf("/refonte/pages/formulaires.css"),
    );
  });
  it("le cadran, les tuiles et la règle ne montrent que les chiffres de la formule", () => {
    const html = score();
    const t = texteDe(html);
    const plages = plagesNiveaux();
    expect(plages.length).toBeGreaterThan(1);
    for (const n of plages) {
      expect(html).toContain(`${n.niveau} de ${n.de} à ${n.a}`);
      expect(t).toContain(n.niveau);
    }
    const poids = Object.entries(POIDS);
    expect(poids.reduce((s, [, p]) => s + p, 0)).toBe(100);
    expect(poids).toHaveLength(7);
    for (const [id, p] of poids) {
      expect(html).toContain(`--dg-p:${p}`);
      expect(t).toContain(CRITERES_LIBELLES[id]!.replace(/'/g, "’"));
    }
    expect(html.match(/class="dg-tuile dg-tuile--\d"/g)).toHaveLength(poids.length);
    expect(html.match(/class="dg-zone dg-z\d"/g)!.length % plages.length).toBe(0);
  });
  it("ancres gardées, questionnaire réel, « En bref » citable, tableau de la formule toujours là (replié)", () => {
    const html = score();
    for (const id of ["questionnaire", "methode", "formule", "retrait", "observatoire"])
      expect(html, id).toContain(`id="${id}"`);
    expect(html).toContain('href="#questionnaire"');
    expect(html).toContain('data-test="flux-reel"');
    expect(html).toContain("data-en-bref");
    expect(html).toContain('<table class="fo-table">');
    // Harmonie avec l'accueil (28/12) : un seul appel final, le bandeau de nuit commun, qui mène à la prise de rendez-vous.
    expect(html.match(/class="p27-nuit"/g)).toHaveLength(1);
    expect(html.slice(html.indexOf('class="p27-nuit"'))).toContain('href="/fr/appel"');
  });
  it("aucun interdit du 22/12, jamais « Diagnostic IA »", () => {
    const t = texteDe(score());
    expect(t).not.toMatch(INTERDITS_2212);
    expect(t).not.toMatch(/diagnostic ia/i);
  });
});

describe("Demande de devis : la feuille de devis", () => {
  it("un seul H1 de gain, un bouton vers #formulaire, feuille de la page chargée", () => {
    const html = demande();
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    expect(texteDe(html.match(/<h1[\s\S]*?<\/h1>/)![0]).trim()).toBe(
      `${devis.H1.avant}${devis.H1.accent}`,
    );
    expect(html).toContain('href="#formulaire"');
    expect(html).toContain('class="cr-carte" id="formulaire"');
    expect(html).toContain('data-test="formulaire-reel-devis"');
    expect(html.indexOf("/refonte/pages/demande-devis.css")).toBeGreaterThan(
      html.indexOf("/refonte/pages/formulaires.css"),
    );
  });
  it("la feuille ne porte aucun montant ; le tampon dit « Sur devis, après un échange »", () => {
    const html = demande();
    const feuille = html.match(/<figure class="dv-fig"[\s\S]*?<\/figure>/)![0];
    expect(texteDe(feuille)).not.toMatch(/\d/);
    expect(texteDe(feuille)).toContain("Sur devis après un échange");
    expect(
      devis.FEUILLE.lignes.every((l) => devis.EN_BREF.toLowerCase().includes(l.toLowerCase())),
    ).toBe(true);
  });
  it("« En bref » citable, trois temps, aucun interdit du 22/12", () => {
    const html = demande();
    expect(html).toContain("data-en-bref");
    expect(html.match(/class="dv-frise-n"/g)).toHaveLength(devis.FRISE.length);
    expect(texteDe(html)).not.toMatch(INTERDITS_2212);
  });
});

describe("Confirmation du devis : la bannette", () => {
  it("un seul H1 « Demande reçue. », feuille de la page, aucun JSON-LD, aucune donnée saisie", () => {
    const html = confirmation();
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    expect(texteDe(html.match(/<h1[\s\S]*?<\/h1>/)![0]).replace(/\s/g, "")).toBe("Demandereçue.");
    expect(html).toContain("/refonte/pages/demande-devis-confirmation.css");
    expect(html).toContain('data-page="demande-devis"');
    expect(html).not.toContain("application/ld+json");
    expect(html).not.toMatch(/<form|<input/);
    expect(texteDe(html)).not.toMatch(INTERDITS_2212);
  });
  it("trois arrêts, le premier seul est fait ; le bouton mène à l'appel", () => {
    const html = confirmation();
    expect(html.match(/<li class="dc-fait">/g)).toHaveLength(1);
    for (const e of devis.CONFIRMATION.etapes) expect(texteDe(html)).toContain(e);
    expect(html).toContain('class="p27-btn" href="/fr/appel"');
  });
});

describe("feuilles des trois pages", () => {
  it.each(["diagnostic", "demande-devis", "demande-devis-confirmation"])(
    "%s.css : aucune couleur en dur, tout sous .p27, mouvement coupé si mouvement réduit",
    (nom) => {
      const css = readFileSync(resolve(RACINE, `public/refonte/pages/${nom}.css`), "utf8").replace(
        /\/\*[\s\S]*?\*\//g,
        "",
      );
      expect(css).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i);
      expect(css).toContain("prefers-reduced-motion: reduce");
      const selecteurs = css
        .replace(/@keyframes[^{]+\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, "")
        .split("}")
        .map((b) => b.split("{").at(-2)?.trim() ?? "")
        .filter((s) => s && !s.startsWith("@"));
      expect(selecteurs.length).toBeGreaterThan(20);
      for (const s of selecteurs)
        for (const un of s.split(",")) expect(un.trim(), un).toMatch(/^\.p27[\s.[:]/);
    },
  );
});
