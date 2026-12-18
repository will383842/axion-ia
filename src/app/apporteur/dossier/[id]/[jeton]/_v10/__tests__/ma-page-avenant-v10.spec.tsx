// IMP-44 : « Ma page » et « Mon avenant » V10 (offre de priorité 18 h / 11 h).
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import type { ContexteEspace } from "../../_vues/contexte";
import { VueMaPageV10 } from "../VueMaPageV10";
import { VueMonAvenantV10 } from "../VueMonAvenantV10";
import { TEXTES_AVENANT_V10 } from "../textes-v10/avenant";
import { TEXTES_MA_PAGE_V10 } from "../textes-v10/ma-page";
import { INTERDITS_V10_TEXTES } from "./interdits";

const BASE = "/apporteur/dossier/6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b/jeton-valide";
const CTX: ContexteEspace = { mode: "apporteur", id: "x", jeton: "jeton-valide", base: BASE };
const CTX_CONSOLE: ContexteEspace = {
  mode: "console",
  id: "x",
  base: "/fr/console/apporteurs/x/espace",
};

const texte = (x: string) =>
  x
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/\s+/g, " ");

// Interdits propres à ces deux écrans (décision de Will du 17/12) : ni l'ancien avenant, ni contrainte.
const INTERDITS_AVENANT: ReadonlyArray<[string, RegExp]> = [
  ["« quatre heures ouvrées »", /quatre heures|4 ?h(eures)? ouvr/i],
  ["blocage", /blocage|bloqu/i],
  ["sanction", /sanction|p[ée]nalit/i],
  ["contrôle client", /contr[ôo]l/i],
  ["absences datées", /absence|absent/i],
];
const TOUS = [...INTERDITS_V10_TEXTES, ...INTERDITS_AVENANT];

const rendus = (): Array<[string, string]> => [
  [
    "ma page en ligne",
    texte(
      renderToStaticMarkup(<VueMaPageV10 ctx={CTX} etat="en_ligne" lienPublic="/fr/p/exemple" />),
    ),
  ],
  [
    "ma page à commencer",
    texte(renderToStaticMarkup(<VueMaPageV10 ctx={CTX} etat="a_commencer" />)),
  ],
  [
    "ma page console",
    texte(renderToStaticMarkup(<VueMaPageV10 ctx={CTX_CONSOLE} etat="en_preparation" />)),
  ],
  ["avenant éteint", texte(renderToStaticMarkup(<VueMonAvenantV10 ctx={CTX} />))],
  ["avenant ouvert", texte(renderToStaticMarkup(<VueMonAvenantV10 ctx={CTX} signatureOuverte />))],
  ["avenant console", texte(renderToStaticMarkup(<VueMonAvenantV10 ctx={CTX_CONSOLE} />))],
];

