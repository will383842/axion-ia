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
- Vous ne déclarez ni votre propre société ni votre employeur.
- La Société vous met à disposition, si vous le souhaitez, un lien de réservation personnel et des modèles de
  message : leur usage est libre et sans conséquence.
- Votre espace indique le nombre de jours restants ; un message d'information vous est adressé à 10 jours du
  terme, sans instruction ni relance.
- Les messages adressés aux personnes que vous déclarez partent au rythme de 10 par jour et par apporteur
  au plus.
- Les données des personnes que vous présentez sont conservées trois ans à compter de leur réception ou du dernier contact venu de la personne, puis mises à l'écart (article 7.2).
- Quand une entreprise écrit depuis votre page, la Société vous propose de prendre sa demande : c'est une offre de priorité, sans obligation de la prendre ni de contacter l'entreprise (article 7).
- Que vous acceptiez l'avenant ou non, l'article 12.1 bis du Contrat vous protège, par un engagement unilatéral de la Société (article 8).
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

### Article 7 — Offre de priorité sur les demandes reçues

**P.1 Objet et nature.** Quand une entreprise écrit à la Société depuis votre page, la Société vous propose de prendre cette demande, sauf dans les cas des articles P.10, P.12 et P.13 : c'est une **offre de priorité**. Prendre la demande est une décision commerciale libre, pas une tâche. Vous ne devenez ni mandataire ni représentant de la Société. Vous ne présentez ni ne chiffrez aucune offre, vous ne proposez aucun rendez-vous autre que celui pris directement avec la Société, et vous ne concluez rien (articles 1.2 et 8.3 du Contrat). La qualification de la demande, la présentation de l'offre et la proposition commerciale sont faites par la Société seule. Que vous acceptiez l'offre ou non, la Société répond elle-même à l'entreprise et traite sa demande.

**P.2 Durée de l'offre.** L'offre reste ouverte, heure de Paris :
- si la demande est reçue un jour ouvré de la Société, à partir de 9 h 00 et avant 16 h 00 : jusqu'à **18 h 00 le jour même** ;
- si elle est reçue un jour ouvré avant 9 h 00 : jusqu'à **11 h 00 le jour même** ;
- sinon : jusqu'à **11 h 00 le premier jour ouvré suivant**.

Les jours ouvrés vont du lundi au vendredi, hors jours fériés légaux de France métropolitaine (les fériés propres à l'Alsace-Moselle et à l'outre-mer ne sont pas comptés). L'heure de réception est celle du serveur de la Société ; comme à l'article 3.5, elle fait foi jusqu'à preuve contraire. Cette durée est celle de l'offre : elle ne fixe ni votre horaire ni votre disponibilité. L'heure de fin est écrite dans l'e-mail d'offre et dans votre espace.

**P.3 Acceptation.** Vous acceptez l'offre, si vous le souhaitez, en cliquant sur « Je prends cette demande » dans votre espace. **L'acceptation vaut déclaration au sens de l'article 3.2 du Contrat** : vous n'avez pas à remplir le formulaire, ni à indiquer le nom ou la fonction d'une personne, ni la date d'un contact. Avec celles des articles P.4 (rendez-vous pris avant l'acceptation) et P.8 (rang après une panne), ce sont les seules dérogations de cet avenant aux articles 3.2, 3.4 bis (deuxième alinéa : l'acceptation tient lieu du nouveau contact daté) et 3.5 ; elles ne valent que pour les demandes offertes selon P.1.
L'acceptation ne dit rien sur ce que vous avez fait ou allez faire. **Vous n'êtes jamais obligé d'appeler, de rappeler ni de contacter l'entreprise**, ni de le faire à une heure donnée. La Société ne vous demande aucun compte rendu (article 2.3). **Pour l'application des articles 3.7 et 7.2 du Contrat, la demande que l'entreprise a adressée depuis votre page vaut échange entre elle et vous : votre acceptation est sincère au sens du premier alinéa de l'article 3.7 même si vous ne l'avez pas contactée, et ne constitue jamais une déclaration fabriquée ou automatisée. L'indication de l'entreprise selon laquelle elle n'a eu aucun échange avec vous n'éteint ni la réservation provisoire ni l'attribution définitive qui en résulte (deuxième alinéa de l'article 3.7) et ne peut fonder ni une suspension (article 3.7), ni une résiliation pour faute (article 11.2).** L'information de l'entreprise sur ses données lui est donnée lors de sa demande, par la notice de la page ; les deuxième, troisième et quatrième phrases du premier alinéa de l'article 7.2 (information au titre de l'article 14 du règlement, apporteur désigné par ses prénom et nom) ne s'appliquent pas à ces demandes ; ses première et dernière phrases s'appliquent sans changement.

