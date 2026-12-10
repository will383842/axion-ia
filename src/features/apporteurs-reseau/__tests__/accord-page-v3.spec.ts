/**
 * Lot 3 — accord de publication v3 : texte validé par Will figé (SHA-256), versions acceptées, phrases honnêtes.
 */
import { createHash } from "node:crypto";

import { describe, expect, it } from "vitest";

import {
  ACCORD_PAGE_V2_PARAGRAPHES,
  ACCORD_PAGE_V3_EMPREINTE_SHA256,
  ACCORD_PAGE_V3_PARAGRAPHES,
  ACCORD_PAGE_V3_TEXTE,
  TEAM_CONSENT_VERSIONS,
  accordPublicationApporteurValide,
  texteConsentementParVersion,
} from "@/lib/equipe/donnees/consentements";
import { refusMiseEnLigne } from "@/server/equipe/publier";

import { parcoursAccordV3 } from "../accord-v3";
import {
  ACCORD_PAGE_V3,
  BANDEAU_PAGE_V3,
  aAccordPagePublication,
  aAccordPageV2,
  aAccordPageV3,
} from "../page-equipe-regles";
import {
  TEXTES_MA_PAGE_V2,
  TEXTES_MA_PAGE_V3,
  textesMaPage,
} from "../../../app/apporteur/dossier/[id]/[jeton]/ma-page/textes-v2";

const TEXTE_WILL =
  "J'accepte que Axion-IA.com publie ma page web, avec mon prénom, ma photo et mon parcours. Ses agents IA la rédigent et l'optimisent pour moi. Je reçois un e-mail dès qu'elle est en ligne, et je peux à tout moment demander une modification ou la retirer.";

describe("(a) le texte de l'accord v3", () => {
  it("est celui de Will, mot pour mot, et son empreinte SHA-256 est figée", () => {
    expect(ACCORD_PAGE_V3_TEXTE).toBe(TEXTE_WILL);
    const h = createHash("sha256").update(ACCORD_PAGE_V3_TEXTE, "utf8").digest("hex");
    expect(h).toBe(ACCORD_PAGE_V3_EMPREINTE_SHA256);
    expect(h).toBe("73e41d11e3e6f598d05c74aaba66071fd583efaff0ee7ceb20015eecbb94eef9");
  });
  it("est la preuve de la version team-publication-apporteur-v3 (et v2 intacte)", () => {
    const v3 = TEAM_CONSENT_VERSIONS.publication.apporteurV3;
    expect(v3.version).toBe("team-publication-apporteur-v3");
    expect(v3.texte).toContain(TEXTE_WILL);
    expect(v3.texte).toBe(
      ACCORD_PAGE_V3_PARAGRAPHES.map((p) => `${p.titre} ${p.texte}`).join("\n\n"),
    );
    expect(texteConsentementParVersion("publication", "team-publication-apporteur-v3")).toBe(
      v3.texte,
    );
    expect(TEAM_CONSENT_VERSIONS.publication.apporteurV2.version).toBe(
      "team-publication-apporteur-v2",
    );
    expect(texteConsentementParVersion("publication", "team-publication-apporteur-v2")).toContain(
      "je vois ma page reformulée",
    );
  });
  it("l'écran montre les paragraphes v3, dont la phrase de Will telle quelle, sans mention d'aperçu", () => {
    expect(ACCORD_PAGE_V3.paragraphes).toBe(ACCORD_PAGE_V3_PARAGRAPHES);
    expect(ACCORD_PAGE_V3.paragraphes.map((p) => p.texte)).toContain(TEXTE_WILL);
    expect(JSON.stringify(ACCORD_PAGE_V3)).not.toMatch(
      /aperçu|je vois ma page|je l'envoie|reformul/i,
    );
  });
  it("garde tous les paragraphes de l'accord v2, sauf « La reformulation » (remplacé par la phrase de Will)", () => {
    const v3 = new Map(ACCORD_PAGE_V3_PARAGRAPHES.map((p) => [p.titre, p.texte]));
    for (const p of ACCORD_PAGE_V2_PARAGRAPHES) {
      if (p.titre === "La reformulation.") {
        expect(v3.has(p.titre)).toBe(false);
        continue;
      }
      expect(v3.has(p.titre)).toBe(true);
      // « Mon contrat » est adapté (il citait la reformulation) ; les autres sont repris mot pour mot.
      if (p.titre === "Mon contrat.") {
        expect(v3.get(p.titre)).toContain("article 22 ter");
        expect(v3.get(p.titre)).not.toMatch(/reformul/i);
      } else {
        expect(v3.get(p.titre)).toBe(p.texte);
      }
    }
    expect(ACCORD_PAGE_V3_PARAGRAPHES).toHaveLength(ACCORD_PAGE_V2_PARAGRAPHES.length);
    const t = TEAM_CONSENT_VERSIONS.publication.apporteurV3.texte;
    for (const mot of [
      "prénom seulement",
      "petit logo",
      "Williams Jullin",
      "sans délai",
      "subordination",
    ]) {
      expect(t).toContain(mot);
    }
  });
});

