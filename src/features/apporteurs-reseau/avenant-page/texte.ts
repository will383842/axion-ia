/**
 * Avenant « Demandes reçues par votre page » (E9a) — le MODÈLE du texte, repris mot pour mot du texte validé.
 *
 * Les `{{…}}` sont remplis pour chaque apporteur : les parties à la proposition (`remplirTexteAvenantPage`
 * sans date ni empreinte de clôture), la date d'acceptation et l'empreinte à l'acceptation
 * (`remplirAcceptationAvenantPage`). Un champ inconnu ou vide fait échouer le remplissage : mieux vaut ne
 * rien produire qu'un avenant où figure un champ technique.
 *
 * ⚠️ Module PUR : aucune base, aucun `server-only` (lu par le worker comme par la console).
 */

import { createHash } from "node:crypto";

/** Version rangée dans `team_page_avenants.version`. */
export const VERSION_AVENANT_PAGE = "demandes-page-v1";

/** Le modèle NON REMPLI : mêmes mots, mêmes retours à la ligne que le texte validé. */
export const TEXTE_AVENANT_PAGE_V1 = `# Avenant — « Demandes reçues par votre page »

**Entre :** AXION IA SAS, {{SOCIETE_IDENTITE}}, représentée par M. Williams Jullin, Président, ci-après « la Société »,
**et :** {{APPORTEUR_PARTIE}}, {{APPORTEUR_STATUT}}, SIREN {{APPORTEUR_SIREN}}, ci-après « l'Apporteur »,
liés par un contrat d'apporteur d'affaires en version {{VERSION_SIGNEE}}, conclu le {{DATE_CONTRESIGNATURE}} (empreinte du texte signé : \`{{CONTRAT_SIGNE_SHA256}}\`), ci-après « le Contrat ».

Conformément à l'article 13.1 du Contrat, cet avenant est proposé à l'Apporteur, **libre de l'accepter ou de le refuser**. Le refuser n'a aucune conséquence : votre page reste en ligne et le Contrat ne change pas.

### Article 1 — Demandes reçues par votre page
Par dérogation aux articles 3.2, 3.3 et 3.5, et à votre seul égard : lorsqu'une entreprise identifiée par son SIRET, ni connue, ni cliente, ni prise à cette date, écrit depuis votre page, la Société lui répond et vous transmet sa demande et ses coordonnées. Cette transmission n'est pas une déclaration et ne fait naître ni réservation, ni attribution, ni commission.

Pendant dix jours à compter de son envoi, le jour de l'envoi comptant pour le premier et le délai prenant fin le dixième jour à minuit, heure de Paris, sans pouvoir dépasser la fin du Contrat (article 12.1), la date de fin vous étant indiquée, ni les échanges de la Société avec l'entreprise, ni un devis qu'elle lui adresse, ni une prise en charge postérieurs à la transmission ne vous sont opposables.

Si, pendant ce délai, vous joignez un représentant de l'entreprise par téléphone, en visio ou en personne, et la déclarez avant la fin de ce délai, une visio avec la Société fixée à l'avance pendant ce délai et tenue après votre déclaration vaut rendez-vous pris pendant votre réservation provisoire. Une visio non fixée à l'avance, ou tenue avant votre déclaration, ne la valide pas. Le rappel de l'entreprise par la Société ne vaut jamais rendez-vous pour vous. Une commande signée avant votre déclaration n'est pas commissionnée ; une commande signée pendant votre réservation provisoire ou votre attribution est commissionnée dans les conditions des articles 4.2 et 4.4.

Ce délai ne joue pas à l'égard d'un autre apporteur. Une demande que vous avez rédigée vous-même, ou que vous avez demandé à l'entreprise d'envoyer depuis votre page alors que vous l'aviez déjà jointe, n'ouvre aucun délai : une entreprise déjà jointe se déclare directement. Faire connaître l'adresse de votre page n'est pas susciter une demande. Lorsque la Société constate un tel cas, elle vous en informe par écrit avec son motif ; vous pouvez le contester par écrit, et la Société y répond de façon motivée dans les trente jours. Répondre à l'entreprise et la relancer n'est pas un démarchage au sens de l'article 3.5. Au-delà de ce délai, les articles 3.2 à 3.5 s'appliquent seuls.

### Article 2 — Liberté de l'Apporteur
Vous n'êtes jamais tenu(e) de contacter ni de déclarer l'entreprise ; ne pas le faire n'est pas un manquement et n'emporte aucune conséquence (articles 2.2 et 2.7). Ces coordonnées ne servent qu'aux fins de votre contrat (article 7.7). Le premier message de la Société à l'entreprise après votre déclaration indique qu'elle a elle-même écrit depuis votre page et ne mentionne pas votre nom de famille (dérogation à l'article 7.2).

### Article 3 — Information (proposé)
La date de fin de chaque délai vous est indiquée dans l'e-mail qui vous transmet la demande et dans la rubrique « Demandes reçues par ma page » de votre espace. Aucun rappel ne vous est adressé.

### Article 4 — Transmission (proposé)
La Société peut, à tout moment, cesser de vous transmettre les demandes reçues par votre page ou retirer la page ; ce n'est ni un avertissement ni une mesure disciplinaire. Un délai déjà ouvert à la date de cette décision continue de courir. Il en va de même si vous retirez vous-même votre page. Pendant le préavis, la transmission continue (article 11.1 bis), sauf retrait de la page.

### Article 5 — Prise d'effet et durée (proposé)
Le présent avenant prend effet le jour de son acceptation, pour les demandes transmises à compter de cette date. Il prend fin avec le Contrat. Il ne modifie aucun autre article du Contrat.

### Article 6 — Consentement à l'image (proposé)
Le présent avenant est indépendant de l'accord de publication de votre page : il n'en est ni la condition ni la conséquence.

Fait en ligne. Acceptation par l'Apporteur le {{DATE_ACCEPTATION}} (empreinte du présent texte : \`{{TEXTE_SHA256}}\`).
`;

