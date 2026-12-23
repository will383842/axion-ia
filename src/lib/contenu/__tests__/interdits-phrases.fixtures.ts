/** AUD-L2 : phrases partagées par les tests des gardes (articles, dérivés, image). */
import type { CodeInterdit } from "../interdits-publication";

export const REFUSES: ReadonlyArray<readonly [CodeInterdit, string]> = [
  ["faux-client", "Dupont Menuiserie a gagné 12 heures par semaine."],
  ["faux-client", "La menuiserie Dupont a économisé 8 000 euros."],
  ["promesse-conformite", "Une journée suffit pour être en conformité avec l'AI Act."],
  ["promesse-conformite", "Soyez en règle avec la loi sur l’IA en une journée."],
  ["promesse-garantie", "Un résultat garanti dès le premier mois."],
  ["fausse-equipe-locale", "Notre équipe locale de Marseille vous reçoit."],
  ["fausse-equipe-locale", "Passez voir notre agence de Dijon."],
  ["superlatif-marche", "Axion-IA, numéro un de l'IA."],
  ["superlatif-marche", "Nous sommes n°1 en France."],
  ["superlatif-marche", "Nous sommes le leader du marché de l'IA."],
  ["superlatif-marche", "Des centaines de clients nous font confiance."],
  ["suppression-postes", "Supprimez des postes grâce à l'IA."],
  ["suppression-postes", "L'IA vous permet la suppression de postes."],
];

export const SAINES: ReadonlyArray<string> = [
  "Nous intervenons dans vos locaux, partout en France.",
  "Une journée ne suffit pas pour être en conformité avec l'AI Act.",
  "La priorité du dirigeant reste son temps.",
  "Notre équipe prépare la journée avec vous.",
  "Une menuiserie peut gagner du temps sur ses devis.",
  "L'IA ne sert pas à supprimer des postes.",
  "Ce projet se fait sans suppression de postes.",
  "Comment garantir la conformité RGPD de vos données.",
  "Aider vos équipes à suivre des centaines de clients.",
  "Notre agence de communication relit vos textes.",
];
