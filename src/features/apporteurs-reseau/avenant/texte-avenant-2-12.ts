/**
 * Avenant n° 3 (lot L42) — mise à jour du paragraphe « Garantie » : contrat d'apporteur d'affaires version 2.12.
 *
 * Avenant : texte validé le 26/12/2026 ; toute modification exige une nouvelle version. Son empreinte est figée
 * par test (`__tests__/texte-avenant-2-12.spec.ts`). Aucun envoi tant que `APPORTEURS_CONTRAT_2_12` est éteint.
 *
 * Le bloc « Entre / et / liés par » est celui de `TEXTE_AVENANT_2_11`, mot pour mot, sauf l'adresse, ici sans
 * complément (verrouillé par test). Le
 * montant « 10 000 € » est écrit en dur (le texte accepté ne doit pas bouger tout seul) ; un test le compare à
 * `SEUIL_REMBOURSEMENT_EUR`. Module PUR : aucun Prisma.
 */
import { createHash } from "node:crypto";

import {
  CONTRAT_V2_12_MARKDOWN,
  CONTRAT_VERSION_2_12,
  PARAGRAPHE_GARANTIE_2_12,
} from "../contrat-v2-12";
import { remplirTexteAvenant2_8, type ValeursAvenant2_8 } from "./texte-avenant-2-8";

/** Version que l'avenant n° 3 met en place. */
export const VERSION_AVENANT_CIBLE_2_12 = CONTRAT_VERSION_2_12;

export const TEXTE_AVENANT_2_12 = `# Avenant n° 3 — mise à jour du paragraphe « Garantie » (contrat version 2.12)

---

**Entre :**

**AXION IA SAS**, société par actions simplifiée au capital de 1 000 €, SIREN 108 018 631, dont le siège est
11 avenue Paul Verlaine, 38100 Grenoble, représentée par M. Williams Jullin, Président,
ci-après « **la Société** »,

**et :**

**{{APPORTEUR_PARTIE}}**, {{APPORTEUR_STATUT}}, SIREN {{APPORTEUR_SIREN}}, {{APPORTEUR_ETABLISSEMENT}}{{APPORTEUR_REPRESENTANT}},
ci-après « **l'Apporteur** »,

liés par un **contrat d'apporteur d'affaires en version {{VERSION_SIGNEE}}**, conclu le {{DATE_CONTRESIGNATURE}}
(empreinte du texte signé : \`{{CONTRAT_SIGNE_SHA256}}\`), ci-après « **le Contrat** ».

---

### Préambule

Votre contrat cite une ancienne règle de remboursement de la Journée IA. Cette règle a changé pour les clients. La Société vous propose de mettre votre contrat à jour. Vous êtes **libre d'accepter ou de refuser** (article 13 du Contrat). Le numéro 3 est celui de la série de la Société : vous pouvez ne pas avoir reçu les avenants précédents. Le présent avenant est réservé aux apporteurs liés par la version 2.11.

---

### Article 1 — Objet

À compter de la date d'effet, le paragraphe « Garantie » de l'annexe 1 (A1.1) est remplacé par le texte suivant :

> ${PARAGRAPHE_GARANTIE_2_12}

La version 2.12 jointe est le texte de la version 2.11 avec ce seul paragraphe modifié.

---

### Article 2 — Ce qui change (résumé)

- **Avant**, votre contrat disait : le client peut être remboursé si les gains identifiés dans son rapport n'atteignent pas 3 fois le prix HT de la journée, soit 4 470 € HT au prix de 1 490 € HT.
- **Aujourd'hui**, selon les conditions générales de vente en vigueur à la date de cette proposition, ce montant est de 10 000 € HT par an.
- Votre contrat ne recopie plus ce montant ni les délais : il renvoie à l'article 47.10.
- **À savoir (peut vous être moins favorable)** : ce montant est plus élevé qu'avant. Des remboursements peuvent donc être plus fréquents. Si une Journée IA est remboursée, la commission correspondante est reprise, comme le prévoit déjà l'article 4.5.

---

### Article 3 — Ce qui ne change pas

Le montant des commissions, les prix de référence, l'article 4.5, les durées de réservation et d'attribution ne changent pas. Vos déclarations, réservations, attributions et commissions en cours continuent sous les mêmes règles : l'article 13.5 n'y change rien. Votre choix sur l'article 22 ter, votre acceptation de l'article 14 et les avenants relatifs à votre page restent tels quels.

---

### Article 4 — Date d'effet

Le présent avenant prend effet le jour où la Société vous notifie, par e-mail, avoir enregistré votre acceptation. Il n'a pas d'effet rétroactif.

---

### Article 5 — Acceptation et preuve

Vous lisez le présent avenant et la version 2.12, puis vous cochez deux cases :

1. « J'ai lu le résumé des changements, y compris ce qui peut m'être moins favorable » ;
2. « J'accepte l'avenant n° 3 et la version 2.12 du contrat, annexes comprises ».

Sont enregistrés dans un fichier de preuve : la date et l'heure, l'empreinte numérique du texte accepté (avenant
et version 2.12), l'adresse IP sous forme hachée, le navigateur et les cases cochées. Le texte accepté est figé.

---

### Article 6 — Votre droit de refuser

Il n'y a pas de date limite. Refuser, ou ne pas répondre, n'est pas une faute et n'a aucune conséquence par lui-même (article 13.3) : votre version actuelle continue de s'appliquer.

---

**Pour la Société** — M. Williams Jullin, Président

**L'Apporteur** — {{APPORTEUR_SIGNATAIRE}}, acceptation électronique du {{DATE_ACCEPTATION}}

*Pièce jointe, acceptée avec le présent avenant : texte intégral du contrat version 2.12 (empreinte
\`{{CONTRAT_JOINT_SHA256}}\`), annexes comprises.*
`;

