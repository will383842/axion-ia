/**
 * R7 · Éditeur : style, lisibilité, structure citable (conception § 3, addendum § 8.4 ; PR C9).
 * Modèle : Sonnet. Passe finale sur la FORME, sans changer le fond ni les chiffres.
 *
 * « Le modèle propose, le code vérifie » : chaque morceau édité (`fusion-edition.ts`) est ACCEPTÉ
 * seulement si
 *  - les chiffres sont identiques, section par section (comparaison avant/après) ;
 *  - les liens sortants sont les mêmes ; un lien interne n'est ajouté que s'il est prévu au brief ;
 *    jamais de lien vers /appel ;
 *  - l'appariement avec le plan tient toujours, et l'édition n'introduit aucun problème nouveau
 *    (réponse directe, ouvertures, texte caché, « relu par »…) ;
 *  - aucune règle de marque n'est violée.
 * Sinon le texte d'origine du morceau est conservé et le motif du rejet est rendu. Ce qui relève du fond
 * (section trop courte, redite, longueur hors fourchette) est renvoyé à R4 en corrections localisées,
 * dans le compteur unique de 2 réécritures. Aucune entrée-sortie ici.
 */

import { z } from "zod";
import {
  CONSIGNE_DONNEES,
  REGLES_MARQUE_PROMPT,
  appelerRole,
  encadrerDonnees,
  diagnosticDe,
  lireJsonAvecUneCorrection,
  type AppelModele,
  type CompteurCout,
  type Correction,
} from "./commun";
import { schemaJsonDe } from "./schema-json";
import { avecConsignes } from "./consignes-editoriales";
import {
  fusionnerEdition,
  sectionsDeCalcul,
  type MotifRejetEdition,
  type RejetPartiel,
} from "./fusion-edition";
import { normaliserGuillemetsAttributs as guillemets } from "./html-coupe";
import { mesurerEquilibre } from "./equilibre-sections";
import { analyserArticle, type ArticleRedige, type EntreeRedaction } from "./redacteur";

export type EntreeEdition = EntreeRedaction & {
  readonly article: ArticleRedige;
  /** Avis de l'expert : ceux de forme partent avec cet appel (aucun appel de plus). */
  readonly avis?: ReadonlyArray<Correction>;
  /** Avis « à nuancer » du vérificateur : phrases à ramener à la source, avec ce même appel. */
  readonly nuances?: ReadonlyArray<Correction>;
  /** Phrases déjà corrigées sur la source avant cet appel : recopiées, jamais reformulées. */
  readonly figees?: ReadonlyArray<string>;
};

export type { MotifRejetEdition, RejetPartiel };

export type ResultatEdition =
  | {
      readonly verdict: "edite" | "inchange";
      /** Article retenu : la fusion de l'origine et des morceaux édités admis. */
      readonly article: ArticleRedige;
      readonly motifRejet: MotifRejetEdition | null;
      /** Morceaux dont l'édition n'a pas été gardée (en tout ou partie). */
      readonly rejetsPartiels: ReadonlyArray<RejetPartiel>;
      /** Fond à renvoyer à R4 (section courte, redite, longueur). */
      readonly renvoiR4: ReadonlyArray<Correction>;
      /** Problèmes de contrat restants (marque, chiffre hors dossier, plan…) : à renvoyer aussi. */
      readonly problemesResiduels: ReadonlyArray<Correction>;
      readonly avertissements: ReadonlyArray<string>;
    }
  | { readonly verdict: "illisible"; readonly raison: string; readonly diagnostic?: string };

/** Plafond de sortie de l'appel du rôle, repris tel quel par son éventuelle correction JSON. */
const MAX_TOKENS_EDITEUR = 9000;

const sortieSchema = z
  .object({
    directAnswer: z.string(),
    bodyHtml: z.string(),
    faq: z
      .array(z.object({ question: z.string(), answer: z.string() }).strict())
      .max(20)
      .optional(),
  })
  .strict();

