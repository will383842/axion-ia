// SRC-PRIX : la Journée IA a un prix PUBLIC. Aucune source du générateur (consignes, base de
// connaissance, FAQ des hubs de blog, contenus de `src/content`) ne doit la dire « sur devis ».
// Les autres offres (formations, audits approfondis, mise en place) restent « sur devis ».

import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { JOURNEE_IA_TIER, formatTierPrice } from "@/content/pricing";
import { resolvePriceTokens } from "@/content/pricing-tokens";
import { CONSIGNE_PRIX, JETON_PRIX_JOURNEE_IA } from "@/server/content-gen/brand/consigne-prix";
import { getCategoryHubContent } from "@/server/content-gen/lib/category-hub-content";
import { getIntentPromptAddendum } from "@/server/content-gen/shared/intent-prompt-adapter";

const RACINE = process.cwd();
const DOSSIERS = ["src/server/content-gen", "src/content"];

function fichiers(dir: string): string[] {
  return readdirSync(dir).flatMap((nom) => {
    const p = path.join(dir, nom);
    if (statSync(p).isDirectory()) return /^(__tests__|__fixtures__)$/.test(nom) ? [] : fichiers(p);
    return /\.(ts|tsx|json|md)$/.test(nom) && !/\.(spec|test)\.tsx?$/.test(nom) ? [p] : [];
  });
}

const RE_JOURNEE = /journées?\s+ia\b/i;
const RE_DEVIS = /\b(?:sur|un|obtenir un|demander un)\s+devis\b/i;
/** La proposition oppose la Journée IA aux autres offres, ou interdit la formule. */
const RE_EXCEPTION =
  /\b(?:hors|sauf|seule?|jamais|autres? que|au-delà de|ne remplace pas|déduits?|réservée|alors que|le reste|tout autre prix)\b/i;

/** Propositions où la Journée IA est dite « sur devis » (`[]` si aucune). */
function propositionsFautives(texte: string): string[] {
  return texte
    .split(/[.;!?\n]/)
    .filter((p) => RE_JOURNEE.test(p) && RE_DEVIS.test(p) && !RE_EXCEPTION.test(p))
    .map((p) => p.trim());
}

const plat = (s: string) => s.replace(/[\s\u00a0\u202f]+/g, " ");

describe("la Journée IA n'est jamais « sur devis » dans les sources du générateur", () => {
  it("le détecteur voit la faute, et laisse passer les autres offres", () => {
    expect(propositionsFautives("La Journée IA est proposée sur devis.")).toHaveLength(1);
    expect(propositionsFautives("Journée IA : sur devis, après un échange")).toHaveLength(1);
    expect(propositionsFautives("Sur devis pour la Journée IA")).toHaveLength(1);
    expect(propositionsFautives("Hors Journée IA, chaque format est sur devis.")).toEqual([]);
    expect(propositionsFautives("Une formation IA est facturée sur devis.")).toEqual([]);
    expect(
      propositionsFautives("Le prix de la Journée IA est publié, le reste est sur devis."),
    ).toEqual([]);
    expect(
      propositionsFautives("Journée IA : prix public Tout autre prix : « sur devis »"),
    ).toEqual([]);
  });

  it("aucun fichier source ne la dit « sur devis »", () => {
    const liste = DOSSIERS.flatMap((d) => fichiers(path.join(RACINE, d)));
    expect(liste.length).toBeGreaterThan(100);
    const fautes = liste.flatMap((f) => {
      const source = readFileSync(f, "utf8");
      if (!RE_JOURNEE.test(source)) return [];
      const sansCommentaires = source
        .split("\n")
        .filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l))
        .join("\n");
      return propositionsFautives(sansCommentaires).map(
        (p) => `${path.relative(RACINE, f)} : ${p}`,
      );
    });
    expect(fautes).toEqual([]);
  });

  it("la consigne de prix interdit « sur devis » et donne la phrase du prix public", () => {
    expect(CONSIGNE_PRIX).toContain(
      `${JETON_PRIX_JOURNEE_IA} la journée, dans vos locaux, partout en France.`,
    );
    expect(CONSIGNE_PRIX).toMatch(/Journée IA[^.]*jamais « sur devis »/);
    expect(plat(resolvePriceTokens(CONSIGNE_PRIX, "fr"))).toContain(
      "1 490 € HT la journée, dans vos locaux, partout en France.",
    );
  });

  it.each(["commercial_investigation", "transactional"])(
    "l'intention « %s », qui renvoie vers un devis, excepte la Journée IA",
    (intention) => {
      expect(getIntentPromptAddendum(intention)).toMatch(/Journée IA[^.]*jamais « sur devis »/);
    },
  );

  it("FAQ du hub « Audits IA » : la question du coût donne le prix public", () => {
    const cout = (locale: "fr" | "en", debut: string) =>
      getCategoryHubContent("blog-audits-ia", locale).faq.find((f) => f.question.startsWith(debut))!
        .answer;
    const fr = plat(cout("fr", "Combien coûte"));
    expect(fr).toContain(`${plat(formatTierPrice(JOURNEE_IA_TIER, "fr"))} la journée`);
    expect(fr).toContain("1 490 € HT la journée, dans vos locaux, partout en France.");
    expect(cout("en", "How much")).toContain(formatTierPrice(JOURNEE_IA_TIER, "en"));
  });
});
