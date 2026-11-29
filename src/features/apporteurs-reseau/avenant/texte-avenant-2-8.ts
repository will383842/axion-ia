/**
 * Avenant 2.8 (lot S3) — le MODÈLE du texte, repris mot pour mot du texte validé
 * (`apporteurs/AVENANT-2-8/AVENANT.md`, branche `docs/avenant-apporteurs-2-8`, PR n° 60).
 *
 * Les notes de tête du fichier validé (« PROJET À RELIRE… ») ne font pas partie du texte.
 * Les `{{…}}` sont remplis pour chaque apporteur par `remplirTexteAvenant2_8`, et le passage
 * `[[SI VERSION_SIGNEE ≤ 2.5 :]] … [[FIN SI]]` n'est rendu que pour un signataire en 2.5 ou
 * antérieur (une nouvelle déclaration ne couvre alors que l'établissement déclaré).
 *
 * ⚠️ Module PUR : aucune base, aucun `server-only`.
 */

/** Le modèle NON REMPLI : mêmes mots, mêmes retours à la ligne que le texte validé. */
export const TEXTE_AVENANT_2_8 = `# Avenant n° 1 — passage au contrat d'apporteur d'affaires version 2.8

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

La Société a publié le 26 novembre 2026 une nouvelle version de son contrat d'apporteur d'affaires, la
**version 2.8**. Elle propose à l'Apporteur de l'adopter, pour que les mêmes règles s'appliquent à tous les
apporteurs.

Conformément à l'article 13 du Contrat, cette proposition est faite par un avenant que l'Apporteur est
**libre d'accepter ou de refuser**. Le présent avenant dit en clair ce qui change, **en signalant ce qui lui
est moins favorable**. Le texte intégral de la version 2.8, avec ses annexes 1 (grille de commissions,
version 3), 1 bis (fiche des commissions) et 2 (mandat de facturation), est joint au présent avenant et
signé avec lui. **En cas de différence entre le résumé ci-dessous et le texte joint, le texte joint
s'applique.**

---

### Article 1 — Objet

À compter de la date d'effet (article 6), le texte du Contrat est **remplacé pour l'avenir** par celui de la
version 2.8 joint, sous les seules réserves des articles 3 et 4 du présent avenant.

Le Contrat reste **le même contrat** : sa date de conclusion, la numérotation des autofactures, le mandat de
facturation, le lien de parrainage éventuel, les coordonnées bancaires et le régime de TVA déclarés ne
changent pas.

---

### Article 2 — Ce qui change pour l'Apporteur (résumé)

**2.1 — Comment une entreprise devient la vôtre (articles 3.2 à 3.5).**
- Une entreprise que vous déclarez vous est **réservée 60 jours** (jusqu'à minuit, heure de Paris, le jour de
  la déclaration comptant pour le premier).
- Elle devient **la vôtre pour 6 mois** au **premier rendez-vous qui a eu lieu** avec la Société (visio,
  téléphone ou en personne), **à condition qu'il ait été pris pendant ces 60 jours**. Un rendez-vous annulé
  par la Société compte comme tenu.
- Une **commande signée** pendant ces 60 jours la rend aussi la vôtre, et elle est commissionnée.
- Les **6 mois partent du rendez-vous** (ou de la commande), et non plus de la déclaration ; ils sont
  prolongés de 3 mois une fois si une affaire est en cours.
- Sans rendez-vous pris ni commande dans les 60 jours, la réservation **s'arrête toute seule**. Ce n'est
  jamais une faute. Pendant les 30 jours qui suivent, personne d'autre ne peut déclarer cette entreprise et la
  Société ne la démarche pas. Vous pouvez la déclarer à nouveau après un nouveau contact, **sans limite**.
- ⚠️ **Moins favorable :** le silence de l'entreprise **ne vaut plus confirmation**. Dans votre version
  actuelle, l'entreprise devenait la vôtre si elle ne disait rien pendant 30 jours après le premier message
  de la Société ; ce n'est plus le cas.
- La Société **ne demande jamais** à l'entreprise de confirmer qu'elle vous connaît.
[[SI VERSION_SIGNEE ≤ 2.5 :]] - ⚠️ **Moins favorable :** une nouvelle déclaration ne couvre que
  **l'établissement déclaré** (son SIRET), et non plus toute l'entreprise. L'extension à toute l'entreprise
  reste possible, sur votre demande, si la Société l'accepte (article 3.1). [[FIN SI]]

**2.2 — Ce que vous touchez (annexe 1, version 3).**

| Prestation vendue | Votre version actuelle | Version 2.8 |
| --- | --- | --- |
| Journée IA (1 490 € HT) | montant publié par la Société à la date de la vente | **500 €**, écrits dans le contrat, réduits en proportion si le prix est remisé |
| Formation ½ jour / 1 jour / 2 jours | 250 € / 500 € / 1 000 € | **inchangé** |
| Formation de 3 jours ou plus | 500 € par journée | **1 000 €** au plus, après acceptation de l'avenant ⚠️ moins favorable |
| Audit vendu seul | 30 % | **inchangé** |
| Automatisations, intégrations, mises en service, ventes en une fois | 15 % | **15 %**, mais **rien sur les sommes mensuelles** (abonnement, maintenance, hébergement, licences) ⚠️ |
| Développement web | rien | **15 %** ✅ plus favorable |
| Accompagnement individuel, coaching | 30 % | **rien** ⚠️ moins favorable |
| Conférence | 500 € par conférence | **rien** ⚠️ moins favorable |
| Parrainage | 10 % des commissions du filleul pendant 6 mois, un niveau | **inchangé** |

Si un client qui a fait sa Journée IA commande dans les 60 jours et que la Société lui déduit les 1 490 €,
**vous gardez vos 500 € en entier** ; les 15 % de cette commande se calculent après la déduction
(article 4.1 ter).

**2.3 — Quand vous êtes payé (articles 4.2 à 4.5).**
- ✅ **Plus tôt :** la commission est due **dès que le client a tout payé** la part qui donne droit à commission,
  **même si le travail n'est pas terminé** (dans votre version actuelle, il fallait aussi que la prestation
  soit réalisée). Virement au plus tard **30 jours** après ce paiement.
- Elle est calculée **une seule fois**, sur le montant net hors taxes du devis signé.
- Un acompte seul ne donne rien ; si le client est remboursé (même partiellement, y compris une Journée IA
  remboursée au titre de la garantie), la commission est annulée ou réduite d'autant. Un bon d'achat offert au
  client ne vous retire rien.
- Les arrondis se font au centime le plus proche.

**2.4 — Autres changements.**
- Les **prix de référence** et les commissions ne pourront changer **que par un nouvel avenant que vous
  acceptez** (article 13.1).
- **Communication :** vous parlez de la Société si vous le voulez, comme vous le voulez ; la charte ne vise que
  l'usage du nom et du logo ; plus de demande de retrait « sous 48 heures » (article 22 bis).
- La résiliation se fait **par e-mail**, avec un préavis de 30 jours, le jour de l'envoi n'étant pas compté ;
  un rendez-vous tenu pendant le préavis compte (article 11).
- On ne vous demande **aucun résultat** : ni un nombre de rendez-vous, ni un rythme (article 2.2).

---

### Article 3 — Précision sur les formations de 3 jours ou plus

Par précision de l'annexe 1, A1.2, de la version 2.8, une formation d'une durée de **trois jours ou plus**
donne lieu à une commission forfaitaire de **1 000 € HT**, réduite au prorata en cas de remise selon
l'article 4.1 bis, le prix de référence étant le prix catalogue de la Société à la date de la présente version.

Cette précision ne vaut que pour les commandes régies par la version 2.8 (article 4) : une formation de trois
jours ou plus commandée par une entreprise déclarée **avant** la date d'effet reste commissionnée selon votre
version actuelle, soit **500 € par journée**.

---

### Article 4 — Ce que deviennent vos déclarations déjà faites (article 13.5)

**4.1** Les entreprises que vous avez déclarées **avant la date d'effet**, ainsi que les commandes et les
commissions qui s'y rattachent, **restent régies par votre version actuelle ({{VERSION_SIGNEE}}) jusqu'à leur
fin, grille de commissions comprise**. Une entreprise déjà **confirmée** à votre profit le reste, pour la durée
prévue par votre version actuelle.

**4.2 — Exception : les présentations encore en attente.** Une présentation qui, le jour où vous acceptez le
présent avenant, **n'est pas encore confirmée** passe à la règle du **premier rendez-vous tenu** (article 3.2
de la version 2.8). Vous disposez d'**au moins 30 jours à compter de ce jour** pour que ce rendez-vous soit pris
(et de 60 jours depuis votre déclaration, si c'est plus long). La commande signée par cette entreprise pendant
ce délai la valide aussi. Une présentation déjà confirmée n'est jamais concernée.
Il ne vous est pas adressé de message séparé à ce sujet : l'état de chacune de vos présentations figure dans
votre espace en ligne.

> *Exemple : vous avez déclaré une entreprise le 20 décembre et la Société ne l'a pas encore confirmée.
> Vous acceptez l'avenant le 5 janvier. Il faut alors qu'un rendez-vous soit pris avec la Société au plus
> tard le 17 février (60 jours depuis la déclaration, plus long que les 30 jours depuis le 5 janvier).*

**4.3** Une entreprise dont l'attribution née sous votre version actuelle a pris fin ne peut être déclarée à
nouveau que selon la version 2.8.

**4.4** Entre apporteurs, c'est toujours **la déclaration la plus ancienne qui l'emporte**, quelle que soit la
version du contrat de chacun.

**4.5** Le présent avenant **ne réduit aucune commission déjà acquise** et ne retire rien aux commandes déjà
signées.

---

### Article 5 — Ce qui ne change pas

Vous restez un **professionnel indépendant**, sans mandat, sans exclusivité, sans objectif et sans compte rendu.
Vous déclarez si vous le voulez et quand vous le voulez. Le mandat de facturation (autofactures établies par la
Société en votre nom), les règles de TVA, la confidentialité, les interdictions, la loi applicable et le
tribunal compétent sont inchangés. Toutes les stipulations du Contrat qui ne sont pas modifiées par la
version 2.8 continuent de s'appliquer telles quelles.

---

### Article 6 — Date d'effet

Le présent avenant prend effet **le jour où la Société vous notifie, par e-mail, avoir enregistré votre
acceptation** (article 13.5 de la version 2.8). Ce message indique la date d'effet. La version 2.8 s'applique
aux **déclarations enregistrées à compter de cette date** et, pour la grille de commissions, aux commandes
signées à compter de cette date par les entreprises ainsi déclarées.

---

### Article 7 — Acceptation électronique et preuve

L'avenant est accepté **en ligne**, depuis votre lien personnel, dans les mêmes conditions que le Contrat
(rubrique « Signature électronique et preuve ») : vous lisez le présent avenant et le texte intégral de la
version 2.8, puis vous cochez deux cases distinctes :

1. « J'ai lu le résumé des changements, y compris ce qui m'est moins favorable » ;
2. « J'accepte l'avenant n° 1 et la version 2.8 du contrat, annexes comprises ».

Sont enregistrés dans un fichier de preuve : la date et l'heure, l'empreinte numérique du texte accepté (avenant
et version 2.8), l'adresse IP sous forme hachée, le navigateur et les cases cochées. Le texte accepté est figé.
Un exemplaire de l'avenant, de la version 2.8 et du fichier de preuve vous est adressé par e-mail avec la
notification de l'article 6, et reste disponible dans votre espace (« Mes documents »).

---

### Article 8 — Votre droit de refuser

**8.1** Vous êtes **libre de ne pas accepter** le présent avenant. Il n'y a **pas de date limite**. Vous ne recevrez qu'**un seul rappel**, environ deux semaines après l'envoi.

**8.2** Refuser, ou ne pas répondre, **n'est pas une faute** et n'a **aucune conséquence** par lui-même
(article 13.3 du Contrat) : votre version actuelle **continue de s'appliquer à toutes vos déclarations,
anciennes et nouvelles**, grille de commissions comprise. Vous pouvez continuer à déclarer des entreprises
comme aujourd'hui, et vous gardez l'accès à votre espace.

**8.3** Si la Société décidait un jour de ne plus travailler aux anciennes
conditions, elle ne pourrait le faire que **par une résiliation avec un préavis de 30 jours** (article 11.1),
qui ne vous ferait perdre **aucune commission acquise ni aucune commission sur une commande déjà signée**.
La Société n'a pris aucune décision de ce type à la date du présent avenant.

**8.4** Vous pouvez aussi accepter plus tard : la date d'effet sera alors celle de votre acceptation enregistrée.

---

**Pour la Société** — M. Williams Jullin, Président

**L'Apporteur** — {{APPORTEUR_SIGNATAIRE}}, acceptation électronique du {{DATE_ACCEPTATION}}

*Pièces jointes, acceptées avec le présent avenant : texte intégral du contrat version 2.8 (empreinte
\`{{CONTRAT_2_8_SHA256}}\`), annexes 1, 1 bis et 2.*
`;

