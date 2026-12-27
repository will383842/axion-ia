/**
 * B03 : le mot commun « offre » (offre commerciale, offre fournisseur, offre allégée, votre offre)
 * n'est pas une offre de la maison. Textes inventés.
 */
import { describe, expect, it } from "vitest";
import { deposerArticle } from "../../depot/depot";
import { markdownValide, portsFactices, SUJET } from "../../depot/__tests__/outils";
import { evaluerTexteABlanc } from "../a-blanc";
import { appliquerPointFinal, DRAPEAU_POINT_FINAL } from "../point-final";
import { reglagesDepuisConfig } from "../observation";
import { messageRefusNonForcable } from "../../quality/refus-non-forcables";
import { evaluerB03 } from "../criteres/doctrine";
import type { ContenuPorte } from "../types";

const ETIQUETTE = "Exemple type, non tiré d'un client réel.";
const CALCUL =
  "Hypothèses : prix de vente 100 € HT, coût 60 € HT. Avec une remise de 10 pour cent, le prix passe à 90 € HT et la marge à 30 € HT.";
const bloc = (texte: string) => `<!--apport:A--><p>${ETIQUETTE} ${texte}</p><!--/apport-->`;
const EXEMPLE = bloc(CALCUL);

const juger = (
  corpsHtml: string,
  titre = "Adapter son offre commerciale quand les coûts montent",
) =>
  evaluerB03({
    contentType: "guide",
    titre,
    metaDescription: null,
    corpsHtml,
    directAnswer: null,
    keyTakeaway: null,
    champsSupplementaires: {},
    auteur: null,
    datePublished: null,
    dateModified: null,
  } as ContenuPorte);

describe("« offre » mot commun : l'exemple étiqueté reste accepté", () => {
  it.each([
    ["titre de l'article seul", EXEMPLE],
    ["titre de section", `<h2>Quelle offre protège la marge ?</h2><p>Un cas.</p>${EXEMPLE}`],
    ["offre allégée en titre", `<h2>Construire une offre allégée</h2>${EXEMPLE}`],
    ["offre commerciale avant", `<h2>Un cas</h2><p>Revoir l'offre commerciale.</p>${EXEMPLE}`],
    ["offre fournisseur avant", `<h2>Un cas</h2><p>Une offre fournisseur change.</p>${EXEMPLE}`],
    ["votre offre avant", `<h2>Un cas</h2><p>Reprenez votre offre.</p>${EXEMPLE}`],
    ["offre dans le bloc", bloc(`L'offre allégée se vend 90 € HT, coût 60 € HT.`)],
    ["seul prix affiché", bloc(`La journée : 1 490 € HT.`)],
    ["journée de véhicule", bloc(`Hypothèse : 1 journée de véhicule à 100 € HT.`)],
    ["offre après", `${EXEMPLE}<p>Ensuite, comparez chaque offre.</p>`],
    [
      "tout ensemble",
      `<h2>Quelle offre protège la marge ?</h2><p>Comparez votre offre commerciale et l'offre fournisseur.</p>${EXEMPLE}<p>Une offre allégée se teste.</p>`,
    ],
  ])("passe : %s", (_nom, html) => expect(juger(html).preuves).toEqual([]));
});

describe("restent refusés", () => {
  it.each([
    ["prix maison inventé", `<p>Notre offre commerciale coûte 90 € HT.</p>`],
    ["nous", bloc(`Nous facturons 90 € HT.`)],
    ["notre offre", bloc(`Notre offre : 90 € HT.`)],
    ["nos offres en titre", `<h2>Nos offres</h2>${EXEMPLE}`],
    ["Axion-IA", bloc(`L'offre Axion-IA : 90 € HT.`)],
    ["nom d'offre maison", bloc(`L'offre de formation : 90 € HT.`)],
    ["Journée IA", `<h2>L'offre Journée IA</h2>${EXEMPLE}`],
    ["sans étiquette", `<!--apport:A--><p>L'offre se vend 90 € HT.</p><!--/apport-->`],
    ["tarif actuel", bloc(`L'offre se vend 990 € HT.`)],
    ["ancien tarif", bloc(`L'offre se vend 1 990 € HT.`)],
    ["journée dans vos locaux", bloc(`Votre offre : une journée dans vos locaux, 950 € HT.`)],
    ["prix à la journée", bloc(`Offre commerciale : 950 € HT la journée.`)],
    ["demi-journée chez vous", bloc(`Demi-journée chez vous : 650 € HT.`)],
    ["journée sur place", bloc(`La journée sur place se vend 950 € HT.`)],
    [
      "votre offre, puis prix à la journée",
      `<p>Voici votre offre.</p>${bloc(`Prix 950 € HT la journée.`)}`,
    ],
    ["vos locaux avant", `<p>Une journée dans vos locaux.</p>${bloc(`Prix 950 € HT.`)}`],
    ["offres d'Axion avant", `<p>Les offres d'Axion :</p>${EXEMPLE}`],
  ])("échoue : %s", (_nom, html) => expect(juger(html).statut).toBe("echec"));
});

