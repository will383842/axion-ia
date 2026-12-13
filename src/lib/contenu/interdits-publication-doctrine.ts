/**
 * Motifs de doctrine ajoutés EN CODE (une ligne de base peut être supprimée par un éditeur) :
 * mention « générée par IA », « depuis 2023 », SIREN/SIRET avec espaces ou points,
 * « Axion-IA » sans « .com ». Appliqués au texte déjà passé par `normaliserPourControle`
 * (minuscules, sans accents, apostrophes droites). Fichier séparé pour ne pas toucher
 * aux motifs existants de `interdits-publication.ts`.
 */
import type { MotifInterdit } from "./interdits-publication";

const B = "(?<![a-z0-9])";
const E = "(?![a-z0-9])";

export const MOTIFS_DOCTRINE: ReadonlyArray<MotifInterdit> = [
  {
    code: "mention-ia",
    re: new RegExp(
      String.raw`${B}(?:genere|redige)e?s? par (?:l'|une? )?(?:ia|intelligence artificielle)${E}`,
      "g",
    ),
    raison:
      "Mention « généré / rédigé par IA » interdite (décision de Will) : la retirer, ne jamais l'écrire.",
  },
  {
    code: "depuis-2023",
    re: new RegExp(String.raw`${B}depuis 2023${E}`, "g"),
    raison:
      "« depuis 2023 » interdit : aucune ancienneté chiffrée pour Williams ni pour Axion-IA.com.",
  },
  {
    // 9 chiffres (SIREN) ou 9 + 5 (SIRET) en groupes 3-3-3(-5) séparés par espace ou point.
    // Pas de chiffre collé avant ou après, pas de montant (« 123 456 789 € »).
    code: "siren-espace",
    re: new RegExp(
      String.raw`(?<![0-9][ .,]?)(?<![0-9a-z])[0-9]{3}[ .][0-9]{3}[ .][0-9]{3}(?:[ .][0-9]{5})?(?![0-9a-z])(?![ .,]?[0-9])(?! ?(?:€|euros?|eur${E}|%|k€|m€|\$))`,
      "g",
    ),
    raison: "Numéro SIREN/SIRET : non communiqué, utiliser le placeholder [SIREN à compléter].",
  },
  {
    // « Axion-IA » seul : pas suivi de « .com » (ni d'une autre extension), pas dans une URL,
    // un domaine, un slug ou un nom de fichier.
    code: "axion-ia-sans-com",
    re: new RegExp(String.raw`(?<![a-z0-9/._@#:-])axion-ia(?![a-z0-9_-])(?!\.[a-z])`, "g"),
    raison: "Écrire « Axion-IA.com » (avec « .com »), jamais « Axion-IA » seul.",
  },
];
