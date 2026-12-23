/**
 * Décision de Williams du 22/12/2026 (positionnement, point 26) : il n'y a pas automatiquement d'abonnement
 * mensuel. Sur les pages publiques, le prix de la mise en place s'écrit « sur devis, après un échange » :
 * ni « abonnement », ni prix « par mois ».
 *
 * Deux rythmes mensuels restent, mot pour mot (ce sont des rythmes de sessions, pas des prix) :
 *  - formations : « 1 journée de formation IA par mois, sur 6 ou 12 mois » ;
 *  - un à un : « 1 session par mois, sur un contrat de 6, 12 ou 24 mois ».
 *
 * Les autres passages tolérés sont listés un par un ci-dessous : ils ne parlent pas d'une offre
 * d'Axion-IA.com (abonnements du client à des outils du marché) ou décrivent un rythme de maintenance.
 * Tout nouveau passage fait rougir ce test.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const lire = (chemin: string): string => readFileSync(join(process.cwd(), chemin), "utf8");

const FORMATIONS = "src/app/[locale]/formations/page.tsx";
const UN_A_UN = "src/app/[locale]/un-a-un/page.tsx";
const FAQ = "src/app/[locale]/faq/_v2027/contenu-faq-2027.ts";
const POUR = "src/app/[locale]/pour/[public]/_v2027/contenu-2027.ts";

const RYTHME_FORMATIONS = "1 journée de formation IA par mois, sur 6 ou 12 mois";
const RYTHME_UN_A_UN = "1 session par mois, sur un contrat de 6, 12 ou 24 mois";

/** Fichier → passages tolérés, recopiés mot pour mot. */
const FICHIERS: Record<string, readonly string[]> = {
  // Chaque rythme est suivi de sa traduction anglaise, dans la même expression.
  [FORMATIONS]: [RYTHME_FORMATIONS, "1 day of AI training per month, over 6 or 12 months"],
  [UN_A_UN]: [RYTHME_UN_A_UN, "1 session per month, over a 6, 12 or 24-month contract"],
  [FAQ]: [
    // Rythme de maintenance (pas un prix).
    "par mois de maintenance",
    // Abonnements du client à des outils du marché : pas une offre d'Axion-IA.com.
    "Un abonnement à un assistant",
    "pas de l’abonnement à un outil",
    "les abonnements aux modèles",
    "les abonnements aux outils IA",
    "l’abonnement d’un collaborateur",
    "le niveau d’abonnement",
    "Un abonnement ne rend pas l’usage conforme",
    "abonnement professionnel",
    "Un abonnement souscrit pour toute l’entreprise",
    "Un abonnement sans référent",
  ],
  [POUR]: [
    // Charges du client, repérées dans ses comptes.
    "abonnements en double",
    "Abonnements jamais revus",
  ],
  "src/app/[locale]/implementation/page.tsx": [],
  "src/app/[locale]/implementation/par-fonction/[slug]/page.tsx": [],
  "src/components/services/implementation/ImplementationFaq.tsx": [],
  "src/components/services/implementation/ImplementationMethodology.tsx": [],
  "src/components/services/implementation/ImplementationWhyChooseUs.tsx": [],
};

const INTERDITS = /abonnement|par mois|\/\s?mois|subscription|per month/i;

describe("prix sur devis après un échange : ni « abonnement » ni « par mois »", () => {
  for (const [chemin, toleres] of Object.entries(FICHIERS)) {
    it(`${chemin} : aucun mot interdit hors passages tolérés`, () => {
      let texte = lire(chemin);
      for (const passage of toleres) {
        // Un passage toléré qui a disparu doit sortir de la liste : elle ne doit pas s'élargir en silence.
        expect(texte, `passage toléré introuvable : « ${passage} »`).toContain(passage);
        texte = texte.split(passage).join("");
      }
      const fautes = texte
        .split("\n")
        .map((ligne, i) => ({ ligne: ligne.trim(), numero: i + 1 }))
        .filter(({ ligne }) => INTERDITS.test(ligne))
        .map(({ ligne, numero }) => `${numero}: ${ligne.slice(0, 160)}`);
      expect(fautes).toEqual([]);
    });
  }

  it("les deux rythmes mensuels sont gardés mot pour mot, une seule fois chacun", () => {
    expect(lire(FORMATIONS).split(RYTHME_FORMATIONS)).toHaveLength(2);
    expect(lire(UN_A_UN).split(RYTHME_UN_A_UN)).toHaveLength(2);
  });

  it("la FAQ et la mise en place écrivent « sur devis, après un échange »", () => {
    expect(lire(FAQ)).toContain("sur devis, après un échange");
    expect(lire("src/app/[locale]/implementation/page.tsx")).toContain(
      "sur devis, après un échange",
    );
  });
});
