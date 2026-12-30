/**
 * Espace client entreprise : ce que l'on dit aux STAGIAIRES (RGPD, art. 13 et 14 ; ADR 0086, Q1).
 *
 * UN SEUL module pour les trois supports : politique de confidentialité, livret d'accueil, convocation.
 *
 * Chaque phrase est prouvée par le code :
 *   · visible : `espace-client/pieces-visibles.ts` (liste blanche des pièces, droits par rôle),
 *     `perimetre-espace-client.ts` (quelles inscriptions) et `agregats.ts` (seuil de cinq personnes) ;
 *   · jamais montré : tout type de pièce absent de cette liste blanche.
 * Gardé par `src/server/qualiopi/documents/__tests__/information-espace-client.spec.tsx` : si la liste
 * blanche s'élargit, ce test rougit, et ce texte doit être revu AVANT.
 *
 * « Si votre employeur… » : rien n'est dit à une personne dont l'employeur n'a rien commandé. Pas de
 * portabilité : la base légale est l'intérêt légitime (RGPD, art. 20 : contrat ou consentement seulement). « Peut » :
 * l'accès s'ouvre entreprise par entreprise. Ne pas écrire que l'accès est ouvert.
 *
 * ⚠️ La convocation est un gabarit versionné : changer `ESPACE_CLIENT_CONVOCATION` change son texte
 * rendu. Il faut alors archiver la version courante, avec la phrase figée dans l'archive.
 */

/** Livret d'accueil, section « Protection de vos données personnelles ». */
export const ESPACE_CLIENT_LIVRET: readonly string[] = [
  "Si votre employeur a commandé cette formation, il peut consulter en ligne, dans un espace client qui lui est réservé, des documents qui portent votre nom : la convention de formation, les factures et le document qui établit la réalisation de la formation, avec la durée que vous avez suivie. Il peut aussi y voir le taux de présence moyen et la note moyenne de satisfaction du groupe, seulement à partir de cinq personnes.",
  "Cet espace ne lui montre ni vos réponses aux questionnaires, ni vos résultats d'évaluation, ni vos besoins d'adaptation liés à un handicap, ni vos réclamations. Le détail figure dans la politique de confidentialité publiée sur notre site.",
];

/** Convocation : une phrase, et le renvoi au livret. */
export const ESPACE_CLIENT_CONVOCATION =
  "Si votre employeur a commandé cette formation, il peut consulter en ligne des documents qui portent votre nom, comme le certificat de réalisation, mais pas vos réponses aux questionnaires. Le détail est dans le livret d'accueil, rubrique « Protection de vos données personnelles ».";

/** Politique de confidentialité. `ancre` est un identifiant STABLE, commun au français et à l'anglais. */
export const ESPACE_CLIENT_POLITIQUE = {
  ancre: "stagiaires-espace-client",
  fr: {
    titre: "Stagiaires en formation et espace client de leur employeur",
    corps:
      "Si votre employeur a commandé la formation que vous suivez, il peut disposer d'un espace client en ligne. L'accès est ouvert entreprise par entreprise. Si vous financez vous-même votre place dans une session commandée par votre employeur, votre nom peut figurer dans la convention et les factures de cette session. Votre nom, votre prénom et votre fonction nous sont communiqués par votre employeur ou par vous-même. Ce que votre employeur peut y voir de vous : votre nom et votre prénom, dans les documents de la formation (convention, factures, certificat de réalisation) ; votre fonction, si elle nous est connue, dans la convention et le certificat de réalisation ; l'intitulé, les dates et la durée de formation que vous avez suivie, dans le certificat de réalisation. Il peut aussi voir, pour l'ensemble de ses salariés formés à une même session, leur nombre et, seulement à partir de cinq personnes, un taux de présence moyen et une note moyenne de satisfaction. Ce que cet espace ne lui montre pas : vos réponses aux questionnaires, vos résultats d'évaluation, vos besoins d'adaptation liés à un handicap et vos réclamations. Finalité : permettre à l'entreprise de retrouver les documents et le suivi de la formation qu'elle a commandée. Base légale : notre intérêt légitime (RGPD art. 6.1.f) au suivi de la relation avec l'entreprise cliente. Destinataires : l'équipe d'Axion-IA et les personnes qui ont un accès à l'espace de votre employeur, chacune selon son rôle. Conservation : celle des données clients, indiquée à la rubrique « Durée de conservation ». Vous disposez des droits d'accès, de rectification, d'effacement et de limitation, et du droit de vous opposer à ce traitement : écrivez à l'adresse indiquée à la rubrique « Vos droits ». Vous pouvez aussi introduire une réclamation auprès de la CNIL.",
  },
  en: {
    titre: "Trainees and their employer's client area",
    corps:
      "If your employer ordered the training you attend, it may have an online client area. Access is opened company by company. If you pay yourself for your place in a session ordered by your employer, your name may appear in the agreement and the invoices of that session. Your last name, first name and job title are given to us by your employer or by you. What your employer may see about you there: your last name and first name, in the training documents (agreement, invoices, certificate of completion); your job title, if we know it, in the agreement and the certificate of completion; the title, the dates and the duration of the training you attended, in the certificate of completion. It may also see, for all of its employees trained in the same session, their number and, only from five people onwards, an average attendance rate and an average satisfaction score. What this area does not show it: your answers to questionnaires, your assessment results, your adaptation needs related to a disability and your complaints. Purpose: allowing the company to find the documents and the follow-up of the training it ordered. Legal basis: our legitimate interest (GDPR art. 6.1.f) in following the relationship with the client company. Recipients: the Axion-IA team and the people who have access to your employer's area, each according to their role. Retention: that of client data, stated in the « Retention period » section. You have the rights of access, rectification, erasure and restriction, and the right to object to this processing: write to the address given in the « Your rights » section. You may also lodge a complaint with the CNIL.",
  },
} as const;