describe("(b) versions acceptées pour la mise en ligne", () => {
  const base = { status: "a_valider", apporteurReseauId: "a1" };
  it("accepte la v2 et la v3, refuse toute autre version", () => {
    expect(
      refusMiseEnLigne({ ...base, publicationConsentVersion: "team-publication-apporteur-v2" }),
    ).toBeNull();
    expect(
      refusMiseEnLigne({ ...base, publicationConsentVersion: "team-publication-apporteur-v3" }),
    ).toBeNull();
    for (const v of [
      "team-publication-apporteur-v1",
      "team-publication-v1",
      "team-publication-apporteur-v4",
      null,
      "",
    ]) {
      expect(refusMiseEnLigne({ ...base, publicationConsentVersion: v })).not.toBeNull();
    }
  });
  it("les aides de version", () => {
    expect(accordPublicationApporteurValide("team-publication-apporteur-v3")).toBe(true);
    expect(accordPublicationApporteurValide("team-publication-apporteur-v1")).toBe(false);
    const v3 = { publicationConsentVersion: "team-publication-apporteur-v3" };
    expect(aAccordPageV3(v3)).toBe(true);
    expect(aAccordPageV2(v3)).toBe(false);
    expect(aAccordPagePublication(v3)).toBe(true);
    expect(aAccordPagePublication({ publicationConsentVersion: null })).toBe(false);
  });
});

describe("(c) quel parcours montrer : l'accord signé fait foi", () => {
  const v2 = (status: string) => ({
    publicationConsentVersion: "team-publication-apporteur-v2",
    status,
  });
  it("fiche v3 : v3, même interrupteur éteint", () => {
    expect(
      parcoursAccordV3({
        fiche: { publicationConsentVersion: "team-publication-apporteur-v3", status: "a_valider" },
        interrupteur: false,
      }),
    ).toBe(true);
  });
  it("fiche v2 avancée : v2, même interrupteur allumé (pas de mensonge)", () => {
    for (const s of ["en_apercu", "a_valider", "publie"]) {
      expect(parcoursAccordV3({ fiche: v2(s), interrupteur: true })).toBe(false);
    }
  });
  it("sinon : l'interrupteur décide", () => {
    expect(parcoursAccordV3({ fiche: null, interrupteur: true })).toBe(true);
    expect(parcoursAccordV3({ fiche: null, interrupteur: false })).toBe(false);
    expect(parcoursAccordV3({ fiche: v2("brouillon"), interrupteur: true })).toBe(true);
  });
});

describe("(d) phrases de l'apporteur : jamais de publication immédiate, jamais d'aperçu à valider en v3", () => {
  const v3 = JSON.stringify([
    TEXTES_MA_PAGE_V3.intro,
    TEXTES_MA_PAGE_V3.introPictos,
    TEXTES_MA_PAGE_V3.accordResume.map((r) => r.texte),
    TEXTES_MA_PAGE_V3.sousBouton,
    TEXTES_MA_PAGE_V3.accordTexte,
    BANDEAU_PAGE_V3,
  ]);
  it("le bandeau est celui de Will", () => {
    expect(BANDEAU_PAGE_V3).toBe(
      "Nos agents IA améliorent votre page web ; nous la vérifions avant sa mise en ligne, et vous pouvez demander une modification ou la retirer à tout moment.",
    );
  });
  it("aucune phrase v3 ne parle de voir, relire ou valider avant publication", () => {
    expect(v3).not.toMatch(
      /vous validez|je relis|relire|vous voyez votre page|avant de l'envoyer|aperçu/i,
    );
    expect(v3).not.toMatch(/immédiat|tout de suite|aussitôt/i);
  });
  it("la fiche v2 garde ses phrases (rien ne change dans ce sens)", () => {
    expect(textesMaPage(false)).toBe(TEXTES_MA_PAGE_V2);
    expect(textesMaPage(true).introPictos).toContain("Rédigée par nos agents IA");
    expect(TEXTES_MA_PAGE_V2.introPictos).toContain("Vérifiée avant publication");
  });
});
