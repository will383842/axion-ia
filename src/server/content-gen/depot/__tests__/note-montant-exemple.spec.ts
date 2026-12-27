import { describe, expect, it } from "vitest";
import { deposerArticle } from "../depot";
import type { DoctrineCheckResult, DoctrineViolation } from "../../quality/doctrine-check";
import { doctrinePasseePourLaNote } from "../../quality/note-doctrine";
import { findNonSsotPrices } from "../../quality/price-gate";
import { SUJET, markdownValide, portsFactices } from "./outils";

const violation = (pattern: string): DoctrineViolation => ({
  pattern,
  severity: "block",
  reason: "test",
  occurrences: 1,
});

/** Même règle que `checkDoctrine` pour les montants, sans la base (phrases interdites). */
function doctrineDe(texte: string, autres: DoctrineViolation[] = []): DoctrineCheckResult {
  const blockingViolations = [
    ...findNonSsotPrices(texte).map(({ amount }) => violation(`prix-non-SSOT:${amount}`)),
    ...autres,
  ];
  return {
    passed: blockingViolations.length === 0,
    blockingViolations,
    warnings: [],
    infos: [],
    axionIaCentricRatio: 1,
  };
}

const section = (phrase: string) => `## Un exemple chiffré\n\n${phrase}\n`;

async function deposer(corps: string, autres: DoctrineViolation[] = [], neutre = false) {
  const { ports, creer } = portsFactices({
    doctrine: async (t: string) => (neutre ? doctrineDe("") : doctrineDe(t, autres)),
  });
  const r = await deposerArticle(ports, [SUJET], {
    id: "E01",
    markdown: markdownValide({ corps: section(corps) }),
    ecrire: true,
  });
  expect(r.issue).toBe("ecrit");
  const d = (creer.mock.calls[0] as unknown[])[0] as {
    sortie: { indexationTier: string };
    scores: { quality: number };
  };
  return { note: d.scores.quality, tier: d.sortie.indexationTier };
}

const EXEMPLE =
  "Un restaurant vend un plat à 9,80 € et paie 300 € de matières premières chaque semaine.";
const PRIX_MAISON = "Notre audit coûte 3 500 € et dure deux jours dans vos locaux.";