**P.4 Réservation.** L'acceptation fait naître une réservation provisoire, à la date et à l'heure de l'acceptation, **dans les conditions de l'article 3.2 de la version du Contrat que vous avez signée**. Sa validation, l'attribution définitive et leurs durées suivent les articles 3.2 et 3.4 de cette version, sans changement : cet avenant ne recopie aucune durée, pour qu'un seul texte les fixe. *(À titre d'illustration seulement : si le Contrat prévoit 60 jours, le jour de l'acceptation comptant pour le premier, une acceptation du 16/12/2026 réserve l'entreprise jusqu'au 13/02/2027 à minuit, heure de Paris.)*
Un rendez-vous pris avec la Société ou une commande signée **entre la réception de la demande et votre acceptation** compte pour vous, par exception à la règle de l'article 3.2 qui écarte les rendez-vous antérieurs à la déclaration.

**P.5 Pendant l'offre.** Tant que l'offre est ouverte, la Société ne propose pas la demande à un autre apporteur et ne la prend pas en charge pour elle-même. Cette priorité ne vous réserve pas l'entreprise : si un autre apporteur la déclare par son formulaire pendant l'offre, l'article 3.5 s'applique à tous (le plus ancien horodatage l'emporte) et la Société ne dit jamais qui occupe l'entreprise.

**P.6 Offre non acceptée.** Si vous n'acceptez pas l'offre à son terme, elle devient **caduque** et la Société prend la demande en charge elle-même, au sens de l'article 3.5, à compter de l'heure de fin de l'offre. Ce n'est ni un manquement ni une sanction. Cette prise en charge suit la règle commune de l'article 3.5, pour la durée que cet article fixe : pendant ce temps, comme pour toute entreprise prise en charge par la Société, une déclaration de cette entreprise, par vous comme par tout autre apporteur, ne fait naître aucune réservation ; elle peut seulement être mise en attente dans les conditions de l'article 3.5. Aucune autre conséquence n'en découle pour vous : aucune interdiction ni aucun délai d'attente qui vous soit propre (article 3.4 bis), aucune perte sur vos autres réservations, attributions ou commissions (article 2.2). La Société ne tient ni compte, ni statistique, ni classement de vos acceptations ou de vos offres non acceptées ; ils ne peuvent fonder ni une suspension (article 3.7), ni une résiliation pour faute (article 11.2), ni une décision sur vos offres, vos commissions ou votre page. La demande caduque n'ouvre pour vous aucun droit à commission. À la fin de la prise en charge, l'entreprise redevient déclarable dans les conditions des articles 3.2 à 3.5. Si, à l'heure de fin de l'offre, l'article 3.5 interdit à la Société de prendre l'entreprise en charge (délais de trente et de quinze jours), elle répond à l'entreprise sans la prendre en charge, ce délai suit son cours, et la caducité n'a aucune autre conséquence pour vous.

**P.7 Message à l'entreprise.** Après votre acceptation, la Société écrit à l'entreprise que sa demande est traitée par la Société et qu'elle a aussi été transmise à votre prénom, en tant que collaborateur indépendant. **Elle ne lui demande de confirmer aucun échange avec vous et ne lui fait part d'aucune vérification vous concernant : la troisième phrase du deuxième alinéa de l'article 3.7 et la dernière phrase du premier alinéa de l'article 7.2 du Contrat s'appliquent sans aucune dérogation, y compris à ce message.** Si l'entreprise dit d'elle-même qu'elle n'a pas eu de contact avec vous, cela n'a aucune conséquence pour vous (article P.3).

**P.8 Panne ou retard de notre côté.** Si une panne du site, de votre espace ou des e-mails de la Société vous a empêché d'accepter l'offre, signalez-le en répondant à l'e-mail de fin d'offre dans les 7 jours. Si la panne est établie par les journaux de la Société ou par tout élément que vous apportez, vous avez **droit** à ce que l'offre soit rouverte pour sept jours : la prise en charge par la Société née de la caducité est effacée, votre acceptation prend rang, pour l'article 3.5, à l'heure de réception de la demande, et la réservation court pour sa durée entière à compter de votre acceptation. Si, entre-temps, un autre occupant a été enregistré (article 3.5), la Société vous l'écrit sans dire qui.

**P.9 Entreprise sans numéro SIREN ou cessée.** Si la demande ne permet pas d'identifier l'établissement (SIRET), la Société le recherche et vous en informe. Une fois l'établissement identifié, la réservation naît à la date et à l'heure de l'acceptation, quel que soit le temps pris par la Société pour l'identifier (article 2.8, troisième alinéa). Si l'entreprise est cessée, ou si l'établissement n'est pas identifié dans les trente jours de l'acceptation, aucune réservation ne naît (article 3.3 bis) et cela n'a aucune conséquence pour vous. Votre espace ne vous dit « réservée » que lorsqu'elle l'est.

**P.10 Entreprise déjà connue, refusée ou prise.** Si, à la réception, l'entreprise est déjà connue de la Société (article 3.3), relève d'un refus (article 3.3 bis), est déjà occupée (article 3.5), ou se trouve dans un délai de l'article 3.5 pendant lequel vous ne pourriez pas la déclarer (trente jours après la fin sans validation de la réservation d'un autre apporteur, quinze jours ouverts à un apporteur en attente au premier rang), aucune offre ne vous est faite ; vous en êtes informé, sans savoir qui l'occupe, et cela n'a aucune conséquence pour vous.

