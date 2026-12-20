/**
 * Avenant n° 2 (lot 5a) — passage au contrat d'apporteur d'affaires version 2.11.
 *
 * ⛔ PRÉPARÉ, PAS ACTIVÉ. `VERSION_AVENANT_CIBLE` (`console-texte.ts`) vaut toujours « 2.8 » : aucune
 * console, aucun envoi, aucune page ne lit ce modèle. L'activation (interrupteur
 * `APPORTEURS_CONTRAT_2_11` allumé et migration de l'index « une seule ligne active par apporteur »)
 * est un lot à part. Module PUR : `node:crypto`, `contrat-v2-11.ts`, aucun Prisma.
 *
 * Clause transitoire (article 3) : un rendez-vous RÉSERVÉ après la date d'effet de l'avenant est régi
 * par la règle « réservation » ; un rendez-vous réservé avant reste régi par l'ancienne règle (rendez-vous
 * tenu). Le modèle porte des `{{…}}`, remplis pour chaque apporteur par `remplirTexteAvenant2_11`.
 */
import { createHash } from "node:crypto";

import {
  ARTICLE_12_1_BIS_2_11,
  CONTRAT_V2_11_MARKDOWN,
  CONTRAT_VERSION_2_11,
} from "../contrat-v2-11";
import { remplirTexteAvenant2_8, type ValeursAvenant2_8 } from "./texte-avenant-2-8";

/** Version que l'avenant n° 2 met en place (non activée : `VERSION_AVENANT_CIBLE` reste « 2.8 »). */
export const VERSION_AVENANT_CIBLE_2_11 = CONTRAT_VERSION_2_11;

/** Marqueur de la clause transitoire de l'avenant n° 2 (lu par le test, pas par la bascule). */
export const MARQUEUR_CLAUSE_TRANSITOIRE_2_11 =
  "Un rendez-vous réservé à compter de la date d'effet est régi par la règle de la réservation";