/** Les valeurs remplies pour un apporteur donné, au moment de produire son avenant. */
export interface ValeursAvenant2_8 {
  apporteurPartie: string;
  apporteurStatut: string;
  apporteurSiren: string;
  apporteurEtablissement: string;
  apporteurRepresentant: string;
  versionSignee: string;
  dateContresignature: string;
  contratSigneSha256: string;
  apporteurSignataire: string;
  dateAcceptation: string;
  contrat2_8Sha256: string;
}

/** Champs dont une valeur VIDE est admise : le texte se lit alors sans eux. */
const CHAMPS_FACULTATIFS: ReadonlySet<string> = new Set([
  "APPORTEUR_ETABLISSEMENT",
  "APPORTEUR_REPRESENTANT",
]);

const CHAMPS: Readonly<Record<string, keyof ValeursAvenant2_8>> = {
  APPORTEUR_PARTIE: "apporteurPartie",
  APPORTEUR_STATUT: "apporteurStatut",
  APPORTEUR_SIREN: "apporteurSiren",
  APPORTEUR_ETABLISSEMENT: "apporteurEtablissement",
  APPORTEUR_REPRESENTANT: "apporteurRepresentant",
  VERSION_SIGNEE: "versionSignee",
  DATE_CONTRESIGNATURE: "dateContresignature",
  CONTRAT_SIGNE_SHA256: "contratSigneSha256",
  APPORTEUR_SIGNATAIRE: "apporteurSignataire",
  DATE_ACCEPTATION: "dateAcceptation",
  CONTRAT_2_8_SHA256: "contrat2_8Sha256",
};

