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

import { CONTRAT_V2_11_MARKDOWN, CONTRAT_VERSION_2_11 } from "../contrat-v2-11";
import { remplirTexteAvenant2_8, type ValeursAvenant2_8 } from "./texte-avenant-2-8";

/** Version que l'avenant n° 2 met en place (non activée : `VERSION_AVENANT_CIBLE` reste « 2.8 »). */
export const VERSION_AVENANT_CIBLE_2_11 = CONTRAT_VERSION_2_11;

/** Marqueur de la clause transitoire de l'avenant n° 2 (lu par le test, pas par la bascule). */
export const MARQUEUR_CLAUSE_TRANSITOIRE_2_11 =
  "Un rendez-vous réservé après la date d'effet est régi par la règle de la réservation";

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

---

### Article 1 — Objet

À compter de la date d'effet (article 4), le texte du Contrat est **remplacé pour l'avenir** par celui de la
version 2.11 jointe. Le Contrat reste **le même contrat** : sa date de conclusion, le mandat de facturation,
les coordonnées bancaires et le régime de TVA déclarés ne changent pas, ni la grille de commissions.

---

### Article 2 — Ce qui change pour l'Apporteur (résumé)

- L'entreprise que vous déclarez vous est **réservée 60 jours**, comme aujourd'hui.
- Elle devient **la vôtre pour 6 mois** à la **réservation** du premier rendez-vous avec la Société, **à
  condition que cette réservation soit faite pendant ces 60 jours**. Le rendez-vous peut se tenir plus tard.
  Les 6 mois partent du jour de la réservation. Il en est ainsi quels que soient l'objet, la durée et le résultat du
  rendez-vous, et même s'il est ensuite reporté, annulé ou n'a pas lieu. La réservation d'un rendez-vous s'entend de
  sa prise.
- Ne vaut pas réservation celle que vous faites vous-même, ou qu'une personne agissant pour votre compte fait.
- Vous ne déclarez ni votre propre société ni votre employeur. Aucune commission n'est due sur une commande passée par vous ou par votre propre entreprise (même numéro SIREN), même depuis votre page (article 4.5 ter).
- La Société vous met à disposition, si vous le souhaitez, un lien de réservation personnel et des modèles de
  message : leur usage est libre et sans conséquence.
- Votre espace indique le nombre de jours restants ; un message d'information vous est adressé à 10 jours du
  terme, sans instruction ni relance.
- Les messages adressés aux personnes que vous déclarez partent au rythme de 10 par jour et par apporteur
  au plus.
- Les données des personnes que vous présentez sont conservées trois ans à compter de leur réception ou du dernier contact venu de la personne, puis mises à l'écart (article 7.2).
- Que vous acceptiez l'avenant ou non, l'article 12.1 bis du Contrat vous protège, par un engagement unilatéral de la Société (article 7).
- On ne vous demande **aucun résultat**, ni un nombre de rendez-vous, ni un rythme (article 2.2).

---

### Article 3 — Clause transitoire

**3.1** Un rendez-vous réservé après la date d'effet est régi par la règle de la réservation (article 3.2 de la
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
vous lisez le présent avenant et le texte intégral de la version 2.11, puis vous cochez deux cases distinctes :

1. « J'ai lu le résumé des changements » ;
2. « J'accepte l'avenant n° 2 et la version 2.11 du contrat, annexes comprises ».

Sont enregistrés dans un fichier de preuve : la date et l'heure, l'empreinte numérique du texte accepté (avenant
et version 2.11), l'adresse IP sous forme hachée, le navigateur et les cases cochées. Le texte accepté est figé.

---

### Article 6 — Votre droit de refuser

Vous êtes **libre de ne pas accepter** le présent avenant. Il n'y a **pas de date limite**. Refuser, ou ne pas
répondre, **n'est pas une faute** et n'a **aucune conséquence** par lui-même (article 13.3 du Contrat) : votre
version actuelle continue de s'appliquer, et vous gardez l'accès à votre espace.

---

### Article 7 — Article 12.1 bis du Contrat (nouveau) : résiliation par la Société

> **12.1 bis.** Lorsque la Société résilie le Contrat au titre de l'article 11.1 ou de l'article 16, les réservations provisoires et les attributions définitives en cours à la date de fin du Contrat se poursuivent jusqu'à leur terme, dans les conditions de l'article 3. Un rendez-vous réservé ou pris pendant une réservation provisoire produit son effet après la fin du Contrat, et toute commande signée pendant une réservation ou une attribution ainsi maintenue est commissionnée selon les articles 4, 5 et 12.3. Le présent article ne s'applique pas à la résiliation prévue à l'article 11.2.

À l'article 12.1 du Contrat, ajouter en tête : « Sous réserve de l'article 12.1 bis, ». L'article 12.1 bis ne crée que des droits pour l'Apporteur. La Société s'y engage donc aussi par un **engagement unilatéral**, notifié le même jour à tous les apporteurs dans les conditions de l'article 20, qui s'applique quelle que soit leur réponse au présent avenant, est irrévocable et vaut pour toute résiliation notifiée après sa date.

---

**Pour la Société** — M. Williams Jullin, Président

**L'Apporteur** — {{APPORTEUR_SIGNATAIRE}}, acceptation électronique du {{DATE_ACCEPTATION}}

*Pièce jointe, acceptée avec le présent avenant : texte intégral du contrat version 2.11 (empreinte
\`{{CONTRAT_JOINT_SHA256}}\`), annexes comprises.*
`;

/** Les valeurs d'un avenant n° 2 : celles de l'avenant n° 1, sauf l'empreinte du contrat joint. */
export type ValeursAvenant2_11 = Omit<ValeursAvenant2_8, "contrat2_8Sha256"> & {
  contrat2_11Sha256: string;
};

/** Remplit le modèle pour UN apporteur (même contrôle qu'à l'avenant n° 1 : un champ resté vide lève). */
export function remplirTexteAvenant2_11(
  valeurs: ValeursAvenant2_11,
  modele: string = TEXTE_AVENANT_2_11,
): string {
  const { contrat2_11Sha256, ...reste } = valeurs;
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