describe("approbation manuelle d'un guide", () => {
  it("ne refuse pas l'exemple étiqueté entouré du mot « offre »", () => {
    const bodyHtml = `<h2>Quelle offre protège la marge ?</h2><p>Revoyez l'offre commerciale.</p>${EXEMPLE}<h2>Construire une offre allégée</h2><p>Testez.</p>`;
    const sortie = { title: "Adapter son offre commerciale quand les coûts montent", bodyHtml };
    expect(messageRefusNonForcable("guide", sortie)).toBeNull();
  });
});

// Ce que la base garde vraiment (dépôt, chaîne) : corps SANS marqueurs, bloc rangé dans `apportsMarques`.
const APPORT = `<p>${ETIQUETTE} ${CALCUL}</p>`;
const enBase = (apport = APPORT, autour = "") => ({
  title: "Adapter son offre commerciale quand les coûts montent",
  bodyHtml: `<h2>Quelle offre protège la marge ?</h2><p>Revoyez l'offre commerciale.</p>${autour}${apport}`,
  apportsMarques: [{ type: "A", html: apport }],
});

function aBlanc(sortie: Record<string, unknown>, relectureHumaine = true): string[] {
  return evaluerTexteABlanc({
    contentType: "guide",
    sortie,
    entreeJob: null,
    catalogue: [],
    reglages: reglagesDepuisConfig(null),
    maintenant: new Date("2026-12-27T10:00:00Z"),
    env: {},
    relectureHumaine,
  }).echecs.map((e) => e.id);
}

async function pointFinal(sortie: Record<string, unknown>, validePar?: string): Promise<string> {
  const r = await appliquerPointFinal(
    { jobId: "j", contentType: "guide", sortie, validePar },
    {
      lireConfig: async () => null,
      ecrireVerdict: async () => undefined,
      maintenant: () => new Date("2026-12-27T10:00:00Z"),
      journal: () => undefined,
    },
    { [DRAPEAU_POINT_FINAL]: "true" },
  );
  return r.action === "retenir" ? `${r.code} ; ${r.raison}` : r.action;
}

describe("marqueurs retirés avant la base", () => {
  it("approbation à blanc : l'exemple conservé dans `apportsMarques` est reconnu", () => {
    expect(aBlanc(enBase())).not.toContain("B03");
  });

  it("à la génération (sans humain), rien ne change", () => {
    expect(aBlanc(enBase(), false)).toContain("B03");
  });

  it("restent refusés à l'approbation", () => {
    const sans = `<p>${CALCUL}</p>`;
    expect(aBlanc(enBase(sans))).toContain("B03");
    expect(aBlanc(enBase(`<p>${ETIQUETTE} Nous facturons 90 € HT.</p>`))).toContain("B03");
    expect(aBlanc(enBase(`<p>${ETIQUETTE} Forfait 1 990 € HT.</p>`))).toContain("B03");
    expect(aBlanc(enBase(APPORT, "<p>Nos offres :</p>"))).toContain("B03");
    // Bloc modifié depuis : il ne correspond plus au bloc conservé.
    const change = { ...enBase(), bodyHtml: `<p>${ETIQUETTE} Prix 80 € HT.</p>` };
    expect(aBlanc(change)).toContain("B03");
  });

  it("contrôle final : sévère sans humain, reconnaît l'exemple après approbation humaine", async () => {
    expect(await pointFinal(enBase())).toContain("B03");
    expect(await pointFinal(enBase(), "relecteur")).not.toContain("B03");
  });
});

describe("parcours réel d'un fichier déposé (markdown, puis base, puis approbation)", () => {
  it("le bloc étiqueté survit au retrait des marqueurs", async () => {
    const { ports, creer } = portsFactices();
    await deposerArticle(ports, [SUJET], {
      id: SUJET.id,
      markdown: markdownValide({
        corps: `## Quelle offre protège la marge ?\n\nRevoyez l'offre commerciale.\n\n<!--apport:A-->\n\n${ETIQUETTE} Prix de vente 100 € HT, coût 60 € HT, puis **90 € HT** après remise.\n\n<!--/apport-->\n`,
      }),
      ecrire: true,
    });
    const sortie = (creer.mock.calls[0] as unknown as [{ sortie: Record<string, unknown> }])[0]
      .sortie;
    expect(String(sortie.bodyHtml)).not.toContain("apport:");
    expect(String(sortie.bodyHtml)).toContain("90 € HT");
    expect(aBlanc(sortie, false)).toContain("B03");
    expect(aBlanc(sortie)).not.toContain("B03");
  });
});
