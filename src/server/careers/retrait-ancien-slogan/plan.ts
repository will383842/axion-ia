/**
 * Retrait d'un ancien slogan dans 10 offres d'emploi : règles PURES, sans accès base.
 * Le périmètre est figé ici : aucune liste d'offres n'est reçue en entrée.
 */
import { createHash } from "node:crypto";

export const SLOGAN = "cabinet IA opérationnel";
const RETRAIT = " IA opérationnel";
export const LONGUEUR_RETIREE = RETRAIT.length;

/** Phrases lues sur les pages publiées : `avant` est la phrase attendue en base. */
const AVANT: ReadonlyArray<readonly [string, string]> = [
  [
    "architecte-cloud-ia",
    "Axion-IA.com est un cabinet IA opérationnel B2B basé à Grenoble : audits, implémentation, formation, sites web et SaaS.",
  ],
  [
    "consultant-data-strategie",
    "Axion-IA est un cabinet IA opérationnel B2B basé à Grenoble : audits, implémentation, formation, web et SaaS.",
  ],
  [
    "consultant-ia-generative",
    "Axion-IA est un cabinet IA opérationnel B2B basé à Grenoble : audits, implémentation, formation, sites web et SaaS.",
  ],
  ["data-engineer", "Axion-IA est un cabinet IA opérationnel B2B basé à Grenoble."],
  [
    "data-scientist",
    "Axion-IA est un cabinet IA opérationnel B2B basé à Grenoble : audits, implémentation, formation, sites web et SaaS.",
  ],
  ["ingenieur-machine-learning", "Axion-IA est un cabinet IA opérationnel B2B basé à Grenoble."],
  [
    "ingenieur-mlops",
    "Axion-IA est un cabinet IA opérationnel B2B basé à Grenoble : nous faisons de l'audit, de l'implémentation, de la formation, du web et du SaaS.",
  ],
  [
    "ingenieur-rag-llm",
    "Axion-IA est un cabinet IA opérationnel B2B basé à Grenoble : audit, implémentation, formation, web et SaaS.",
  ],
  [
    "product-manager-ia",
    "Axion-IA.com est un cabinet IA opérationnel B2B basé à Grenoble : audits, implémentation, formation, sites web et SaaS.",
  ],
  [
    "prompt-engineer",
    "Axion-IA est un cabinet IA opérationnel B2B basé à Grenoble : audits, implémentation, formation, web et SaaS.",
  ],
];

export const PHRASES = AVANT.map(([slug, avant]) => ({
  slug,
  avant,
  apres: avant.replace(RETRAIT, ""),
}));
export const SLUGS: string[] = PHRASES.map((p) => p.slug);

export type Retrait =
  | { etat: "a-ecrire"; apres: string }
  | { etat: "deja-fait"; apres: string }
  | { etat: "refus"; motif: string };

const compter = (texte: string, motif: string) => texte.split(motif).length - 1;

export function retirer(bodyFr: string, slug: string): Retrait {
  const phrase = PHRASES.find((p) => p.slug === slug);
  if (!phrase) return { etat: "refus", motif: `slug hors liste : ${slug}` };
  const slogans = compter(bodyFr, SLOGAN);
  const avant = compter(bodyFr, phrase.avant);
  const apres = compter(bodyFr, phrase.apres);

  if (slogans === 0 && avant === 0 && apres === 1) return { etat: "deja-fait", apres: bodyFr };
  if (slogans !== 1 || avant !== 1 || apres !== 0) {
    const i = bodyFr.indexOf("cabinet");
    const extrait =
      i < 0 ? "« cabinet » absent" : `« ${bodyFr.slice(Math.max(0, i - 40), i + 180)} »`;
    return {
      etat: "refus",
      motif: `slogan ${slogans} fois, phrase avant ${avant} fois, phrase après ${apres} fois ; texte lu : ${extrait}`,
    };
  }

  const debut = bodyFr.indexOf(phrase.avant);
  const resultat = bodyFr.replace(phrase.avant, () => phrase.apres);
  // Contrôle : deux mots de moins, préfixe et suffixe identiques.
  if (
    resultat.length !== bodyFr.length - LONGUEUR_RETIREE ||
    resultat.slice(0, debut) !== bodyFr.slice(0, debut) ||
    resultat.slice(debut + phrase.apres.length) !== bodyFr.slice(debut + phrase.avant.length)
  )
    return { etat: "refus", motif: "le remplacement change autre chose que la phrase attendue" };
  return { etat: "a-ecrire", apres: resultat };
}

export const sha256 = (s: string) => createHash("sha256").update(s, "utf8").digest("hex");

export function empreintePlan(
  lignes: ReadonlyArray<{
    id: string;
    slug: string;
    avant: string;
    apres: string;
    updatedAt: Date;
  }>,
): string {
  return sha256(
    [...lignes]
      .sort((a, b) => (a.slug < b.slug ? -1 : 1))
      .map((l) =>
        [l.id, l.slug, sha256(l.avant), sha256(l.apres), l.updatedAt.toISOString()].join("\t"),
      )
      .join("\n"),
  );
}
