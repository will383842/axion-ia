/**
 * LE descriptif unique, en 4 longueurs emboîtées, adapté à la personne, avec TOUJOURS le lien de SA page (plan § 5),
 * dans les termes de MESSAGES-MARQUE § 3.7 et § 4 (validés par Will le 09/12/2026). Pur, déterministe, sans IA.
 * Vouvoiement du lecteur, « je » pour la personne, aucun « ! ».
 *
 * Emboîtement : `moyen` commence par la 1re phrase de `court` ; `long` commence par `moyen`. Il n'y a PLUS de variante
 * pour Google Business : aucune fiche Google au nom d'un collaborateur (GOOGLE-BUSINESS-AUDIT).
 */
import { APPEL_DIAGNOSTIC } from "../../fiches/commun";
import { mentionApporteur } from "../../mention";
import { titreLinkedinAvec } from "../../outils-guide";
import type { DescriptifPersonne, PersonneKit } from "../types";
import { SOUS_MON_STATUT } from "../../../textes-communs/statut";

/** Une société, un réseau national : jamais « nos services » (c'est Axion-IA.com qui réalise). */
export const PHRASE_SERVICES = "Une entreprise française, des collaborateurs dans toute la France.";
export const PHRASE_OFFRE = "Formation et intégration de l'IA.";
export const FIN_TITRE = "Formation et intégration de l'IA en entreprise";
export const PHRASE_ROLE =
  "Axion-IA.com forme les équipes à l'IA et la branche sur les outils qu'elles utilisent déjà : devis, relances, factures, comptes rendus, plannings. L'outil prépare, la personne valide.";
export const PHRASE_REALISE =
  "Axion-IA.com établit le devis et réalise la mission ; son équipe suit le dossier jusqu'à la fin.";
export const PHRASE_STATUT_JE = `J'exerce ${SOUS_MON_STATUT}.`;
export const PHRASE_DIAGNOSTIC = `${APPEL_DIAGNOSTIC.titre}${APPEL_DIAGNOSTIC.accent}, ${APPEL_DIAGNOSTIC.texte.charAt(0).toLowerCase()}${APPEL_DIAGNOSTIC.texte.slice(1)}`;

/** Kit « sans page » : la mention de la personne, sans accord (aucune page, donc aucun « collaborateur / collaboratrice » choisi) : « Avec Axion-IA.com à Nantes ». */
export const MENTION_SANS_PAGE = "Avec Axion-IA.com";

export const PLAFONDS = {
  titre: 220,
  court: 80,
  moyen: 150,
  long: 1200,
} as const;

const propre = (s: string): string => s.replace(/\s+/g, " ").trim();

function listeFrancaise(items: readonly string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} et ${items[items.length - 1]}`;
}

export function descriptifDe(
  p: PersonneKit,
  /** « Mes outils de communication » allumé : le titre est celui du Guide, comme sur cette page. */
  { titreDuGuide = false }: { titreDuGuide?: boolean } = {},
): DescriptifPersonne {
  // Sans page, l'accord n'est pas connu (il vient de la page) : mention neutre, jamais « Collaborateur ».
  const mention = p.sansPage ? MENTION_SANS_PAGE : mentionApporteur(p.accord);
  const lieu = p.lieu ? ` ${p.lieu}` : "";

  // Titre : « {intitulé} · {Mention}{lieu} · Formation et intégration de l'IA en entreprise », sans intitulé si trop long.
  const base = `${mention}${lieu} · ${FIN_TITRE}`;
  const avecIntitule = p.intitule ? `${p.intitule} · ${base}` : base;
  const titre = titreDuGuide
    ? titreLinkedinAvec(mention)
    : propre(avecIntitule.length <= PLAFONDS.titre ? avecIntitule : base);

  // Première phrase : avec le lieu tant que `court` et `moyen` tiennent, sinon sans (jamais sans la mention).
  const candidates = [`${mention}${lieu}.`, `${mention}.`];
  const fin = ` ${PHRASE_OFFRE}`;
  const premiere =
    candidates.find(
      (c) =>
        `${c}${fin}`.length <= PLAFONDS.court &&
        `${c}${fin} ${PHRASE_SERVICES}`.length <= PLAFONDS.moyen,
    ) ??
    candidates.find((c) => c.length <= PLAFONDS.court) ??
    candidates[1]!;
  const court = propre(
    `${premiere}${fin}`.length <= PLAFONDS.court ? `${premiere}${fin}` : premiere,
  );
  const moyen = propre(`${premiere}${fin} ${PHRASE_SERVICES}`);

  // Long : rôle, présentation (avec les secteurs de la page), Diagnostic, statut, lien. On rogne par le bas.
  const secteurs = p.secteurs.length ? `, notamment ${listeFrancaise(p.secteurs)}` : "";
  const presentation = `Je présente Axion-IA.com aux dirigeants${lieu}${secteurs}. ${PHRASE_REALISE}`;
  const corps = (avecSecteurs: boolean, avecStatut: boolean): string =>
    propre(
      [
        moyen,
        PHRASE_ROLE,
        avecSecteurs
          ? presentation
          : `Je présente Axion-IA.com aux dirigeants${lieu}. ${PHRASE_REALISE}`,
        PHRASE_DIAGNOSTIC,
        avecStatut ? PHRASE_STATUT_JE : "",
      ].join(" "),
    );
  const lien = p.sansPage ? `Axion-IA.com : ${p.url}` : `Ma page web : ${p.url}`;
  const essais: [boolean, boolean][] = [
    [true, true],
    [false, true],
    [false, false],
  ];
  const long = (() => {
    for (const [s, st] of essais) {
      const t = `${corps(s, st)} ${lien}`;
      if (t.length <= PLAFONDS.long) return t;
    }
    return `${corps(false, false)} ${lien}`;
  })();

  return { titre, court, moyen, long };
}
