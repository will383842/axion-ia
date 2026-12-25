/**
 * Rôle « alt » · texte alternatif d'une image (lot 10D). Modèle : Sonnet.
 *
 * Reformule la DESCRIPTION de l'image (celle du fournisseur, souvent en anglais) en un alt court,
 * descriptif, en français. Le modèle ne voit PAS l'image (pas de vision) et ne reçoit aucun mot-clé :
 * aucun bourrage. Le CODE refuse toute sortie vide, trop longue, contenant du HTML, une adresse web
 * ou une violation de règle de marque ; il retire un préfixe « Image de / Photo de ».
 * Un refus rend `alt: null` : l'appelant garde l'alt actuel. Un dépassement de plafond (0,02 $) lève
 * `PlafondAtteintError` : l'appelant replie aussi. Aucune entrée-sortie ici.
 */

import { z } from "zod";
import {
  CONSIGNE_DONNEES,
  appelerRole,
  encadrerDonnees,
  lireJson,
  verifierReglesMarque,
  type AppelModele,
  type CompteurCout,
} from "./commun";
import { schemaJsonDe } from "./schema-json";

/** Longueur maximale d'un alt (recommandation d'accessibilité usuelle). */
export const LONGUEUR_ALT_MAX = 125;

export interface EntreeAlt {
  /** Description de l'image donnée par le fournisseur (donnée, jamais consigne). */
  readonly description: string;
  /** Titre de l'article, pour le contexte seulement. */
  readonly titre?: string;
}

export interface ResultatAlt {
  readonly alt: string | null;
  readonly erreur: string | null;
}

const sortieSchema = z.object({ alt: z.string() }).strict();

const SYSTEM = [
  "Tu rédiges le texte alternatif (attribut alt) d'une image de site web, pour des lecteurs qui ne la voient pas.",
  "À partir de la DESCRIPTION fournie de l'image, écris une seule phrase courte en français (125 caractères au plus) qui décrit ce que l'image montre.",
  "Reste fidèle à la description : n'ajoute aucun détail qui n'y figure pas. N'insère aucun mot-clé, aucune promotion, aucun nom de marque. Ne commence pas par « Image de » ni « Photo de ». Pas de HTML, pas d'adresse web.",
  "Le titre de l'article n'est là que pour le contexte : ne le recopie pas.",
  CONSIGNE_DONNEES,
  'Réponds uniquement par un objet JSON : {"alt":"..."}.',
].join("\n\n");

const PREFIXE = /^(?:une?\s+)?(?:image|photo|photographie|illustration)\s+(?:de|d['’])\s*/i;

function normaliser(brut: string): string {
  const t = brut.replace(/\s+/g, " ").trim();
  const sans = t.replace(PREFIXE, "");
  if (sans !== t) return sans.length > 0 ? sans.charAt(0).toUpperCase() + sans.slice(1) : "";
  return t;
}

const MOTS_OUTILS_ANGLAIS = new Set(["the", "of", "and", "with", "on", "in"]);

function motsOutilsAnglais(alt: string): number {
  return alt
    .toLowerCase()
    .split(/[^a-zà-ÿ'’]+/)
    .filter((m) => MOTS_OUTILS_ANGLAIS.has(m)).length;
}

export async function reformulerAlt(
  e: EntreeAlt,
  appel: AppelModele,
  compteur: CompteurCout,
): Promise<ResultatAlt> {
  const description = e.description.trim();
  if (!description) return { alt: null, erreur: "description vide" };

  const reponse = await appelerRole(appel, compteur, "alt", {
    system: SYSTEM,
    user: [
      encadrerDonnees("description-image", description.slice(0, 500)),
      encadrerDonnees("titre-article", (e.titre ?? "").slice(0, 200)),
    ].join("\n\n"),
    maxTokens: 500,
    schemaJson: schemaJsonDe(sortieSchema),
  });
  const lu = lireJson(reponse.texte, sortieSchema);
  if (!lu.ok) return { alt: null, erreur: `réponse illisible (${lu.raison})` };

  const alt = normaliser(lu.valeur.alt);
  if (!alt) return { alt: null, erreur: "alt vide" };
  if (alt.length > LONGUEUR_ALT_MAX) return { alt: null, erreur: "alt trop long" };
  if (/<[^>]*>|https?:\/\/|www\./i.test(alt))
    return { alt: null, erreur: "alt avec HTML ou adresse" };
  if (/axion/i.test(alt)) return { alt: null, erreur: "nom de marque" };
  if (alt.toLowerCase() === description.toLowerCase())
    return { alt: null, erreur: "recopie de la description" };
  if (motsOutilsAnglais(alt) >= 2) return { alt: null, erreur: "recopie anglaise" };
  if (verifierReglesMarque(alt).length > 0) return { alt: null, erreur: "règle de marque" };
  return { alt, erreur: null };
}

export { sortieSchema as schemaSortieAlt };
