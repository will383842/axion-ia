# Tâche : notice des demandes reçues par une page (à NE PAS fusionner avant la mise en service)

Branche neuve `claude/notice-demandes-appel` depuis `origin/main`. PR vers `main` en BROUILLON, titre commençant par « Ne pas fusionner avant la mise en service : ». Aucun autre effet, aucune migration.

Phrases à reprendre MOT POUR MOT :

1. **Avant la prise.** « Nous pouvons proposer votre demande au collaborateur indépendant dont vous avez utilisé la page. Avant de la prendre, il connaît seulement le nom de votre entreprise tel que vous l'avez écrit, son secteur, sa tranche d'effectif et son département, ainsi que votre besoin. Il ne reçoit ni votre nom, ni vos coordonnées, ni votre message. »
2. **À la prise.** « S'il prend votre demande, nous lui transmettons votre message, votre nom, votre adresse e-mail, votre téléphone si vous l'avez donné, et le nom de votre entreprise avec son numéro SIRET s'il est connu. Il peut alors, s'il le souhaite, vous contacter au sujet de votre demande, lui-même ou par une personne qu'il nous a déclarée. »
3. **Sans prise.** « S'il ne la prend pas, il ne reçoit pas vos coordonnées. Axion-IA.com vous répond directement. »
4. **Après l'échange.** « Le collaborateur peut nous indiquer s'il a pu vous joindre, quand et par quel moyen, la suite que vous souhaitez et, si vous ne souhaitez pas de suite, la raison que vous lui avez donnée. Il peut ajouter une courte note. Vous pouvez demander à lire ces informations. »
5. **Usage.** « Nous utilisons ces informations pour répondre à votre demande, vous adresser des messages adaptés à votre situation et calculer la commission du collaborateur. Vous pouvez vous opposer à nos messages à tout moment, sans donner de raison. »
6. **Message de rappel.** « Si le collaborateur n'a pas réussi à vous joindre, nous pouvons vous envoyer un court message pour vous le dire. »
7. **Téléphone.** « Nous vous appelons, ou le collaborateur vous appelle, seulement si vous avez coché la case "être rappelé(e)" ou si vous le demandez ensuite. Cet accord vaut pour cette demande seulement. »
8. **Rôles.** « Le collaborateur est indépendant : il n'est pas salarié d'Axion-IA.com. AXION IA SAS et lui sont chacun responsables de l'usage qu'ils font de vos données. »
9. **Base légale.** « Nous traitons votre demande pour répondre aux démarches que vous avez faites avant un éventuel contrat (RGPD, article 6.1.b). La transmission au collaborateur, l'adaptation de nos messages et le calcul de sa commission reposent sur notre intérêt légitime (article 6.1.f). »

## À faire
1. `src/content/legal.ts`, rubrique « Demandes envoyées depuis la page d'un collaborateur » (ancre inchangée) : mettre ces phrases, dans cet ordre. Garder ce qui reste vrai : page non encore complétée, deux rappels au plus avec opposition, accès, rectification, effacement, limitation, opposition, réponse en un mois, réclamation à la CNIL. Garder, en phrase distincte et claire, la transmission directe avec SIRET pour les collaborateurs qui relèvent encore de l'ancienne règle. Retirer « ville » de ce qui est vu avant la prise.
2. Même rubrique, conservation : « trois ans à compter de leur réception ou du dernier contact venu de la personne, puis mise à l'écart : retirées des outils de prospection et conservées seulement le temps nécessaire à la preuve des commissions », en accord avec l'article 7.2 du contrat 2.11 (`src/features/apporteurs-reseau/contrat-v2-11.ts`). Même durée dans « Personnes présentées par un apporteur d'affaires » : lire `contrat-2-11-notice-trois-ans.spec.ts` et la fonction de `contrat-v2-11.ts` qui lit cette rubrique. Aucune suppression automatique n'existe : ne jamais en annoncer une.
3. Version anglaise : mêmes informations.
4. `src/components/forms/UnifiedContactForm.tsx`, case de rappel : « J'accepte d'être rappelé(e) par {prénom} ou par Axion-IA.com au sujet de cette demande. » Case jamais cochée d'avance. Chercher où le texte de la preuve est enregistré (accord de rappel) et l'aligner, avec une version nouvelle si le texte est versionné ; les preuves déjà enregistrées ne bougent pas. Pas d'autre changement visible ; le poids du composant ne doit pas grossir.
5. Vérifier par le code chaque affirmation de la notice (ce que l'e-mail et l'écran montrent avant la prise : `informer.ts`, `garde.ts`, écran `demandes/appel` sur `origin/claude/appel-assemblage`). Une affirmation fausse se signale dans le verdict, elle ne se corrige pas en silence. Vérifier notamment que le besoin affiché avant la prise ne recopie rien du message libre.
6. Ne jamais écrire qu'une vérification porte sur le collaborateur ; toujours « Axion-IA.com » en entier ; jamais de nom de ville.
7. Mettre à jour les tests existants (`la-notice-dit-vrai-sur-les-demandes-des-pages.spec.ts` et voisins), typage, ESLint, Prettier.

Verdict : `verdict/notice-demandes-appel`, `VERDICT.md` : tête, tests réellement lancés, textes finaux français complets, écarts trouvés au point 5.
