/**
 * C40 : adaptateur entre `reparerForme` (qualité) et le port `reparerAvantPorte` de la chaîne.
 *
 * Fonction pure. Elle habille l'article de la chaîne (réponse directe à part, corps, méta) comme la
 * sortie d'un générateur, laisse `reparerForme` poser ses gestes mécaniques sur du texte déjà
 * présent (aucun fait, chiffre ou nom ajouté, HTML intact), puis rend l'article réparé. La porte
 * juge ensuite ce texte exactement, et c'est lui qui est déposé.
 */

import { reparerForme } from "../../quality/reparer-forme";
import { choisirMetaTitre } from "../../shared/titre-unique";
import type { EntreeReparation, ResultatReparationPorte } from "../orchestrateur";
import { reparerMecaniquement } from "./reparation-mecanique";

/** C44 : réparation de qualité (`reparerForme`) puis gestes mécaniques de la chaîne. Aucun appel modèle. */
export function reparerFormeAvantPorte(
  entree: EntreeReparation,
  contentType: string,
): ResultatReparationPorte {
  const base = reparerFormeQualite(entree, contentType);
  const meca = reparerMecaniquement({
    article: base.article,
    metaDescription: base.metaDescription,
  });
  if (meca.reparations.length === 0) return base;
  return {
    ...base,
    article: meca.article,
    metaDescription: meca.metaDescription,
    reparations: [...base.reparations, ...meca.reparations],
  };
}

function reparerFormeQualite(
  entree: EntreeReparation,
  contentType: string,
): ResultatReparationPorte {
  // Même choix de titre de page que celui de la porte (`contenuPorteDepuisEntree`).
  const choix = choisirMetaTitre({
    impose: entree.metaTitreImpose,
    brief: entree.metaTitre,
    question: entree.titre,
    motCle: entree.motCle,
  });
  // Réponse directe vide : la chaîne assemble `<p></p>` + corps pour la porte (`corpsPourPorte`). On
  // reproduit cet état pour que la réparation juge ce que la porte jugera, puis on retire le `<p></p>`.
  const sansReponse = entree.article.directAnswer.trim() === "";
  // Sans réponse directe, la méta-description est vide elle aussi (elle en est tirée) : on juge la
  // page avec, comme chapô, le premier paragraphe du corps, texte que la méta reprendra une fois la
  // réponse posée. Ce repère ne sort jamais : l'orchestrateur recalcule la méta depuis la réponse.
  const repereMeta = sansReponse
    ? (/<p\b[^>]*>([\s\S]*?)<\/p\s*>/i
        .exec(entree.article.bodyHtml.replace(/<p>\s*<\/p>/gi, ""))?.[1]
        ?.replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim() ?? "")
    : "";
  const forme = reparerForme(
    {
      title: entree.titre,
      metaTitle: choix.metaTitle ?? "",
      metaDescription: entree.metaDescription || repereMeta,
      bodyHtml: sansReponse ? `<p></p>${entree.article.bodyHtml}` : entree.article.bodyHtml,
      directAnswer: entree.article.directAnswer,
      primaryKeyword: entree.motCle,
    },
    { contentType },
  );
  const reparations = sansReponse
    ? forme.reparations.filter((r) => r !== "meta_description")
    : forme.reparations;
  if (reparations.length === 0) {
    return {
      article: entree.article,
      metaDescription: entree.metaDescription,
      ...(entree.metaTitre ? { metaTitre: entree.metaTitre } : {}),
      reparations: [],
    };
  }
  const s = forme.sortie;
  const texte = (v: unknown, repli: string): string => (typeof v === "string" ? v : repli);
  const metaTitre = reparations.includes("meta_title") ? texte(s.metaTitle, "") : entree.metaTitre;
  return {
    article: {
      ...entree.article,
      directAnswer: texte(s.directAnswer, entree.article.directAnswer),
      bodyHtml: texte(s.bodyHtml, entree.article.bodyHtml).replace(/^\s*<p>\s*<\/p>\s*/, ""),
    },
    metaDescription: sansReponse
      ? entree.metaDescription
      : texte(s.metaDescription, entree.metaDescription),
    ...(metaTitre ? { metaTitre } : {}),
    reparations,
  };
}
