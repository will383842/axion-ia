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

// ─── AUD-L2 : motifs communs aux articles et aux dérivés ─────────────────────────────────────
const METIER = String.raw`(?:[Mm]enuiserie|[Bb]oulangerie|[Gg]arage|[Pp]lomberie|[Ee]lectricité|[Mm]açonnerie|[Tt]ransports|[Cc]abinet|[Pp]harmacie|[Hh]ôtel|[Rr]estaurant|[Ii]mprimerie|[Cc]harpente|[Cc]arrosserie|[Ee]ntreprise|[Ss]ociété|[Gg]roupe|[Aa]gence|[Aa]telier|[Éé]tablissements|Ets|SARL|SASU?|EURL)`;
const NOM = String.raw`(?!(?:La|Le|Les|Une?|Cette?|Cet|Ces|Notre|Nos|Votre|Vos|Leur|Chaque|Si|Avec|Chez|En|Dans|Pour|Quand|Voici|IA|France|Toute?s?|Tous|Mon|Ma|Mes|Son|Sa|Ses|Aucune?)(?![\p{L}]))\p{Lu}[\p{L}'&-]+`;
const ENTITE = String.raw`(?:${NOM} ${METIER}(?![\p{L}])|(?<![\p{L}])${METIER} ${NOM}|[Cc]hez ${NOM}(?= a ))`;
const RESULTAT = String.raw`(?:(?:a|ont) (?:ainsi |déjà )?(?:doublé|triplé)(?![\p{L}])|(?:a|ont) (?:ainsi |déjà )?(?:gagné|économisé|réduit|augmenté|divisé|récupéré|multiplié|diminué)(?![\p{L}])[^.!?]{0,60}?\d[\d .,]{0,8} ?(?:%|€|heures?|h(?![\p{L}])|jours?|euros?|fois|devis|clients))`;

const JOURNEE = String.raw`(?:(?:en|sous) (?:une|1) (?:seule )?(?:(?:demi-)?journee|semaine)|(?:en|sous) (?:un|1) (?:seul )?jour|en quelques (?:heures|jours)|(?:en|sous) (?:24|48|72) ?h(?:eures)?(?![a-z]))`;
const CONFORME = String.raw`(?:conformes?(?![a-z])|en conformite|en regle(?! generale)|mise en conformite|(?:votre|sa|leur) conformite)`;
// « conforme » et « conformité » suffisent ; seul « en règle » (français courant) exige que la
// phrase parle de droit.
const CONTEXTE_LEGAL =
  /(?<![a-z])(?:conformes?|conformite|loi|lois|rgpd|ai act|ia act|reglement|reglements|reglementation|legal|legale|obligations?|cnil)(?![a-z])/;

// AUD-L2d : « conforme au cahier des charges » n'est pas une promesse de droit. La phrase n'est
// permise que si CHAQUE « conforme » porte un complément et qu'aucun mot de droit, ni « conformité »,
// ni « en règle » ne s'y trouve. « conforme » sans complément reste refusé.
const COMPLEMENT = String.raw` (?:au(?! plus)|aux|(?:a|avec) (?:la |l'|les? |votre |vos |notre |nos |son |sa |ses |ce |cette |ces |un |une ))(?![a-z]*[0-9])`;
const MOT_DE_DROIT = String.raw`(?<![a-z])(?:rgpd|lois?|cnil|ai act|ia act|reglements?|reglementations?|reglementaires?|normes?|obligations?|legal|legale|legales|legaux|juridiques?|droit|directives?|decrets?|nis ?2|dora|dsa|csrd|conformite|en regle)(?![a-z])`;
const CONFORME_HORS_DROIT = new RegExp(
  String.raw`^(?![\s\S]*${MOT_DE_DROIT})(?![\s\S]*(?<![a-z])conformes?(?![a-z])(?!${COMPLEMENT}))(?=[\s\S]*(?<![a-z])conformes?${COMPLEMENT})`,
);

/** Source publiée : « source : » suivi d'un texte, ou une adresse web. « selon … » ne suffit pas. */
const SOURCE_PUBLIEE = /\bsources?\s?:\s?[^\s.,;!?)\]]|https?:\/\//i;
/** Autre entreprise nommée : « Dupont Menuiserie », « la société Martin », « chez Microsoft ». */
const AUTRE_ENTREPRISE = new RegExp(String.raw`${ENTITE}|(?<![\p{L}])[Cc]hez ${NOM}`, "u");

/** La phrase attribue son propos à un tiers : source publiée, adresse web ou autre entreprise. */
export function attribueAUnTiers(phrase: string): boolean {
  return SOURCE_PUBLIEE.test(phrase) || AUTRE_ENTREPRISE.test(phrase);
}

const N_UN = String.raw`(?:n ?[°ºo]\.? ?1(?![0-9])|numero (?:un|1)(?![a-z0-9]))`;

