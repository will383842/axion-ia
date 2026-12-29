import { describe, expect, it } from "vitest";
import { KB_AUDITS } from "@/server/content-gen/kb/audits";
import { KB_INTERVENTIONS_FORMATIONS } from "@/server/content-gen/kb/interventions-formations";
import { KB_UN_A_UN } from "@/server/content-gen/kb/un-a-un";
import { KB_IMPLEMENTATIONS } from "@/server/content-gen/kb/implementations";
import { KB_SITES_WEB_AUGMENTES } from "@/server/content-gen/kb/sites-web-augmentes";
import { KB_VILLES_ALL } from "@/server/content-gen/kb/villes-facts";
import { intitulesDocumentsInternes } from "./intitules-documents-internes";
import { sansDocumentsInternes } from "./sans-documents-internes";

const SOURCES = [
  ...KB_AUDITS,
  ...KB_INTERVENTIONS_FORMATIONS,
  ...KB_UN_A_UN,
  ...KB_IMPLEMENTATIONS,
  ...KB_SITES_WEB_AUGMENTES,
  ...KB_VILLES_ALL,
]
  .map((f) => f.source)
  .filter((s) => /^Axion-IA/.test(s));

/** Étiquettes remplacées dans les fiches, encore citées par des textes déjà publiés. */
const ANCIENNES = [
  "Axion-IA — Bilan performances techniques projets web 2026",
  "Axion-IA — Bilan programme Un-à-un 2026",
  "Axion-IA — Bilan projets implémentations 2026",
  "Axion-IA — Bilan qualité formations 2026",
  "Axion-IA — Composition équipe audit",
  "Axion-IA — Déclencheurs audit observés 2026",
  "Axion-IA — Mesure d'impact pré/post programme Un-à-un 2026",
  "Axion-IA — Reporting activité 2026",
  "Axion-IA — Retours participants formations 2026",
  "Axion-IA — Retours programme Un-à-un 2026",
  "Axion-IA — Référentiel projets implémentations 2026",
  "Axion-IA — Étude adoption outils IA post-déploiement 2026",
  "Axion-IA — Étude comparée formats accompagnement IA 2026",
  "Axion-IA — Étude d'impact programme Un-à-un 2026",
  "Axion-IA — Étude de cas chatbot + CRM lead qualification 2026",
  "Axion-IA — Étude de cas implémentation immobilier 2026",
];

const masquee = (source: string) =>
  sansDocumentsInternes(`<p>Un point (source : ${source}).</p>`) === "<p>Un point.</p>";

describe("étiquettes internes après le passage à « Axion-IA.com — »", () => {
  it("chaque étiquette des fiches reste masquée, et entre dans la liste dérivée", () => {
    expect(SOURCES.filter((s) => !masquee(s))).toEqual([]);
    const connus = new Set(intitulesDocumentsInternes());
    const absents = SOURCES.map((s) => s.replace(/^Axion-IA(?:\.com)?\s*—\s*/, "")).filter(
      (t) => !connus.has(t),
    );
    expect(absents).toEqual([]);
  });

  it("les anciennes étiquettes restent masquées, avec ou sans « source »", () => {
    expect(ANCIENNES.filter((s) => !masquee(s))).toEqual([]);
    for (const s of ANCIENNES) {
      expect(sansDocumentsInternes(`<p>Un point (${s}).</p>`), s).toBe("<p>Un point.</p>");
    }
  });
});