/**
 * Politique de confidentialité : les personnes qui ont UN ACCÈS à l'espace (Responsable, Facturation,
 * Formation-RH, Lecteur). Preuves : `espace-client/acces/journal.ts` (journal sans adresse IP),
 * `acces/http.ts` (adresse IP : limite des demandes, 15 minutes au plus), `acces/session.ts` (dernière activité),
 * `espace-client/pieces/servir.ts` (pièce ouverte), `espace-client/lecture/personnes.ts` (ce que voit un
 * Responsable : l'adresse invitée tient lieu de nom avant la première connexion), `acces/console.ts`
 * (journal lu par l'équipe). Aucune purge : la durée ne chiffre rien.
 */
export const ACCES_ESPACE_CLIENT_POLITIQUE = {
  ancre: "acces-espace-client",
  fr: {
    titre: "Personnes qui ont un accès à l'espace client de leur entreprise",
    corps:
      "Votre entreprise ou Axion-IA peut vous ouvrir un accès à son espace client. Vos nom, prénom et adresse e-mail nous sont donnés par vous-même ou par votre entreprise, par exemple à la commande ou par un responsable de l'espace qui vous invite. La personne qui vous invite choisit votre rôle. Nous enregistrons aussi la personne qui vous a invité, les dates d'invitation, de demande de lien, de connexion, de dernière activité et de retrait, les changements de rôle ou d'adresse e-mail, et les documents que vous ouvrez. Nous n'enregistrons pas votre adresse IP dans ce journal. Elle sert seulement, pendant un court moment, à limiter le nombre de demandes. But : donner à l'entreprise l'accès à ses documents, et protéger cet accès. Base légale : notre intérêt légitime (RGPD, art. 6.1.f). Les responsables de l'espace voient votre nom (ou, tant que vous ne vous êtes pas connecté, l'adresse e-mail invitée), votre rôle et la date de votre dernière connexion, jamais les documents que vous ouvrez. L'équipe d'Axion-IA voit le journal. Conservation : le temps de votre accès, puis le temps nécessaire pour prouver qui avait accès. Vous pouvez demander l'accès, la rectification, l'effacement ou la limitation, ou vous opposer : contact@axion-ia.com. Vous pouvez aussi saisir la CNIL.",
  },
  en: {
    titre: "People with access to their company's client area",
    corps:
      "Your company or Axion-IA may give you access to its client area. Your last name, first name and email address are given to us by you or by your company, for example when ordering or by a manager of the area who invites you. The person who invites you chooses your role. We also record the person who invited you, the dates of invitation, link request, sign-in, last activity and removal, changes of role or email address, and the documents you open. We do not record your IP address in this log. It is only used, for a short time, to limit the number of requests. Purpose: giving the company access to its documents, and protecting that access. Legal basis: our legitimate interest (GDPR art. 6.1.f). The managers of the area see your name (or, until you have signed in, the invited email address), your role and the date of your last sign-in, never the documents you open. The Axion-IA team sees the log. Retention: as long as you have access, then as long as needed to prove who had access. You may request access, rectification, erasure or restriction, or object: contact@axion-ia.com. You may also lodge a complaint with the CNIL.",
  },
} as const;
