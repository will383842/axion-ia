// CARTE-3 : la politique de confidentialité dit la vérité sur la page générique (mise en ligne dès la signature,
// intérêt légitime, retrait à tout moment, plus de limite de 90 jours), et reste identique au texte v2 du fichier de
// textes. La v1 (déjà écrite pour la signature) n'est pas modifiée.
import { describe, expect, it } from "vitest";
import { LEGAL_PAGES } from "@/content/legal";
import {
  POLITIQUE_PAGE_COLLABORATEURS_EN,
  POLITIQUE_PAGE_COLLABORATEURS_EN_V2,
  POLITIQUE_PAGE_COLLABORATEURS_FR,
  POLITIQUE_PAGE_COLLABORATEURS_FR_V2,
} from "../page-provisoire-textes";

const politique = LEGAL_PAGES.find((p) => p.slug === "politique-confidentialite");
const sectionFr = politique?.fr.sections.find((s) => s.anchor === "page-des-collaborateurs");
const sectionEn = politique?.en.sections.find((s) => s.anchor === "page-des-collaborateurs");

describe("politique : section « Page des collaborateurs sur notre site »", () => {
  it("l'ancre est inchangée, FR et EN", () => {
    expect(sectionFr?.title).toBe("Page des collaborateurs sur notre site");
    expect(sectionEn).toBeDefined();
  });

  it("FR : plus d'accord préalable pour la page générique, base légale intérêt légitime", () => {
    const t = sectionFr?.body ?? "";
    expect(t).not.toMatch(/seulement si vous l'acceptez/);
    expect(t).not.toMatch(/si vous cochez la case/);
    expect(t).not.toMatch(/votre consentement \(RGPD art\. 6\.1\.a\), que vous pouvez retirer/);
    expect(t).toContain("intérêt légitime");
    expect(t).toContain("6.1.f");
    expect(t).toContain("dès que votre contrat est signé par les deux parties");
    expect(t).toContain("Collaborateur d'Axion-IA.com");
  });

  it("FR : retrait à tout moment, sans motif ni conséquence sur le contrat ; pas de limite de 90 jours", () => {
    const t = sectionFr?.body ?? "";
    expect(t).toMatch(/à tout moment, sans motif et sans conséquence sur votre contrat/);
    expect(t).toContain("jusqu'à la fin de votre contrat");
    expect(t).not.toMatch(/90 jours/);
  });

  it("FR : ce qui n'est jamais affiché, et la page finale seulement avec l'accord", () => {
    const t = sectionFr?.body ?? "";
    expect(t).toContain("Ne sont jamais affichés : votre nom de famille, votre ville, votre photo");
    expect(t).toMatch(/Page finale[^.]*remplace la page générique[^.]*seulement avec votre accord/);
  });

  it("FR : la page peut être proposée aux moteurs de recherche, avec l'initiale du prénom seulement", () => {
    const t = sectionFr?.body ?? "";
    expect(t).not.toContain("Elle n'est pas proposée aux moteurs de recherche");
    expect(t).not.toContain("sur la carte de l'équipe et sur la page de votre département");
    expect(t).not.toContain("vos initiales");
    expect(t).toContain(
      "Elle apparaît aussi sur la page de l'équipe, sur la carte et sur la page de votre département. Elle peut être proposée aux moteurs de recherche.",
    );
    expect(t).toContain("l'initiale de votre prénom");
  });

  it("EN : la page peut être proposée aux moteurs de recherche, avec l'initiale du prénom seulement", () => {
    const t = sectionEn?.body ?? "";
    expect(t).not.toContain("It is not offered to search engines");
    expect(t).not.toContain("on the team map and on the page of your département");
    expect(t).not.toContain("your initials");
    expect(t).toContain(
      "It also appears on the team page, on the map and on the page of your département. It may be offered to search engines.",
    );
    expect(t).toContain("the initial of your first name");
  });

  it("aucun mot « apporteur » dans le texte public", () => {
    expect(sectionFr?.body.toLowerCase()).not.toContain("apporteur");
    expect(sectionEn?.body.toLowerCase()).not.toMatch(/introducer|apporteur/);
  });

  it("EN : retrait à tout moment et intérêt légitime", () => {
    const t = sectionEn?.body ?? "";
    expect(t).not.toMatch(/only if you agree/);
    expect(t).toContain("legitimate interest");
    expect(t).toMatch(/at any time, without giving a reason and with no effect on your contract/);
    expect(t).not.toMatch(/90 days/);
  });

  it("identique à la v2 du fichier de textes (FR et EN)", () => {
    expect(sectionFr?.body).toBe(POLITIQUE_PAGE_COLLABORATEURS_FR_V2.texte);
    expect(sectionEn?.body).toBe(POLITIQUE_PAGE_COLLABORATEURS_EN_V2.texte);
  });

  it("la v1 n'a pas bougé : toujours « seulement si vous l'acceptez »", () => {
    expect(POLITIQUE_PAGE_COLLABORATEURS_FR.texte).toContain("seulement si vous l'acceptez");
    expect(POLITIQUE_PAGE_COLLABORATEURS_EN.texte).toContain("only if you agree");
  });
});
