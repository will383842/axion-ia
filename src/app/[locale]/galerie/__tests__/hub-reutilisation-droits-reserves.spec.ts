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

type Blocs = Record<string, unknown>;

/** Le bloc de messages qui porte le bandeau « banque d'images » de la presse. */
function blocPresse(messages: unknown): Record<string, string> {
  const bloc = Object.values(messages as Blocs).find(
    (b) => typeof b === "object" && b !== null && "imageBankCta" in b,
  );
  return bloc as Record<string, string>;
}

describe("presse : le bandeau banque d'images, la méta et le chapeau gardent l'exclusion", () => {
  const frP = blocPresse(fr);
  const enP = blocPresse(en);

  it.each(["imageBankDescription", "imageBankLicenseNote", "metaDescription", "heroDescription"])(
    "fr %s",
    (cle) => {
      expect(frP[cle]).toMatch(EXCLUSION_FR);
    },
  );
  it.each(["imageBankDescription", "imageBankLicenseNote", "heroDescription"])("en %s", (cle) => {
    expect(INVITE_EN.test(enP[cle]!)).toBe(true);
    expect(enP[cle]).toMatch(EXCLUSION_EN);
  });
});
