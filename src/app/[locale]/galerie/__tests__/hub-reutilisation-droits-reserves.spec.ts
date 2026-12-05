import { describe, expect, it } from "vitest";
import {
  HUB_GENERAL_FR,
  HUB_PAR_MODULE_FR,
  type ContenuHub,
} from "@/app/[locale]/galerie/hub-contenu";
import { HUB_PAR_THEME_FR, contenuRegion } from "@/app/[locale]/galerie/hub-contenu-vues";
import fr from "@/messages/fr.json";
import en from "@/messages/en.json";

/** Un texte qui invite à reprendre une image. */
const INVITE_FR =
  /réutilis|reprenez|reprendre|\breprises?\b|CC BY|Creative Commons|adapter|libres? de droits/i;
const INVITE_EN = /reus|CC BY|Creative Commons|royalty-free|freely|free use/i;

const EXCLUSION_FR = /images? à droits réservés/;
const EXCLUSION_EN =
  /reserved[- ]rights images|images? with reserved rights|reserved-rights images/i;

function textesDe(nom: string, vue: ContenuHub): Array<[string, string]> {
  return [
    [`${nom} meta`, vue.meta],
    [`${nom} intro`, vue.intro],
    ...vue.faq.map((q, i): [string, string] => [`${nom} faq ${i}`, q.answer]),
  ];
}

describe("hub galerie : aucune invitation à réutiliser sans l'exclusion « images à droits réservés »", () => {
  const vues: Array<[string, ContenuHub]> = [
    ["général", HUB_GENERAL_FR],
    ...Object.entries(HUB_PAR_MODULE_FR).filter(([k]) => k !== "logo"),
    ...Object.entries(HUB_PAR_THEME_FR),
  ];
  const region = contenuRegion("Bretagne");
  if (region) vues.push(["région", region]);

  it("couvre les vues", () => {
    expect(vues.length).toBeGreaterThan(10);
  });

  it.each(vues.flatMap(([n, v]) => textesDe(n, v)))("%s", (_nom, texte) => {
    if (INVITE_FR.test(texte)) expect(texte).toMatch(EXCLUSION_FR);
  });

  it("le FAQPage du hub général dit aussi l'exclusion", () => {
    const rep = HUB_GENERAL_FR.faq[0]!.answer;
    expect(rep).toMatch(EXCLUSION_FR);
    expect(rep).toMatch(/logos/);
  });
});

describe("accueil presse : le bandeau banque d'images garde l'exclusion (FR et EN)", () => {
  const cles = ["imageBankDescription", "imageBankLicenseNote"] as const;
  const bloc = (m: unknown) =>
    m as { presse?: Record<string, string>; press?: Record<string, string> };
  it.each(cles)("fr %s", (cle) => {
    const t = Object.values(fr as Record<string, Record<string, string>>)
      .map((s) => s?.[cle])
      .find((x) => typeof x === "string")!;
    expect(INVITE_FR.test(t)).toBe(true);
    expect(t).toMatch(EXCLUSION_FR);
  });
  it.each(cles)("en %s", (cle) => {
    const t = Object.values(en as Record<string, Record<string, string>>)
      .map((s) => s?.[cle])
      .find((x) => typeof x === "string")!;
    expect(INVITE_EN.test(t)).toBe(true);
    expect(t).toMatch(EXCLUSION_EN);
  });
  void bloc;
});

describe("presse : méta et chapeau gardent l'exclusion", () => {
  it("fr", () => {
    const p = fr as unknown as { press?: Record<string, string>; presse?: Record<string, string> };
    const bloc = Object.values(fr as Record<string, Record<string, string>>).find(
      (s) => s && typeof s === "object" && "heroDescription" in s && "imageBankCta" in s,
    )!;
    void p;
    expect(bloc.metaDescription).toMatch(EXCLUSION_FR);
    expect(bloc.heroDescription).toMatch(EXCLUSION_FR);
  });
  it("en", () => {
    const bloc = Object.values(en as Record<string, Record<string, string>>).find(
      (s) => s && typeof s === "object" && "heroDescription" in s && "imageBankCta" in s,
    )!;
    expect(bloc.heroDescription).toMatch(EXCLUSION_EN);
  });
});
