# Template DPO 03 — Réponse demande d'effacement (RGPD art. 17)

**Usage** : utilisateur demande la suppression de ses données.
**Délai légal** : 30 jours.
**Action interne** :

> 🔴 **Depuis le 11/11/2026 (décision de Williams), une demande d'effacement ne supprime rien automatiquement.**
> La route `/api/gdpr-erase`, le bouton « Effacer (RGPD) » de la console Lettre et le message privé d'un
> réseau mettent la personne **à l'écart** (opposition, plus aucun envoi, trace `gdpr.erase.requested`) et
> posent une alerte dans la **cloche** (jamais d'e-mail). Pour une demande reçue par **e-mail**, par le
> portail stagiaire, ou en **message privé** (adresse non prouvée : seule l'opposition est posée), utiliser
> **Conformité RGPD › Demandes › « Mettre une adresse à l'écart »** (super_admin, motif obligatoire) : il
> pose la marque « effacement demandé ». L'effacement éventuel reste un geste humain, ci-dessous.
> **Une fois l'effacement accepté et passé**, masquer l'adresse restée en clair dans les alertes de la
> cloche (mise à jour, aucune suppression) : `masquerAdresseDansAlertes(adresse)` de `src/lib/rgpd-erase.ts`,
> à lancer avec les autres effaceurs. Lever une marque posée par erreur : requête documentée dans
> `prisma/migrations/20261112110000_oppositions_effacement_demande/rollback.sql`.

- Submissions / contact / audit / implementation → `eraseSubmissionAction` (Sprint 24/D1, super_admin only).
- Newsletter → `eraseSubscriberAction` (Sprint 24/D1, super_admin only).
- Dossier client et enregistrements des visios → `effacerCibleParAdresses` (`src/lib/rgpd-erase.ts`), appelé par `/api/gdpr-erase` : segments de sa voix, faits dont elle est sujet ou locutrice, comptes rendus vidés pour réécriture ; la preuve d'accord reste (art. 17(3)(e)).
- E-mails écrits à la main depuis une fiche → **étape manuelle du fondateur**, jamais lancée par `/api/gdpr-erase` ni par un automate : `neutraliserEmailsManuelsPour(adresse)` de `src/lib/rgpd-erase.ts`, **une fois par adresse de la personne**. Elle met les lignes à jour en place et ne supprime rien : adresse remplacée par un pseudonyme chiffré (empreinte gardée), nom, objet et corps vidés (pour un stagiaire : seule l'adresse est masquée, le contenu reste), pièces jointes gardées avec un nom neutralisé. **Les fichiers des pièces jointes restent dans le stockage R2** : la fonction rend la liste de leurs clés (`clesStockage`) ; le fondateur décide, à la main, de ce qui y est supprimé. Elle rend aussi `prefixesStockage` : les trois dossiers de stockage de chaque e-mail touché (définitif, temporaire, refusées) ; le fondateur liste les objets sous ces dossiers avant de décider, pour retrouver aussi les copies qu'aucune ligne n'indexe ; rien n'est supprimé automatiquement. Chaque ligne modifiée est **journalisée** (`emails_manuels`, art. 17) et **rejouée** après une restauration (R33). Un e-mail `en_file` ou `echec` passe `retenu` (il ne partira plus) ; un brouillon reste brouillon. **Ordre : neutraliser AVANT toute autre étape qui retire les adresses de la fiche personne**, sinon la recherche par fiche ne trouve plus rien. Les e-mails écrits depuis SA fiche mais envoyés à **une autre adresse** (assistante, collègue) sont **listés** (`rattachesAutreAdresse`) sans être touchés ; le fondateur les vide d'un geste avec l'option `aussiRattachesAutreAdresse: true` (l'adresse du tiers est gardée). Tant qu'un e-mail écrit à la main existe, la suppression d'une fiche ou d'une personne depuis la console **refuse** en clair. **La purge du pilote ne refuse plus** : une personne d'essai visée par un e-mail écrit à la main est **gardée, mise à l'écart et signalée au fondateur** (`personnesGardees`) ; le reste est purgé.
- **Rendez-vous ET participation s'effacent ensemble** : `eraseCalendlyEventsForEmail(adresse)` et `effacerCibleParAdresses([adresse])`. Le premier seul laisse la participation, avec son empreinte et le contact.
- **Trace durable** (`empreintes_interdites`) : les gestes d'effacement y écrivent d'eux-mêmes des empreintes (jamais d'adresse), pour que « Écrire un e-mail » n'écrive plus à la personne. Durée et base légale : à confirmer avant la mise en service. Lever une erreur : `UPDATE empreintes_interdites SET levee_le = now() WHERE origine = '<origine>' AND cible_id = '<identifiant>';` (jamais de suppression), avec une ligne au journal d'activité ; si la personne a aussi une demande de suppression ou une fiche vidée, lever la trace ne suffit pas.
- Corbeille d'envoi (`email_outbox`, e-mails « à valider ») → `eraseEmailTracesForEmail` **neutralise** et ne supprime plus (plan 39-3) : adresse remplacée par `erased:<empreinte>@erased.local`, objet, charge, message libre et pièces jointes vidés, ligne datée (`efface_le`) et journalisée (`email_outbox`, art. 17) ; ce qui n'était pas parti passe `refuse`. L'empreinte gardée est une pseudonymisation, justifiée par la garantie de l'effacement après restauration et le respect de l'opposition (art. 17(3), art. 21). **Les fichiers R2 des pièces jointes sont conservés** (décision du 03/12/2026). **Effacer APRÈS la mise à l'écart, jamais avant.**
- Bookings ferme → conservé 10 ans (obligation comptable française) → expliqué dans la réponse.

**Limitations légales à signaler** : factures + bookings = obligation de conservation
(Code de commerce français, art. L123-22 : 10 ans pour les pièces comptables). On peut anonymiser le nom, garder l'ID + date + montant.

---

## Sujet — FR

Votre demande d'effacement a été traitée — Axion-IA SAS

## Sujet — EN

Your erasure request has been processed — Axion-IA SAS

---

## Corps — FR

Bonjour [Prénom],

Nous accusons réception de votre demande d'effacement, conformément à l'article 17 du RGPD (« droit à l'oubli »).

**Effacement réalisé** :

- [Soumissions formulaires] : supprimées définitivement.
- [Inscription newsletter] : supprimée définitivement (vous ne recevrez plus aucun email marketing).
- [Dossier client, le cas échéant] : vos paroles transcrites et les informations tirées de nos échanges sont effacées ; les comptes rendus qui vous citaient sont vidés, puis réécrits sans vous. La preuve de votre accord à l'enregistrement (date, version du texte annoncé) est conservée, sans votre adresse, 5 ans après la fin de conservation du dossier : elle établit que l'enregistrement était licite (art. 17(3)(e)).
- Audit trail : un journal anonymisé (hash SHA-256 de votre email, sans réidentification possible) est conservé conformément aux obligations RGPD de traçabilité (art. 30).

**Données conservées (obligation légale)** :
[Si applicable] Conformément au Code de commerce français (art. L123-22), les factures et données de réservation déjà honorées sont conservées 10 ans à compter de la clôture de l'exercice. Cette conservation repose sur l'article 6.1.c du RGPD (obligation légale du responsable de traitement). À l'issue de ce délai légal, ces données peuvent être supprimées sur demande, dans le respect de nos obligations comptables.

Si vous avez des questions sur cette décision ou sur les données qui restent conservées, répondez à ce message.

En cas d'insatisfaction, vous pouvez introduire une réclamation auprès de la CNIL — www.cnil.fr.

Cordialement,
DPO Axion-IA SAS
contact@axion-ia.com

---

## Corps — EN

Hello [First name],

We acknowledge receipt of your erasure request, in accordance with GDPR article 17 (the "right to be forgotten").

**Erased**:

- [Form submissions]: permanently deleted.
- [Newsletter subscription]: permanently deleted (you will no longer receive any marketing emails).
- [Client record, if applicable]: your transcribed words and the facts drawn from our exchanges are erased; the summaries that quoted you are emptied, then rewritten without you. The proof of your consent to the recording (date, version of the text announced) is kept, without your address, for 5 years after the end of the record's retention: it establishes that the recording was lawful (art. 17(3)(e)).
- Audit trail: an anonymised log (SHA-256 hash of your email, no re-identification possible) is retained per GDPR record-keeping obligations (art. 30).

**Retained data (legal obligation)**:
[If applicable] In accordance with the French Commercial Code (Code de commerce, art. L123-22), invoices and fulfilled booking data are retained for 10 years from the end of the financial year. This retention relies on GDPR article 6.1.c (legal obligation of the controller). After this legal period, the data may be deleted upon request, in compliance with our accounting obligations.

If you have questions about this decision or about the data that remains retained, reply to this message.

If unsatisfied, you may lodge a complaint with the CNIL (French Data Protection Authority) — www.cnil.fr.

Best regards,
DPO Axion-IA SAS
contact@axion-ia.com
