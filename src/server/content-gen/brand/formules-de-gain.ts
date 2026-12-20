/**
 * Formules de gain variées (décision du 20/12/2026) : l'IA et ce qui se fait tout seul sont un
 * MOYEN ; ce que le lecteur y gagne se dit avec des mots différents d'un texte à l'autre.
 *
 * Module PUR. Vouvoiement, aucun chiffre, aucun prix, aucun mot creux.
 */

export const FORMULES_DE_GAIN: readonly string[] = [
  "gagner du temps sur les tâches qui reviennent chaque semaine",
  "rendre du temps à vos équipes",
  "moins de ressaisie d'une application à l'autre",
  "des journées consacrées à ce qui compte",
  "répondre plus vite à vos clients",
  "une marge qui respire",
  "plus de chiffre d'affaires avec la même équipe",
  "des charges mieux maîtrisées",
  "moins d'erreurs à corriger après coup",
  "des équipes plus productives",
  "le temps perdu sur les tâches répétitives devient du temps utile",
  "reprendre la main sur votre organisation",
  "une masse salariale mieux employée",
  "une trésorerie plus saine",
  "des collaborateurs libérés des tâches qui n'apportent rien",
  "plus de place pour le conseil et la relation client",
  "des délais de traitement qui raccourcissent",
  "un résultat qui progresse sans alourdir les charges",
  "des dossiers qui avancent sans attendre quelqu'un de disponible",
  "des équipes qui se concentrent sur leur vrai métier",
];

/** Hachage simple et stable (FNV-1a, 32 bits) d'une graine. */
function hacher(graine: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < graine.length; i++) {
    h ^= graine.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/**
 * Choisit `n` formules distinctes, de façon déterministe à partir de la graine (le titre) :
 * deux textes différents ne s'appuient pas sur les mêmes mots.
 */
export function formulesDuJour(graine: string, n = 4): string[] {
  const total = FORMULES_DE_GAIN.length;
  const k = Math.max(0, Math.min(n, total));
  const h = hacher(graine);
  const pas = [1, 3, 7, 9, 11, 13, 17, 19].filter((p) => total % p !== 0)[h % 5] ?? 1;
  const debut = h % total;
  return Array.from({ length: k }, (_, i) => FORMULES_DE_GAIN[(debut + i * pas) % total]!);
}
