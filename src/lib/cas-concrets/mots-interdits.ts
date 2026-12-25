/**
 * Mots et tournures interdits sur une page publique (consigne du 22/12, point g). Module pur.
 * Sert à DEUX choses : écarter d'une vague un cas dont le texte en contient (on ne réécrit pas le catalogue, on le
 * signale au pilote), et vérifier les textes écrits pour les pages (gabarits, hub).
 */
import type { CasConcret } from "./types";

export const TOURNURES_INTERDITES: ReadonlyArray<{ nom: string; motif: RegExp }> = [
  { nom: "Diagnostic IA", motif: /diagnostic ia/i },
  { nom: "garanti", motif: /\bgaranti/i },
  { nom: "offert", motif: /\boffert/i },
  { nom: "Qualiopi", motif: /qualiopi/i },
  { nom: "certifié", motif: /\bcertifi/i },
  { nom: "CPF", motif: /\bCPF\b/ },
  { nom: "Axion-IA seul", motif: /Axion[- ]IA(?!\.com)/i },
  { nom: "AXION IA SAS", motif: /AXION IA SAS/ },
  { nom: "animée par Williams", motif: /anim[ée]e? par Williams/i },
  { nom: "interlocuteur unique", motif: /interlocuteur unique/i },
  { nom: "boîte 53", motif: /bo[îi]te 53/i },
  { nom: "délai de rapport", motif: /sous \d+ jours ouvr/i },
  { nom: "prix par mois", motif: /prix par mois/i },
  { nom: "abonnement", motif: /\babonn/i },
  { nom: "cas clients", motif: /cas clients?\b/i },
  { nom: "ETI", motif: /\bETI\b/ },
  { nom: "grands groupes", motif: /grands? groupes?/i },
  { nom: "patron", motif: /\bpatron(ne)?s?\b/i },
  { nom: "suppression de postes", motif: /suppression(s)? de postes?|licenci/i },
  { nom: "l'IA vous sauve", motif: /vous sauve|[ée]viter la faillite/i },
  { nom: "AI Act", motif: /\bAI Act\b|\bIA Act\b/i },
  { nom: "Tour France IA", motif: /Tour (de )?France IA/i },
  { nom: "Grenoble", motif: /grenoble/i },
  // « assuré(e)(s) » seulement : « assureur », « assurance » et « assurer » restent permis.
  { nom: "assuré", motif: /(?<!\p{L})assurée?s?(?!\p{L})/iu },
];

/** Noms des tournures interdites trouvées dans un texte. */
export function tournuresInterdites(texte: string): string[] {
  return TOURNURES_INTERDITES.filter((t) => t.motif.test(texte)).map((t) => t.nom);
}

/** Tous les textes d'un cas qui s'affichent sur sa page. */
export function textesPublicsDuCas(cas: CasConcret): string[] {
  return [
    cas.titre,
    cas.situation_depart,
    cas.tache,
    cas.moyen,
    cas.ce_que_ca_change,
    cas.resultat,
    cas.ligne_des_comptes ?? "",
    cas.formation_associee ?? "",
    cas.validation_humaine,
    cas.resume_court,
    cas.decor,
    ...cas.etapes,
    ...cas.questions.flatMap((q) => [q.question, q.reponse]),
  ];
}

/** Tournures interdites présentes dans les textes affichés d'un cas (tableau vide = rien à signaler). */
export function tournuresInterditesDuCas(cas: CasConcret): string[] {
  return [...new Set(textesPublicsDuCas(cas).flatMap(tournuresInterdites))];
}