export const TEXTE_AVENANT_2_11 = `# Avenant n° 2 — passage au contrat d'apporteur d'affaires version 2.11

---

**Entre :**

**AXION IA SAS**, société par actions simplifiée au capital de 1 000 €, SIREN 108 018 631, dont le siège est
11 avenue Paul Verlaine, Elite Bureaux boîte 53, 38100 Grenoble, représentée par M. Williams Jullin, Président,
ci-après « **la Société** »,

**et :**

**{{APPORTEUR_PARTIE}}**, {{APPORTEUR_STATUT}}, SIREN {{APPORTEUR_SIREN}}, {{APPORTEUR_ETABLISSEMENT}}{{APPORTEUR_REPRESENTANT}},
ci-après « **l'Apporteur** »,

liés par un **contrat d'apporteur d'affaires en version {{VERSION_SIGNEE}}**, conclu le {{DATE_CONTRESIGNATURE}}
(empreinte du texte signé : \`{{CONTRAT_SIGNE_SHA256}}\`), ci-après « **le Contrat** ».

---

### Préambule

La Société propose à l'Apporteur la **version 2.11** de son contrat d'apporteur d'affaires. Conformément à
l'article 13 du Contrat, cette proposition est faite par un avenant que l'Apporteur est **libre d'accepter ou
de refuser**. Le texte intégral de la version 2.11 est joint au présent avenant et signé avec lui. **En cas de
différence entre le résumé ci-dessous et le texte joint, le texte joint s'applique.**
Le présent avenant est réservé aux apporteurs liés par la version 2.8 ou 2.9 du contrat.

---

### Article 1 — Objet

À compter de la date d'effet (article 4), le texte du Contrat est **remplacé pour l'avenir** par celui de la
version 2.11 jointe. Le Contrat reste **le même contrat** : sa date de conclusion, le mandat de facturation,
les coordonnées bancaires et le régime de TVA déclarés ne changent pas, ni la grille de commissions. Les déclarations enregistrées avant cette date, et les commandes et commissions qui s'y rattachent, restent régies par la version antérieure, sauf pour les rendez-vous réservés à compter de la date d'effet (article 3 du présent avenant et article 13.5 de la version 2.11) et sous réserve de l'article 12.1 bis de la version 2.11, qui s'applique aussi à ces déclarations. L'avenant « Demandes reçues par votre page : option d'appel », s'il a été accepté, reste en vigueur. L'avenant « Demandes reçues par votre page », si vous l'avez accepté et qu'il n'a pas été remplacé, reste aussi en vigueur.

---

### Article 2 — Ce qui change pour l'Apporteur (résumé)

- L'entreprise que vous déclarez vous est **réservée 60 jours**, comme aujourd'hui.
- Elle devient **la vôtre pour 6 mois** à la **réservation** du premier rendez-vous avec la Société, **à
  condition que cette réservation soit faite pendant ces 60 jours**. Le rendez-vous peut se tenir plus tard.
  Les 6 mois partent du jour de la réservation et non plus de celui du rendez-vous tenu : ils peuvent donc finir plus tôt (article 3.4 ; moins favorable). Il en est ainsi quels que soient l'objet, la durée et le résultat du
  rendez-vous, et même s'il est ensuite reporté, annulé ou n'a pas lieu. La réservation d'un rendez-vous s'entend de
  sa prise.
- Ne vaut pas réservation celle que vous faites vous-même, ou qu'une personne agissant pour votre compte fait, même avec l'accord de l'entreprise. Si l'entretien a lieu, il compte comme réservé le jour où il a lieu : il doit alors se tenir pendant les 60 jours (article 3.2 ; moins favorable).
- Vous ne déclarez ni votre propre entreprise (même numéro SIREN) ni votre employeur. Aucune commission n'est due sur une commande passée par vous ou par votre propre entreprise (même numéro SIREN), même depuis votre page (article 4.5 ter ; moins favorable). Une commission déjà versée à ce titre est reprise, dans les vingt-quatre mois de son versement (moins favorable).
- Vous ne faites ni ne provoquez la réservation d'un rendez-vous au nom d'une entreprise sans son accord ; sinon aucune commission n'est due sur l'affaire, et une commission déjà versée est reprise (articles 3.7 et 4.5 bis ; moins favorable).
- Une réservation faite ou provoquée sans l'accord de l'entreprise peut aussi entraîner une suspension des nouvelles déclarations, quinze jours au plus, et une résiliation (articles 3.7 et 11.2 ; moins favorable).
- Si vous aviez signé la version 2.8 : le contrat prévoit désormais votre page à votre prénom, avec votre photo, dans l'équipe du site, si vous cochez la case prévue ; vous pouvez en demander le retrait à tout moment (article 22 ter).
- La Société vous met à disposition, si vous le souhaitez, un lien de réservation personnel et des modèles de
  message : leur usage est libre et sans conséquence.
- Votre espace indique le nombre de jours restants ; un message d'information vous est adressé à 10 jours du
  terme si aucun rendez-vous n'est encore réservé, sans instruction ni relance.
- Les messages adressés aux personnes que vous déclarez partent au rythme de 10 par jour et par apporteur
  au plus, sans dépasser le délai d'un mois de l'article 7.2.
- Les données des personnes que vous présentez sont conservées trois ans à compter de leur réception ou du dernier contact venu de la personne, puis mises à l'écart (article 7.2).
- Si la Société met fin au Contrat avec préavis (article 11.1), vos réservations et attributions en cours se poursuivent jusqu'à leur terme : c'est l'article 12.1 bis si vous acceptez, et un engagement unilatéral de la Société si vous refusez (article 7). Cette poursuite ne s'applique pas à une résiliation pour manquement (article 11.2 ; moins favorable).
- On ne vous demande **aucun résultat**, ni un nombre de rendez-vous, ni un rythme (article 2.2).

---

### Article 3 — Clause transitoire

**3.1** Un rendez-vous réservé à compter de la date d'effet est régi par la règle de la réservation (articles 3.2, 3.4, 3.7 et 4.5 bis de la
version 2.11). Un rendez-vous réservé avant la date d'effet reste régi par la règle qui s'appliquait à votre
déclaration à la date de sa réservation, même s'il se tient après la date d'effet.

**3.2** La règle applicable à un rendez-vous se détermine par la date de sa réservation et non par celle de la
déclaration ; une réservation antérieure à la date d'effet reste régie par la règle alors applicable.

**3.3** Entre apporteurs, c'est toujours **la déclaration la plus ancienne qui l'emporte**, quelle que soit la
version du contrat de chacun. Le présent avenant **ne réduit aucune commission déjà acquise** et ne retire
rien aux commandes déjà signées.

---

### Article 4 — Date d'effet

Le présent avenant prend effet **le jour où la Société vous notifie, par e-mail, avoir enregistré votre
acceptation**. Ce message indique la date d'effet.

---

### Article 5 — Acceptation électronique et preuve

L'avenant est accepté **en ligne**, depuis votre lien personnel, dans les mêmes conditions que le Contrat :
vous lisez le présent avenant et le texte intégral de la version 2.11, puis vous cochez trois cases distinctes, et une quatrième si vous le souhaitez :

1. « J'ai lu le résumé des changements, y compris ce qui m'est moins favorable » ;
2. « J'accepte l'avenant n° 2 et la version 2.11 du contrat, annexes comprises » ;
3. « J'accepte spécialement l'article 14 (tribunal compétent) » ;
4. (facultative) « Je confirme l'article 22 ter (ma page à mon prénom et ma photo sur le site) ; je peux en demander le retrait à tout moment ».

Ne pas cocher la quatrième case est sans conséquence : l'article 22 ter ne s'applique alors pas à vous. Si vous aviez déjà accepté cette clause, votre accord reste valable jusqu'à votre demande de retrait.

Sont enregistrés dans un fichier de preuve : la date et l'heure, l'empreinte numérique du texte accepté (avenant
et version 2.11), l'adresse IP sous forme hachée, le navigateur et les cases cochées. Le texte accepté est figé.

---

### Article 6 — Votre droit de refuser

Vous êtes **libre de ne pas accepter** le présent avenant. Il n'y a **pas de date limite**. Refuser, ou ne pas
répondre, **n'est pas une faute** et n'a **aucune conséquence** par lui-même (article 13.3 du Contrat) : votre
version actuelle continue de s'appliquer, et vous gardez l'accès à votre espace.

---

### Article 7 — Article 12.1 bis : résiliation par la Société

La version 2.11 jointe contient, avant l'article 12.2, l'article suivant, et l'article 12.1 y commence par « Sous réserve de l'article 12.1 bis, » :

> ${ARTICLE_12_1_BIS_2_11}

L'article 12.1 bis ne crée que des droits pour l'Apporteur. Pour l'Apporteur qui **refuse** le présent avenant, et dont le Contrat ne le contient donc pas, la Société s'y engage par un **engagement unilatéral**, notifié le même jour à tous les apporteurs dans les conditions de l'article 20, qui s'applique quelle que soit leur réponse au présent avenant, est irrévocable et vaut pour toute résiliation notifiée après sa date.

---

**Pour la Société** — M. Williams Jullin, Président

**L'Apporteur** — {{APPORTEUR_SIGNATAIRE}}, acceptation électronique du {{DATE_ACCEPTATION}}

*Pièce jointe, acceptée avec le présent avenant : texte intégral du contrat version 2.11 (empreinte
\`{{CONTRAT_JOINT_SHA256}}\`), annexes comprises.*
`;

