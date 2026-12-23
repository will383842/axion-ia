/**
 * Motifs de doctrine ajoutés EN CODE (une ligne de base peut être supprimée par un éditeur) :
 * mention « générée par IA », « depuis 2023 », SIREN/SIRET avec espaces ou points. Appliqués au texte déjà passé par `normaliserPourControle`
 * (minuscules, sans accents, apostrophes droites). Fichier séparé pour ne pas toucher
 * aux motifs existants de `interdits-publication.ts`.
 */
import type { MotifInterdit } from "./interdits-publication";

const B = "(?<![a-z0-9])";
const E = "(?![a-z0-9])";

// Le texte normalisé n'a plus de saut de ligne (espaces réduits à une) : une phrase finit à
// « . ! ? » ; un point collé à une lettre (« axion-ia.com ») n'est pas une fin de phrase.
const SEG = String.raw`(?:(?![!?]|\.(?![a-z0-9]))[\s\S])*`;
const CONTEXTE_ANCIENNETE = String.raw`(?<![a-z0-9])(?:nous|notre|axion|williams|expert|formateur|accompagn)`;

const AUTO_MENTION = String.raw`(?:genere|redige)e? par (?:l'|une? )?(?:ia|intelligence artificielle)${E}`;

export const MOTIFS_DOCTRINE: ReadonlyArray<MotifInterdit> = [
  {
    // Auto-mention seulement : « cet article a été généré par IA », ou une mention qui forme
    // tout un segment (phrase, parenthèse). Pas « relisez un devis rédigé par une IA ».
    code: "mention-ia",
    re: new RegExp(
      String.raw`${B}c(?:e|et|ette) (?:article|contenu|texte|page|image|video) (?:a ete|est) ${AUTO_MENTION}` +
        String.raw`|(?:^|[.!?(]) ?(?:(?:une?|le|la|ce|cet|cette) )?(?:(?:article|contenu|texte|page|image|video) )?${AUTO_MENTION}(?= ?(?:$|[.!?)]))`,
      "g",
    ),
    raison:
      "Mention « généré / rédigé par IA » interdite (décision de Will) : la retirer, ne jamais l'écrire.",
  },
  {
    // Seulement si la même phrase parle de nous (Axion, Williams, l'équipe, l'expertise).
    // Un fait daté (« Depuis 2023, la détection… ») reste permis.
    // « depuis 2023 » est cherché D'ABORD, le contexte ensuite : un motif qui commence par la relecture
    // en arrière la rejoue à chaque caractère sous Node 22 (coût quadratique, worker gelé).
    code: "depuis-2023",
    re: new RegExp(
      String.raw`${B}depuis 2023${E}(?:(?<=${CONTEXTE_ANCIENNETE}${SEG}depuis 2023)` +
        String.raw`|(?=${SEG}${CONTEXTE_ANCIENNETE}))`,
      "g",
    ),
    raison:
      "« depuis 2023 » interdit : aucune ancienneté chiffrée pour Williams ni pour Axion-IA.com.",
  },
  {
    // 9 chiffres (SIREN) ou 9 + 5 (SIRET) en groupes 3-3-3(-5) séparés par espace ou point,
    // précédés (30 caractères) d'un mot de contexte : « 800 000 000 utilisateurs » n'est pas un SIREN.
    // Pas de chiffre collé avant ou après, pas de montant (« 123 456 789 € »).
    code: "siren-espace",
    re: new RegExp(
      String.raw`(?<=(?:siren|siret|rcs|immatricul)[\s\S]{0,30})(?<![0-9][ .,]?)(?<![0-9a-z])[0-9]{3}[ .][0-9]{3}[ .][0-9]{3}(?:[ .][0-9]{5})?(?![0-9a-z])(?![ .,]?[0-9])(?! ?(?:€|euros?|eur${E}|%|k€|m€|\$))`,
      "g",
    ),
    raison: "Numéro SIREN/SIRET : non communiqué, utiliser le placeholder [SIREN à compléter].",
  },
];