**P.11 Plusieurs demandes, plusieurs apporteurs.** Plusieurs demandes de la même entreprise chez le même apporteur donnent **une seule offre et une seule réservation** : une nouvelle demande ne prolonge rien et ne crée jamais de conséquence contre vous. Entre deux apporteurs, l'article 3.5 s'applique : le plus ancien horodatage l'emporte ; en cas d'égalité exacte, la Société traite elle-même l'entreprise, sans conséquence pour personne.

**P.12 Pause et rappel.** Vous pouvez à tout moment, sans donner de date ni de motif, **mettre en pause ou reprendre** les offres par un interrupteur de votre espace. Pendant la pause, les demandes sont prises en charge par la Société dans les conditions de l'article P.6, sans aucune autre conséquence pour vous. Un rappel avant la fin d'une offre peut vous être envoyé seulement si vous l'activez ; il est désactivé par défaut et vous pouvez l'éteindre quand vous voulez. L'absence de rappel ne change ni la durée de l'offre ni vos droits. Vous n'avez jamais à déclarer vos absences ni leurs dates.

**P.13 Préavis, suspension, fin du Contrat.** Pendant le préavis, cet article continue de s'appliquer (article 11.1 bis). Pendant une suspension (article 3.7), aucune offre ne vous est faite, sans conséquence contre vous. Si votre page est retirée, plus aucune demande ne vous est offerte. À la fin du Contrat, quelle qu'en soit la cause, y compris le décès, la cessation d'activité ou la radiation (article 12.5), les offres ouvertes tombent sans aucune conséquence, les réservations et attributions suivent l'article 12.1 (et l'article 12.1 bis ci-dessous), et les commissions acquises sont versées dans les conditions des articles 12.3 et 12.5, aux ayants droit si nécessaire.

**P.14 Contestation.** Vous pouvez contester par écrit une offre devenue caduque, une réservation ou une commission. La Société répond de façon motivée dans les 30 jours et vous communique l'extrait du registre : heure de réception, heure de fin de l'offre, heure de votre acceptation. Une contestation de commission suit les articles 5.5 et 5.6 ; un litige suit l'article 14.

**P.15 Entrée en vigueur, ancienne version, refus.** Cet article s'applique aux demandes reçues à partir du jour où la Société vous notifie avoir enregistré votre acceptation de l'avenant (comme à l'article 13.5). Pour ces demandes, il remplace l'avenant « Demandes reçues par votre page » en version 1, y compris son délai de dix jours. Les demandes reçues avant gardent les règles que vous aviez acceptées. **Si vous refusez l'avenant, ou si vous ne répondez pas, rien ne change pour vous (article 13.3) : si vous l'aviez acceptée, la version 1 et ses dix jours continuent de s'appliquer**, sans aucune autre conséquence. La Société peut, par écrit et avec un préavis de trente jours, cesser d'appliquer cet article aux nouvelles demandes, à l'égard de tous les apporteurs en même temps et jamais d'un seul ; les demandes déjà reçues suivent leur cours, et les nouvelles suivent la version 1 si vous l'aviez acceptée.

**P.16 Acceptation de l'avenant.** Elle est réglée par l'article 5 du présent avenant ; il n'y a pas de date limite, et refuser ou ne pas répondre n'est pas une faute.

**P.17 Données.** À l'article 7.2 (deuxième alinéa), la durée « sans échéance » est remplacée par : trois ans à compter de la réception des données ou du dernier contact venu de la personne ; ensuite, ou plus tôt à sa demande, les données sont mises à l'écart (retirées des outils de prospection, conservées seulement pour la preuve des commissions, cinq ans au plus après la fin du Contrat). La notice de confidentialité publiée est mise à jour dans ce sens. Les articles 3.7, 7.2 et 7.5 ne sont pas modifiés autrement que par les articles P.3, P.7, P.18 et le présent article.

**P.18 Données des entreprises qui écrivent depuis votre page.** (a) L'article 7.5 du Contrat n'est pas modifié : pour les coordonnées d'une entreprise qui a écrit depuis votre page, comme pour celles des personnes que vous présentez, la Société et vous êtes chacun **responsable distinct** de vos propres traitements ; il n'y a ni accord au sens de l'article 26 du règlement (UE) 2016/679 ni sous-traitance au sens de l'article 28. La Société donne à l'entreprise l'information complète lors de sa demande et traite les demandes d'exercice des droits sur les données qu'elle détient.
(b) L'offre ne vous indique que le nom, l'activité et la ville de l'entreprise et l'objet de sa demande ; les coordonnées de la personne vous sont données après votre acceptation.
(c) Vous effacez ces coordonnées dès que vous n'en avez plus besoin, et au plus tard à la fin de la réservation sans validation ou à la fin du Contrat.
(d) Vous ne téléphonez à la personne que si elle a accepté d'être rappelée lors de sa demande, ce que l'offre vous indique ; si elle agit à titre personnel, seulement aux jours et heures permis par la loi. Ce sont des obligations légales que vous respectez dans votre propre activité : elles ne valent ni instruction ni contrôle de votre organisation.

---

### Article 8 — Article 12.1 bis du Contrat (nouveau) : résiliation par la Société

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