export function sha256Texte(texte: string): string {
  return createHash("sha256").update(texte, "utf8").digest("hex");
}

/** Ce qui est rempli à la PROPOSITION (les parties et le contrat signé). */
export interface PartiesAvenantPage {
  societeIdentite: string;
  apporteurPartie: string;
  apporteurStatut: string;
  apporteurSiren: string;
  versionSignee: string;
  dateContresignature: string;
  contratSigneSha256: string;
}

/** Ce qui est rempli à l'ACCEPTATION (la date du clic et l'empreinte du texte lu). */
export interface ClotureAvenantPage {
  dateAcceptation: string;
  texteSha256: string;
}

export type ValeursAvenantPage = PartiesAvenantPage & ClotureAvenantPage;

const CHAMPS: Readonly<Record<string, keyof ValeursAvenantPage>> = {
  SOCIETE_IDENTITE: "societeIdentite",
  APPORTEUR_PARTIE: "apporteurPartie",
  APPORTEUR_STATUT: "apporteurStatut",
  APPORTEUR_SIREN: "apporteurSiren",
  VERSION_SIGNEE: "versionSignee",
  DATE_CONTRESIGNATURE: "dateContresignature",
  CONTRAT_SIGNE_SHA256: "contratSigneSha256",
  DATE_ACCEPTATION: "dateAcceptation",
  TEXTE_SHA256: "texteSha256",
};

const CHAMPS_DE_CLOTURE: ReadonlySet<string> = new Set(["DATE_ACCEPTATION", "TEXTE_SHA256"]);

function remplir(
  modele: string,
  valeurs: Partial<ValeursAvenantPage>,
  cles: (cle: string) => boolean,
): string {
  return modele.replace(/\{\{([A-Z0-9_]+)\}\}/g, (marque, cle: string) => {
    const champ = CHAMPS[cle];
    if (!champ) throw new Error(`Champ d'avenant inconnu : ${cle}`);
    if (!cles(cle)) return marque;
    const valeur = valeurs[champ];
    if (typeof valeur !== "string" || valeur.length === 0) {
      throw new Error(`Champ d'avenant vide : ${cle}`);
    }
    // Une valeur ne peut pas réintroduire un champ : le texte rempli ne se re-remplit jamais.
    if (valeur.includes("{{")) throw new Error(`Champ d'avenant invalide : ${cle}`);
    return valeur;
  });
}

/**
 * Remplit les PARTIES (à la proposition) ; les deux champs de clôture (`{{DATE_ACCEPTATION}}`,
 * `{{TEXTE_SHA256}}`) restent en place jusqu'à l'acceptation. Passer aussi la clôture remplit tout.
 */
export function remplirTexteAvenantPage(
  valeurs: PartiesAvenantPage & Partial<ClotureAvenantPage>,
  modele: string = TEXTE_AVENANT_PAGE_V1,
): string {
  const avecCloture = valeurs.dateAcceptation !== undefined || valeurs.texteSha256 !== undefined;
  return remplir(modele, valeurs, (cle) => avecCloture || !CHAMPS_DE_CLOTURE.has(cle));
}

/** Remplit la clôture d'un texte dont les parties le sont déjà : date du clic et empreinte du texte lu. */
export function remplirAcceptationAvenantPage(texte: string, cloture: ClotureAvenantPage): string {
  const rempli = remplir(texte, cloture, (cle) => CHAMPS_DE_CLOTURE.has(cle));
  if (rempli.includes("{{")) throw new Error("Le texte de l'avenant garde un champ non rempli.");
  return rempli;
}

/** Le texte tel que la personne le LIT avant d'accepter : sans la ligne de clôture, qui se remplit au clic. */
export function texteLisibleAvenantPage(texte: string): string {
  return texte.replace(/\n*Fait en ligne\. Acceptation par l'Apporteur[^\n]*\s*$/, "").trimEnd();
}