export const MOTIFS_DOCTRINE: ReadonlyArray<MotifInterdit> = [
  {
    code: "faux-client",
    re: new RegExp(String.raw`${ENTITE}[^.!?]{0,60}?(?<![\p{L}])${RESULTAT}`, "gu"),
    surBrut: true,
    sauf: "actualite",
    // Un fait réel dont la phrase donne la source n'est pas un faux client.
    excuse: SOURCE_PUBLIEE,
    raison:
      "Entreprise nommée associée à un résultat chiffré : faux client. Aucun client ni résultat nommé.",
  },
  {
    code: "promesse-conformite",
    re: new RegExp(
      String.raw`${B}(?:une (?:seule )?(?:(?:demi-)?journee|semaine)|un (?:seul )?jour|quelques (?:heures|jours)) suffi(?:t|sent|ra|ront)? (?:pour|a)${E}[^.!?]{0,60}?${B}${CONFORME}` +
        String.raw`|${B}${CONFORME}[^.!?]{0,60}?${B}${JOURNEE}` +
        String.raw`|${B}${JOURNEE}${E},? [^.!?]{0,30}?(?:serez|etes|mettre|mettons|mettez|passez)[^.!?]{0,20}?${B}${CONFORME}` +
        String.raw`|${B}conformite (?:ai act |rgpd )?garantie${E}`,
      "g",
    ),
    saufNegation: "simple",
    exige: CONTEXTE_LEGAL,
    excuse: CONFORME_HORS_DROIT,
    raison: "Promesse de conformité (délai ou garantie) : interdit. Aucune conformité promise.",
  },
  {
    code: "fausse-equipe-locale",
    // Grenoble (siège réel) et « de France » ne sont jamais refusés ici.
    re: new RegExp(
      String.raw`(?<![\p{L}])(?:[Nn]otre|[Nn]os) (?:(?:équipes? locales?|agences? locales?|antennes? locales?)(?! (?:de |d'|à )Grenoble)|(?:équipes?|agences?|antennes?|bureaux?) (?:basée?s? à|située?s? à|de|d'|à) ?(?!Grenoble|France|Axion)\p{Lu}[\p{Ll}-]+)`,
      "gu",
    ),
    surBrut: true,
    saufNegation: "simple",
    raison: "Fausse équipe ou agence locale : Axion-IA.com intervient partout en France.",
  },
  {
    code: "superlatif-marche",
    re: new RegExp(
      String.raw`${B}(?:nous sommes|axion-?ia(?:\.com)?,? (?:est )?|(?:cabinet|societe|agence|entreprise|expert|specialiste|organisme),?) ?(?:(?:le|la|notre) )?${N_UN}` +
        String.raw`|${B}(?<!priorite )${N_UN} (?:de l'ia|de l'intelligence artificielle|de l'automatisation|du conseil|du marche|en france|francais)` +
        String.raw`|${B}leader (?:du marche|sur le marche|francais|en france|de l'ia)${E}` +
        String.raw`|${B}(?<!(?:suivre|gerer|relancer|traiter|avez|repondre a) )(?:nos|des|plus de|deja) centaines de clients${E}`,
      "g",
    ),
    saufNegation: "simple",
    sauf: "actualite",
    // La phrase doit parler d'Axion-IA.com ou de « nous » : un tiers peut être leader.
    exige: /(?<![a-z])(?:nous|notre|nos|axion)/,
    raison: "Superlatif de marché ou nombre de clients invérifiable : interdit.",
  },
  {
    code: "ancienne-offre",
    // Noté, ne retient rien : des catalogues du dépôt fournissent encore ce mot.
    avertissement: true,
    re: new RegExp(String.raw`${B}diagnostics? ia${E}`, "g"),
    raison: "« Diagnostic IA » est un ancien nom d'offre : ne plus l'employer.",
  },
  {
    code: "suppression-postes",
    re: new RegExp(
      String.raw`${B}(?:supprimer|supprimez|supprimons|supprime|eliminer|eliminez) (?:(?:des|vos|un|une|deux|plusieurs|[0-9]+) )?(?:postes?|emplois?)${E}(?! de travail| informatiques| de depenses?| de couts?| budgetaires?)` +
        String.raw`|${B}(?:permet|permettre|permettent|garantit|promet|promettons|objectif|gagnez)${E}[^.!?]{0,30}?${B}suppressions? (?:de |des |d')(?:postes?|emplois?)${E}(?! de travail| informatiques| de depenses?| de couts?| budgetaires?)` +
        String.raw`|${B}remplacez (?:vos|des) (?:salaries|employes|collaborateurs)${E}` +
        String.raw`|${B}(?:reduisez|reduire) vos effectifs${E}`,
      "g",
    ),
    saufNegation: "avec-sans",
    sauf: "actualite",
    // Une crainte citée entre guillemets (« l'IA va supprimer des postes ») n'est pas une promesse.
    excuse: /«[^»]*(?:va|vont) (?:supprimer|eliminer)[^»]*»/,
    raison: "Promesse de suppression de postes : interdit.",
  },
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