/** Les deux cases de l'article 5, obligatoires. Chaque libellé figure mot pour mot dans `TEXTE_AVENANT_2_12`. */
export const CASES_AVENANT_2_12: readonly {
  readonly cle: string;
  readonly libelle: string;
  readonly obligatoire: boolean;
}[] = [
  {
    cle: "resume_lu",
    libelle: "J'ai lu le résumé des changements, y compris ce qui peut m'être moins favorable",
    obligatoire: true,
  },
  {
    cle: "avenant_accepte",
    libelle: "J'accepte l'avenant n° 3 et la version 2.12 du contrat, annexes comprises",
    obligatoire: true,
  },
];

/** Versions EN VIGUEUR auxquelles l'avenant n° 3 peut être proposé. */
export const VERSIONS_SIGNEES_AVENANT_2_12: readonly string[] = ["2.11"];

/** Les valeurs d'un avenant n° 3 : celles de l'avenant n° 1, sauf l'empreinte du contrat joint. */
export type ValeursAvenant2_12 = Omit<ValeursAvenant2_8, "contrat2_8Sha256"> & {
  contrat2_12Sha256: string;
};

/** Remplit le modèle pour UN apporteur (un champ resté vide lève). */
export function remplirTexteAvenant2_12(
  valeurs: ValeursAvenant2_12,
  modele: string = TEXTE_AVENANT_2_12,
): string {
  const { contrat2_12Sha256, ...reste } = valeurs;
  if (!VERSIONS_SIGNEES_AVENANT_2_12.includes(reste.versionSignee))
    throw new Error("Avenant n° 3 réservé aux contrats en version 2.11");
  if (typeof contrat2_12Sha256 !== "string" || contrat2_12Sha256.length === 0)
    throw new Error("Champ d'avenant vide : CONTRAT_JOINT_SHA256");
  return remplirTexteAvenant2_8(
    { ...reste, contrat2_8Sha256: contrat2_12Sha256 },
    modele.replace("{{CONTRAT_JOINT_SHA256}}", "{{CONTRAT_2_8_SHA256}}"),
  );
}

function sha256(texte: string): string {
  return createHash("sha256").update(texte, "utf8").digest("hex");
}

export const TEXTE_AVENANT_2_12_SHA256 = sha256(TEXTE_AVENANT_2_12);
/** Empreinte du contrat 2.12 joint (non remplie), calculée ; figée par test depuis la validation du 26/12/2026. */
export const TEXTE_CONTRAT_2_12_SHA256 = sha256(CONTRAT_V2_12_MARKDOWN);
