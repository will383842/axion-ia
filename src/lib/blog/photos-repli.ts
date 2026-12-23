/**
 * Code de page des gabarits v2 : les huit gabarits du blog, plus l'actualité (PR M-A1) et le
 * guide pilier (PR M-GU1), qui vivent sur `/actualites/[slug]` et `/guides/[slug]`. Ce n'est PAS un `GabaritArticle` : `gabaritPourType` et la
 * table du PLAN §3 ne le connaissent pas.
 *
 * Les photos de repli des gabarits (fichiers `axion-ia-photo-*`, très probablement générées par
 * IA, chiffres incrustés) sont RETIRÉES (audit G4, charte § 10) : sans photo d'article, la page
 * affiche l'illustration de sa rubrique (`@/lib/seo/illustration-article`). Le nom du fichier est
 * gardé pour ne pas déplacer les importeurs du type.
 */
import type { GabaritArticle } from "@/server/content-gen/blog/gabarits";

export type GabaritPage = GabaritArticle | "actualite" | "guide-pilier";