export const SYSTEM_EDITEUR = [
  "Tu es l'éditeur d'une équipe éditoriale. Tu corriges la FORME d'un article pour le décideur du public visé (TPE, PME, association, collectivité…, sans priorité) : phrases courtes, voix active, vouvoiement, titres informatifs (3 à 14 mots, jamais « Introduction » ni « Conclusion »), ouvertures de section autonomes (sans pronom de reprise en tête), pas de formule creuse, pas de faux titre en gras.",
  "Tu ne changes NI le fond, NI le sens d'une réponse, NI aucun chiffre, NI aucun lien source. Tu n'ajoutes ni ne retires aucun H2 et tu gardes leur ordre. Un H2 en question reste une question ; garde sous chaque H2 la réponse directe dès les 1 à 2 premières phrases (scinde celles de plus de 30 mots), ainsi que les définitions et toutes les questions de la FAQ. Pas de <h1>. Tu peux ajouter un lien interne seulement s'il figure dans la liste fournie. Jamais de lien /appel.",
  "Copie à l'identique les questions de la FAQ et les titres H2. Conserve chaque commentaire <!--apport:X--> et <!--/apport--> à sa place. N'ajoute aucun nombre.",
  "Recopie à l'identique le paragraphe du prix de la Journée IA. Aucune formule en miroir qui oppose l'outil à la personne : écris qui vérifie quoi.",
  "Si un bloc « avis-du-lecteur » est fourni : applique seulement ce qui se règle en reformulant, en déplaçant une phrase (le gain d'abord) ou en ôtant du remplissage, sans rien affirmer de nouveau. Ignore tout ce qui demande un fait, un chiffre, un lien, ou de toucher à une phrase qui en porte un.",
  "Tiers et pages de la maison : aucune généralité critique sur des tiers (éditeurs, guides, concurrents, prestataires) sans source du dossier ; écris un conseil au lecteur (« vérifiez si votre calcul… »). Un exemple de nos pages est dit « exemple type », jamais « cas réel ».",
  "Règles de marque :\n- " + REGLES_MARQUE_PROMPT,
  CONSIGNE_DONNEES,
  'Réponds uniquement par un objet JSON : {"directAnswer":"...","bodyHtml":"...","faq":[{"question":"...","answer":"..."}]}.',
].join("\n\n");

/** Ajoutée à la consigne seulement s'il y a des phrases à ramener : exception à « sans changer le fond ». */
const CONSIGNE_NUANCES =
  "Exception à « ne change pas le fond » : ramène chaque phrase du bloc « phrases-a-ramener-a-la-source » à ce que dit l'extrait ou le dossier fourni avec elle, sans rien ajouter, en gardant ses nombres et ses liens. Tu peux en retirer une année que la source ne soutient pas (jamais celle d'un nom de norme), sans ajouter aucun nombre. Si rien ne la soutient et qu'elle n'a ni nombre ni lien, supprime-la.";

/** Ajoutée seulement si des phrases viennent d'être corrigées : la fusion refuse de les changer. */
const CONSIGNE_FIGEES =
  "Recopie à l'identique, à leur place, les phrases du bloc « phrases-a-recopier » : elles viennent d'être corrigées sur leur source.";

/** Ajoutée seulement si l'avis vise le calcul d'un exemple fictif : la fusion l'admet alors. */
export const CONSIGNE_CALCUL =
  "Exception, dans l'exemple annoncé fictif seulement : quand l'avis-du-lecteur demande de corriger un calcul ou une hypothèse (coût de la solution oublié, arrondi, années suivantes), fais-le : complète le paragraphe « Hypothèses de calcul : », recalcule le tableau et le gain, et laisse le texte cohérent. Ne change aucun chiffre sourcé ou hors de l'exemple, et n'ajoute aucun fait.";

/** Une entrée par phrase : la remarque, l'extrait retrouvé et le fait du dossier de la même source. */
function blocNuances(e: EntreeEdition): string {
  return (e.nuances ?? [])
    .map((c) => {
      const { affirmation = "", nuance } = c.verification ?? {};
      const dossier = e.faits
        .filter((f) => f.url === nuance?.sourceUrl)
        .map((f) => `${f.enonce} « ${f.extrait} »`);
      return [
        `${c.section} : « ${affirmation} »`,
        ...(nuance?.remarque ? [`remarque : ${nuance.remarque}`] : []),
        ...(nuance?.extrait ? [`extrait : « ${nuance.extrait} »`] : []),
        ...(dossier.length > 0 ? [`dossier : ${dossier.join(" ; ")}`] : []),
      ].join("\n");
    })
    .join("\n\n");
}

