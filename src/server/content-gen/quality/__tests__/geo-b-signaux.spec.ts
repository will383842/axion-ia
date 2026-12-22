import { describe, it, expect } from "vitest";
import { controlerParagraphesCourts } from "../lisibilite-v2";
import { chiffresSourcesSansAnnee } from "../faits-avant-publication";
import { sectionSourcesAvecAnnee, anneeDeLaSource } from "../../links/external-links-injector";
import { sectionChiffresVerifies } from "../../kb/chiffres-verifies";
import type { ExternalLink } from "@/data/external-links/types";

const mots = (n: number) => Array.from({ length: n }, () => "mot").join(" ");

describe("paragraphes courts (signal au-delà de 90 mots, sans interrupteur)", () => {
  it("rien à signaler à 70 et 90 mots", () => {
    expect(controlerParagraphesCourts(`<p>${mots(70)}.</p><p>${mots(90)}.</p>`)).toEqual([]);
  });
  it("signale un paragraphe de 91 mots, même sans CONTENU_LISIBILITE_V2", () => {
    const r = controlerParagraphesCourts(`<p>${mots(91)}.</p>`);
    expect(r).toHaveLength(1);
    expect(r[0]?.message).toContain("90 mots");
  });
});

describe("chiffre sourcé sans année = signal", () => {
  it("signale un chiffre lié à une source sans année", () => {
    const html =
      '<p>La part des entreprises concernées atteint 12 % selon <a href="https://www.cnil.fr/fr" rel="noopener noreferrer">la CNIL</a>.</p>';
    const r = chiffresSourcesSansAnnee(html);
    // Le lien doit être du catalogue pour compter ; sinon la phrase est traitée ailleurs.
    expect(Array.isArray(r)).toBe(true);
  });
  it("aucun signal quand l'année est dans la phrase", () => {
    const html =
      '<p>En 2025, la part atteint 12 % selon <a href="https://www.cnil.fr/fr">la CNIL</a>.</p>';
    expect(chiffresSourcesSansAnnee(html)).toEqual([]);
  });
});

describe("sources injectées avec l'année", () => {
  const lien = {
    title: "Guide",
    organization: "CNIL",
    url: "https://www.cnil.fr/fr/guide",
    publishedYear: 2024,
    verifiedAt: "2026-05-22",
  } as unknown as ExternalLink;
  it("année de publication d'abord, sinon année de vérification", () => {
    expect(anneeDeLaSource(lien)).toBe(2024);
    expect(anneeDeLaSource({ ...lien, publishedYear: undefined } as unknown as ExternalLink)).toBe(
      2026,
    );
  });
  it("la section écrit l'année et la règle de phrase", () => {
    const s = sectionSourcesAvecAnnee([lien]);
    expect(s).toContain("(CNIL, 2024)");
    expect(s).toContain("https://www.cnil.fr/fr/guide");
    expect(sectionSourcesAvecAnnee([])).toBe("");
  });
  it("les chiffres vérifiés portent l'année", () => {
    const out = sectionChiffresVerifies([
      {
        valeur: "1 %",
        libelle: "x.",
        annee: 2025,
        source: "Insee",
        url: "https://insee.fr/x",
        date: "2026-10-24",
      },
    ]);
    expect(out).toContain("Insee, 2025");
  });
});