/** « 2.5 », « 2.5.0 » → true ; « 2.6 », « 2.10 » → false ; illisible → false. */
function versionAuPlus(version: string, max: string): boolean {
  const lire = (v: string): number[] | null => {
    if (!/^\d+(?:\.\d+)*$/.test(v)) return null;
    return v.split(".").map(Number);
  };
  const a = lire(version);
  const b = lire(max);
  if (!a || !b) return false;
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    if (x !== y) return x < y;
  }
  return true;
}

/**
 * Rend le passage `[[SI VERSION_SIGNEE ≤ 2.5 :]] … [[FIN SI]]` seulement pour un signataire en
 * 2.5 ou antérieur. Les marqueurs eux-mêmes ne figurent jamais dans le texte rendu.
 */
function appliquerConditionnel(texte: string, versionSignee: string): string {
  if (versionAuPlus(versionSignee, "2.5")) {
    return texte
      .replace(/\[\[SI VERSION_SIGNEE ≤ 2\.5 :\]\] /g, "")
      .replace(/ \[\[FIN SI\]\]/g, "");
  }
  return texte.replace(/\[\[SI VERSION_SIGNEE ≤ 2\.5 :\]\][\s\S]*? \[\[FIN SI\]\]\n?/g, "");
}

/**
 * Remplit le modèle pour UN apporteur. Lève si un `{{…}}` reste inconnu : mieux vaut ne rien
 * produire qu'un avenant où figure un champ technique.
 *
 * Deux champs acceptent une valeur vide, et seulement eux :
 * - `{{APPORTEUR_ETABLISSEMENT}}`, quand le dossier ne porte pas d'établissement distinct ;
 * - `{{APPORTEUR_REPRESENTANT}}`, car un entrepreneur individuel est partie au contrat en son
 *   nom propre, sans représentant (le texte se lit alors « … SIREN X, dont l'adresse est Y,
 *   ci-après »).
 * Tous les autres champs sont obligatoires : mieux vaut refuser que produire un texte troué.
 */
export function remplirTexteAvenant2_8(
  valeurs: ValeursAvenant2_8,
  modele: string = TEXTE_AVENANT_2_8,
): string {
  const conditionnel = appliquerConditionnel(modele, valeurs.versionSignee);
  const rempli = conditionnel.replace(/\{\{([A-Z0-9_]+)\}\}/g, (_marque, cle: string) => {
    const champ = CHAMPS[cle];
    if (!champ) throw new Error(`Champ d'avenant inconnu : ${cle}`);
    const valeur = valeurs[champ];
    if (typeof valeur !== "string" || (valeur.length === 0 && !CHAMPS_FACULTATIFS.has(cle))) {
      throw new Error(`Champ d'avenant vide : ${cle}`);
    }
    return valeur;
  });
  if (rempli.includes("{{") || rempli.includes("[[")) {
    throw new Error("Le texte de l'avenant garde un champ ou un passage non rempli.");
  }
  return rempli;
}