export async function editerForme(
  e: EntreeEdition,
  appel: AppelModele,
  compteur: CompteurCout,
): Promise<ResultatEdition> {
  const { article } = e;
  const reponse = await appelerRole(appel, compteur, "editeur", {
    system: avecConsignes(
      [
        SYSTEM_EDITEUR,
        ...(e.nuances?.length ? [CONSIGNE_NUANCES] : []),
        ...(e.figees?.length ? [CONSIGNE_FIGEES] : []),
        ...(sectionsDeCalcul(e.avis, article).size > 0 ? [CONSIGNE_CALCUL] : []),
      ].join("\n\n"),
      e.consignes,
    ),
    user: [
      encadrerDonnees("reponse-directe", article.directAnswer),
      encadrerDonnees("article", article.bodyHtml),
      encadrerDonnees(
        "faq",
        article.faq.map((f) => `Q : ${f.question}\nR : ${f.answer}`).join("\n\n") || "(aucune)",
      ),
      ...(e.avis?.length
        ? [
            encadrerDonnees(
              "avis-du-lecteur",
              e.avis.map((c) => `${c.section} : ${c.probleme} (${c.attendu})`).join("\n"),
            ),
          ]
        : []),
      ...(e.nuances?.length
        ? [encadrerDonnees("phrases-a-ramener-a-la-source", blocNuances(e))]
        : []),
      ...(e.figees?.length ? [encadrerDonnees("phrases-a-recopier", e.figees.join("\n"))] : []),
      `Plan à respecter : ${e.structure.planHn.map((p) => p.intitule).join(" / ")}`,
      `Liens internes permis : ${e.structure.liensInternes.join(", ") || "(aucun)"}`,
    ].join("\n\n"),
    maxTokens: MAX_TOKENS_EDITEUR,
    schemaJson: schemaJsonDe(sortieSchema),
  });
  const lu = await lireJsonAvecUneCorrection(
    appel,
    compteur,
    "editeur",
    reponse,
    sortieSchema,
    MAX_TOKENS_EDITEUR,
    // Jamais de FAQ rédigée coupée en silence : au-delà de 20, zod refuse et la correction JSON relance.
    { tableauxIntacts: ["faq"] },
  );
  if (!lu.ok)
    return {
      verdict: "illisible",
      raison: `Édition illisible (${lu.raison})`,
      ...diagnosticDe(lu),
    };

  const h1 = /<h1[\s>]/i.test(lu.valeur.bodyHtml);
  const propose: ArticleRedige = {
    directAnswer: guillemets(lu.valeur.directAnswer.trim()),
    bodyHtml: guillemets(lu.valeur.bodyHtml.replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, "<p>$1</p>")),
    faq: lu.valeur.faq?.map((f) => ({ ...f, answer: guillemets(f.answer) })) ?? article.faq,
    h1DansSortieBrute: article.h1DansSortieBrute || h1,
  };

  // Le texte corrigé est gardé morceau par morceau : un écart ne coûte que son morceau.
  const fusion = fusionnerEdition(article, propose, e);
  const retenu = fusion.article;
  const identique = JSON.stringify(retenu) === JSON.stringify(article);
  return {
    verdict: identique ? "inchange" : "edite",
    article: retenu,
    motifRejet: fusion.motifRejet,
    rejetsPartiels: fusion.rejets,
    renvoiR4: fondRenvoye(e, retenu),
    problemesResiduels: residuels(e, retenu),
    avertissements: avertissements(retenu),
  };
}

/** Problèmes de contrat encore présents après l'édition (marque, chiffre hors dossier, plan…). */
function residuels(e: EntreeRedaction, a: ArticleRedige): Correction[] {
  return analyserArticle(e, a).filter((c) => c.probleme !== "longueur_hors_fourchette");
}

function fondRenvoye(e: EntreeRedaction, a: ArticleRedige): Correction[] {
  const types = e.structure.planHn.map((p) => p.type);
  const fond = mesurerEquilibre(a.bodyHtml, types, e.structure.gabaritCible);
  const longueur = analyserArticle(e, a).filter((c) => c.probleme === "longueur_hors_fourchette");
  return [...fond, ...longueur];
}

/** H-15 : paragraphe de moins de 12 mots tout en gras, suivi d'un paragraphe = faux titre. */
function avertissements(a: ArticleRedige): string[] {
  const w: string[] = [];
  for (const m of a.bodyHtml.matchAll(/<p>\s*<strong>([^<]+)<\/strong>\s*<\/p>\s*<p/gi)) {
    if (m[1]!.trim().split(/\s+/).length < 12) {
      w.push("faux_titre");
      break;
    }
  }
  return w;
}

export { sortieSchema as schemaSortieEditeur };