describe("IMP-44 : textes interdits", () => {
  for (const [nomVue, t] of rendus())
    for (const [nom, re] of TOUS)
      it(`${nomVue} : ni ${nom}`, () => {
        expect(t).not.toMatch(re);
      });

  it("les sources de textes ne contiennent aucun interdit", () => {
    const sources = ["avenant.ts", "ma-page.ts"].map((f) =>
      readFileSync(join(__dirname, "..", "textes-v10", f), "utf8"),
    );
    const valeurs = JSON.stringify([TEXTES_AVENANT_V10, TEXTES_MA_PAGE_V10]);
    for (const s of [valeurs, ...sources.map((x) => x.replace(/\/\*[\s\S]*?\*\//g, ""))])
      for (const [, re] of TOUS) expect(s).not.toMatch(re);
  });

  it("le détecteur échoue bien quand un texte interdit apparaît", () => {
    for (const mauvais of [
      "Bravo !",
      "Grenoble",
      "Aucun gain garanti",
      "avenant quatre heures ouvrées",
      "une sanction",
      "Axion-IA seul",
    ])
      expect(TOUS.some(([, re]) => re.test(mauvais))).toBe(true);
  });
});

describe("Mon avenant", () => {
  it("écrit la règle 18 h / 11 h, le rappel en option et la reprise sans commission", () => {
    const t = texte(renderToStaticMarkup(<VueMonAvenantV10 ctx={CTX} />));
    expect(t).toContain("de 9 h à 16 h (16 h exclu)");
    expect(t).toContain("jusqu'à 18 h le jour même");
    expect(t).toContain("y compris avant 9 h, le week-end et un jour férié");
    expect(t).not.toContain("avant 9 h comprise");
    expect(t.match(/heure de Paris/g)?.length).toBe(1);
    expect(t).toContain("jusqu'à 11 h le jour ouvré suivant");
    expect(t).toContain("en option un rappel 1 h avant");
    expect(t).toContain("Il est désactivé par défaut");
    expect(t).toContain("aucune obligation de rappeler");
    expect(t).not.toMatch(/gardées|répondez/);
    expect(t).toMatch(/Axion-IA\.com reprend la demande/);
    expect(t).toContain("vous ne touchez pas de commission sur cette demande");
    expect(t).not.toContain("Aucune commission n'est due");
  });

  it("dit comment prendre la demande (libellé réel du bouton), renvoie à l'article 3.5 et pose l'engagement unilatéral", () => {
    const t = texte(renderToStaticMarkup(<VueMonAvenantV10 ctx={CTX} />));
    expect(t).toContain("il suffit de cliquer sur « Je prends cette demande » dans votre espace");
    expect(t).not.toContain("il suffit de la prendre");
    expect(t).toContain("Cette demande suit alors la règle de l'article 3.5 du contrat.");
    expect(t).toContain(
      "L'offre de priorité est un engagement unilatéral d'Axion-IA.com : elle ne crée aucune obligation à votre charge.",
    );
    // La signature ne contredit pas l'engagement unilatéral : signer, c'est accepter d'en bénéficier, rien d'autre.
    expect(t).toContain("Signer l'avenant, c'est seulement accepter d'en bénéficier");
    expect(t).not.toMatch(/vous vous engagez|vous devez/i);
  });

  it("le bouton de signature est désactivé tant que l'interrupteur est éteint, sans formulaire", () => {
    const html = renderToStaticMarkup(<VueMonAvenantV10 ctx={CTX} />);
    expect(html).toMatch(/<button[^>]*disabled/);
    expect(html).not.toMatch(/<form|<input|href="[^"]*accepter/i);
    expect(texte(html)).toContain("La signature n'est pas encore ouverte");
  });

  it("espace apporteur : bouton désactivé même interrupteur allumé (signature pas branchée)", () => {
    const html = renderToStaticMarkup(<VueMonAvenantV10 ctx={CTX} signatureOuverte />);
    expect(html).toMatch(/<button[^>]*disabled/);
  });

  it("vue administrateur : bouton désactivé même interrupteur allumé, aucun lien", () => {
    const html = renderToStaticMarkup(<VueMonAvenantV10 ctx={CTX_CONSOLE} signatureOuverte />);
    expect(html).toMatch(/<button[^>]*disabled/);
    expect(html).not.toContain("<a ");
  });
});

describe("Ma page", () => {
  it("mène à la modification (lien vers l'avenant retiré), en espace apporteur", () => {
    const html = renderToStaticMarkup(
      <VueMaPageV10 ctx={CTX} etat="en_ligne" lienPublic="/fr/p/exemple" />,
    );
    expect(html).toContain(`href="${BASE}/ma-page"`);
    expect(html).not.toContain("avenant-page");
    expect(html).not.toContain("Lire l'offre de priorité");
    expect(html).toContain('href="/fr/p/exemple"');
  });

  it("vue administrateur : aucun lien ni formulaire", () => {
    const html = renderToStaticMarkup(
      <VueMaPageV10 ctx={CTX_CONSOLE} etat="en_ligne" lienPublic="/fr/p/exemple" />,
    );
    expect(html).not.toMatch(/<a |<form|<button/);
  });
});