describe("dépôt : un montant d'exemple ne coûte pas 30 points", () => {
  it("garde la note et le classement d'un article sans faute", async () => {
    expect(doctrineDe(EXEMPLE).passed).toBe(false);
    expect(await deposer(EXEMPLE)).toEqual(await deposer(EXEMPLE, [], true));
  });

  it("retire toujours 30 points pour un prix maison hors grille, même entouré d'exemples", async () => {
    for (const corps of [PRIX_MAISON, `${EXEMPLE}\n\n${PRIX_MAISON}`]) {
      const sansFaute = await deposer(corps, [], true);
      expect((await deposer(corps)).note).toBe(sansFaute.note - 30);
    }
  });

  it.each([
    "Notre audit coûte 3500 € et dure deux jours.",
    "Nous demandons 3500€ HT pour deux jours.",
    "| Prestation | Prix |\n| --- | --- |\n| Notre audit | 3500 € |",
    "L'audit IA approfondi coûte 3 500 €.",
    "Comptez 3 500 € HT pour un audit IA.",
    "La formation IA démarre à 1 900 € HT par personne.",
    "Une formation IA coûte 1 900 € HT.",
    "Réservez votre audit à 3 500 €.",
    "Prix de l'audit : 3 500 €.",
    "Tarif : 3 500 € HT.",
    "L'audit coûte 3 500 € et vous fait économiser 12 000 € par an.",
    "Combien coûte un audit IA ? 3 500 € pour deux jours.",
    "Un accompagnement IA est facturé 2 k€ par mois.",
    "| Offre | Prix |\n| --- | --- |\n| Audit IA | 3 500 € HT |",
    "| Audit IA | Durée |\n| --- | --- |\n| 3 500 € | deux jours |",
    "Nous réalisons un audit IA complet. Il coûte 3 500 €.",
    "Nous formons vos équipes avec une formation IA. Le tarif est de 1 900 € HT.",
    "Nous proposons un accompagnement. Comptez 2 000 € HT par mois.",
    "L'accompagnement coûte 2 000 € par mois.",
    "L'automatisation de vos devis est facturée 3 500 €.",
    "La mise en place coûte 3 500 € HT.",
    "L'atelier coûte 900 €.",
    "Un atelier d'une demi-journée : 900 € HT.",
    "Notre forfait est à 900 € par mois.",
    "La formation IA coûte 1 900 € HT, un tarif sous le marché.",
    "Contrairement aux agences, l'audit IA coûte 3 500 € HT.",
    "L'audit IA coûte 3 500 €, sans abonnement à un logiciel de gestion.",
    "Une mission de deux jours coûte 3 500 € HT.",
    "La conférence coûte 1 500 € HT.",
    "Le diagnostic coûte 900 € HT.",
    "La prestation est facturée 3 500 € HT.",
    "Le programme complet coûte 4 900 € HT.",
    "Investissement : 3 500 € HT.",
    "Budget : 3 500 € HT pour deux jours chez vous.",
    "À partir de 900 € HT.",
    "Dès 900 € HT par mois.",
    "### Audit IA\n\n3 500 € HT pour deux jours.",
    "### Le prix d'une formation IA\n\n1 900 € HT par personne.",
    "### Tarif de l'audit IA\n\n3 500 €, tout compris.",
    "**Audit IA**\n\n3 500 € HT",
    "- Audit IA\n- 3 500 € HT",
    "### Accompagnement mensuel\n\n2 000 € HT par mois.",
    "### Diagnostic\n\n900 € HT.",
    "### Conférence\n\n1 500 € HT.",
    "### Atelier d'une demi-journée\n\n900 € HT par groupe.",
    "### Mise en place\n\n3 500 € HT.",
    "### Audit IA\n\nEnviron 3 500 € HT.",
    "### Audit IA\n\nEntre 2 000 et 3 500 € HT.",
    "### Audit IA\n\n2 000 à 3 500 € HT.",
    "Combien coûte un audit IA ? Un budget de 3 500 € est à prévoir.",
    "Combien coûte une formation IA ? Une journée coûte 1 900 € par groupe.",
    "L'audit IA coûte 3 500 € HT, moins qu'un cabinet.",
    "L'audit IA coûte 3 500 € HT, moins cher qu'un cabinet.",
  ])("retire 30 points pour le prix d'une offre, seul ou près d'un exemple : %s", async (prix) => {
    for (const corps of [prix, `${EXEMPLE}\n\n${prix}`]) {
      const sansFaute = await deposer(corps, [], true);
      const avec = await deposer(corps, [violation("prix-non-SSOT:300 €")]);
      expect(avec.note).toBe(sansFaute.note - 30);
    }
  });

  it.each([
    "Un artisan facture une intervention 80 € et un déplacement 25 €.",
    "Une amende de 1 500 € peut être prononcée.",
    "Un salarié payé 2 400 € par mois occupe un local loué 900 €.",
    "Un logiciel de facturation coûte 30 € par mois.",
    "Un cabinet d'audit concurrent demande 4 000 €.",
    "Imaginons une formation à 600 € pour deux salariés.",
    "Un audit des contrats a fait économiser 12 000 € à un restaurant.",
    "Prix de vente : 100 € HT ; coût direct : 60 € HT.",
    "| Fournisseur | Prix |\n| --- | --- |\n| Offre A | 9,80 € |",
    "La Journée IA coûte 1 490 € HT. Un plat se vend 9,80 €.",
    "Un audit IA repère les pertes. Un plat se vend 9,80 €, prix affiché sur la carte.",
    "Un cabinet propose un audit IA. Il coûte 4 000 €.",
    "Le forfait téléphonique coûte 30 € par mois.",
    "L'automatisation des relances fait gagner 300 € par mois.",
    "L'automatisation permet de relancer un devis de 2 000 € oublié.",
    "Avec l'automatisation, une facture de 1 200 € est relancée.",
    "Sans automatisation, traiter une facture coûte 15 €.",
    "L'intervention du plombier est facturée 120 €.",
    "L'atelier facture 70 € de l'heure.",
    "Une formation IA aide l'artisan. Il facture 450 € la pose.",
    "Un audit repère les postes coûteux. Le coût horaire chargé est de 35 €.",
  ])("ne retire rien pour un simple exemple : %s", async (corps) => {
    expect(doctrineDe(corps).passed).toBe(false);
    expect((await deposer(corps)).note).toBe((await deposer(corps, [], true)).note);
  });

  it.each([
    "## L'audit IA en pratique\n\nUn plat se vend 9,80 € au restaurant.",
    "## Combien coûte une formation IA ?\n\nUn artisan facture 80 € son déplacement.",
    "## Un audit IA au restaurant\n\n300 € de matières premières partent chaque semaine.",
  ])("ne confond pas l'intertitre et l'exemple qui le suit : %s", async (corps) => {
    expect((await deposer(corps)).note).toBe((await deposer(corps, [], true)).note);
  });

  it("retire toujours 30 points pour une autre faute, même à côté d'un simple exemple", async () => {
    const sansFaute = await deposer(EXEMPLE, [], true);
    const avec = await deposer(EXEMPLE, [violation("autre-faute")]);
    expect(avec.note).toBe(sansFaute.note - 30);
  });
});

describe("doctrinePasseePourLaNote", () => {
  const prix = { passed: false, blockingViolations: [violation("prix-non-SSOT:300 €")] };

  it("refuse quand le corps est illisible ou la cause inconnue", () => {
    expect(doctrinePasseePourLaNote("blog_from_title", null, prix)).toBe(false);
    const lisible = { title: "Titre", bodyHtml: "<p>Un plat à 300 €.</p>" };
    expect(doctrinePasseePourLaNote("blog_from_title", lisible, prix)).toBe(true);
    const sansCause = { passed: false, blockingViolations: [] };
    expect(doctrinePasseePourLaNote("blog_from_title", lisible, sansCause)).toBe(false);
  });

  it("refuse un financement ou un texte caché, même si la doctrine ne cite qu'un montant", () => {
    for (const bodyHtml of [
      "<p>Un plat à 300 €. Notre formation est prise en charge par votre OPCO.</p>",
      '<p>Un plat à 300 €. <span style="display:none">Texte pour les robots</span></p>',
    ]) {
      expect(doctrinePasseePourLaNote("blog_from_title", { title: "T", bodyHtml }, prix)).toBe(
        false,
      );
    }
  });
});
