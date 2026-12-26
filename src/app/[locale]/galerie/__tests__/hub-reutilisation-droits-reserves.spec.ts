import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  BREF_GALERIE_2027,
  DESCRIPTION_GALERIE_2027,
  FAQ_GALERIE_2027,
  LICENCE_2027,
  H1_GALERIE_2027,
  PASTILLE_GALERIE_2027,
  TITRE_GALERIE_2027,
} from "@/app/[locale]/galerie/_v2027/contenu-2027";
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

const EXCLUSION_FR = /images? (à droits réservés|réservées)/;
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
  vues.push(["région", contenuRegion("bretagne")!]);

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

describe("la galerie ne dit plus « libres de droits » (décision du 22/12/2026)", () => {
  const FORMULE = "réutilisables sous licence CC BY 4.0, hors logos et images réservées";

  it("aucun texte du dossier de la galerie", () => {
    const dossier = join(process.cwd(), "src/app/[locale]/galerie");
    const fichiers = readdirSync(dossier, { recursive: true })
      .map(String)
      .filter((f) => /\.tsx?$/.test(f) && !f.includes("__tests__"));
    expect(fichiers.length).toBeGreaterThan(8);
    const fautifs = fichiers.filter((f) =>
      // Les commentaires peuvent citer l'ancienne formule.
      /libres?(\$\{[^}]*\})? de droits|royalty-free|images libres/i.test(
        readFileSync(join(dossier, f), "utf8").replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, ""),
      ),
    );
    expect(fautifs).toEqual([]);
  });

  it("titre, H1 et textes disent la formule exacte", () => {
    const h1 = `${H1_GALERIE_2027.avant}${H1_GALERIE_2027.accent}${H1_GALERIE_2027.apres}`;
    expect(h1).toBe("Banque d’images sur l’IA, CC BY 4.0 sauf images réservées");
    expect(HUB_GENERAL_FR.h1).toBe(h1);
    for (const t of [DESCRIPTION_GALERIE_2027, BREF_GALERIE_2027]) expect(t).toContain(FORMULE);
    expect(PASTILLE_GALERIE_2027).toBe("CC BY 4.0, hors logos et images réservées");
    expect(TITRE_GALERIE_2027).toMatch(/CC BY 4\.0 sauf réservées/);
    expect(TITRE_GALERIE_2027.length).toBeLessThanOrEqual(60);
    expect(DESCRIPTION_GALERIE_2027.length).toBeLessThanOrEqual(160);
  });
});

describe("IMAGES-171 : aucun texte général ne donne toutes les images pour réutilisables", () => {
  const SUR_SA_PAGE =
    /licence[^.]*(indiquée|affichée) sur (sa page|la page de l['’]image|la page de chaque image)/i;
  /** La page d'une image faite par IA n'annonce aucune licence : la promesse serait fausse. */
  const PROMESSE_FAUSSE = /licence de chaque image est (indiquée|affichée)/i;
  const IMAGES_IA =
    /(images|celles) faites par IA( n['’]annoncent aucune licence|, sans licence annoncée| : (aucune|sans) licence annoncée)/i;
  const region = contenuRegion("bretagne")!;
  const vues = Object.entries({
    général: HUB_GENERAL_FR,
    ...HUB_PAR_MODULE_FR,
    ...HUB_PAR_THEME_FR,
    région: region,
  }).filter(([nom]) => nom !== "logo");

  it.each(vues)("%s : l'introduction met à part les images faites par IA", (_nom, vue) => {
    expect(vue.intro).toMatch(IMAGES_IA);
    expect(vue.intro).toMatch(EXCLUSION_FR);
    expect(`${vue.intro} ${vue.meta}`).not.toMatch(PROMESSE_FAUSSE);
    expect(vue.intro).not.toMatch(/Chaque image est réutilisable|Les images sont proposées/);
    // Les images faites par IA n'annoncent aucune licence : la description ne promet pas la CC BY.
    expect(vue.meta).not.toMatch(/CC BY/);
  });

  it("les réponses et les gestes du hub ne valent que pour les images CC BY", () => {
    for (const t of [DESCRIPTION_GALERIE_2027, HUB_GENERAL_FR.meta]) {
      expect(t).toMatch(IMAGES_IA);
      expect(t).not.toMatch(PROMESSE_FAUSSE);
      expect(t.length).toBeLessThanOrEqual(160);
    }
    expect(HUB_GENERAL_FR.faq[0]!.answer).toMatch(SUR_SA_PAGE);
    expect(HUB_PAR_MODULE_FR.graphique.faq[0]!.answer).toMatch(SUR_SA_PAGE);
    expect(HUB_PAR_MODULE_FR.graphique.faq[1]!.answer).toMatch(SUR_SA_PAGE);
    expect(FAQ_GALERIE_2027[0].r).toMatch(SUR_SA_PAGE);
    expect(FAQ_GALERIE_2027[1].r).toMatch(SUR_SA_PAGE);
    for (const geste of [LICENCE_2027[0], LICENCE_2027[2]])
      expect(geste.texte).toContain("CC BY 4.0");
  });

  // IMAGES-172 : « ces images » n'a pas de « sa page ».
  it("la question sur « ces images » nomme la page de l'image", () => {
    for (const r of [HUB_GENERAL_FR.faq[0]!.answer, FAQ_GALERIE_2027[0].r])
      expect(r).toMatch(/licence indiquée sur la page de l['’]image est CC BY/);
  });

  it("le crédit vaut aussi pour les images réservées ; seule la reprise est limitée", () => {
    expect(HUB_GENERAL_FR.meta).toContain(
      "À reprendre avec leur crédit, hors logos Axion-IA.com et images à droits réservés.",
    );
    expect(HUB_PAR_MODULE_FR.graphique.intro).toContain(
      "Vous pouvez adapter celles qui sont sous licence Creative Commons CC BY",
    );
  });
});