/**
 * Cases à cocher de l'acceptation de l'avenant n° 2 (préparées, non branchées : le parcours d'acceptation 2.8
 * n'est pas modifié). Chaque libellé figure mot pour mot dans `TEXTE_AVENANT_2_11` (verrouillé par test).
 */
export const CASES_AVENANT_2_11: readonly {
  readonly cle: string;
  readonly libelle: string;
  readonly obligatoire: boolean;
}[] = [
  {
    cle: "resume_lu",
    libelle: "J'ai lu le résumé des changements, y compris ce qui m'est moins favorable",
    obligatoire: true,
  },
  {
    cle: "avenant_accepte",
    libelle: "J'accepte l'avenant n° 2 et la version 2.11 du contrat, annexes comprises",
    obligatoire: true,
  },
  {
    cle: "article_14_accepte",
    libelle: "J'accepte spécialement l'article 14 (tribunal compétent)",
    obligatoire: true,
  },
  {
    cle: "article_22_ter_confirme",
    libelle:
      "Je confirme l'article 22 ter (ma page à mon prénom et ma photo sur le site) ; je peux en demander le retrait à tout moment",
    obligatoire: false,
  },
];

/** Versions signées auxquelles l'avenant n° 2 peut être proposé. */
export const VERSIONS_SIGNEES_AVENANT_2_11: readonly string[] = ["2.8", "2.9"];

/** Les valeurs d'un avenant n° 2 : celles de l'avenant n° 1, sauf l'empreinte du contrat joint. */
export type ValeursAvenant2_11 = Omit<ValeursAvenant2_8, "contrat2_8Sha256"> & {
  contrat2_11Sha256: string;
  /**
   * La version EN VIGUEUR (2.8 ou 2.9), quand `versionSignee` est une phrase qui nomme la version signée puis celle
   * en vigueur (signé en 2.6, porté en 2.8 par l'avenant n° 1). Le contrôle des versions admises porte sur elle.
   * Absent : `versionSignee` est la version en vigueur, comme avant.
   */
  versionEnVigueur?: string;
};

/** Remplit le modèle pour UN apporteur (même contrôle qu'à l'avenant n° 1 : un champ resté vide lève). */
export function remplirTexteAvenant2_11(
  valeurs: ValeursAvenant2_11,
  modele: string = TEXTE_AVENANT_2_11,
): string {
  const { contrat2_11Sha256, versionEnVigueur, ...reste } = valeurs;
  if (!VERSIONS_SIGNEES_AVENANT_2_11.includes(versionEnVigueur ?? reste.versionSignee))
    throw new Error("Avenant n° 2 réservé aux contrats en version 2.8 ou 2.9");
  if (typeof contrat2_11Sha256 !== "string" || contrat2_11Sha256.length === 0)
    throw new Error("Champ d'avenant vide : CONTRAT_JOINT_SHA256");
  return remplirTexteAvenant2_8(
    { ...reste, contrat2_8Sha256: contrat2_11Sha256 },
    modele.replace("{{CONTRAT_JOINT_SHA256}}", "{{CONTRAT_2_8_SHA256}}"),
  );
}

function sha256(texte: string): string {
  return createHash("sha256").update(texte, "utf8").digest("hex");
}

export const TEXTE_AVENANT_2_11_SHA256 = sha256(TEXTE_AVENANT_2_11);
/** Empreinte du contrat 2.11 joint (non remplie). Figée en test : le texte 2.11 ne bouge plus sans décision. */
export const TEXTE_CONTRAT_2_11_SHA256 = sha256(CONTRAT_V2_11_MARKDOWN);
