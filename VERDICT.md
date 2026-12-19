# Relecture #4144 (delta) : carte « appel réel » dans l'espace apporteur

**Verdict : BON.** Le bloquant B1 et les réserves R1 à R5 du verdict précédent sont levés. Les trois petites réserves que cette relecture avait trouvées dans `ea213079` sont levées elles aussi par un commit poussé pendant la relecture. Il ne reste qu'une remarque sans conséquence (§ 3) et une vérification à faire en production (R6).

- **La tête a bougé pendant la relecture.** Tête attendue : `ea21307994`. Tête relue en fin de course : **`951b700725`** (`fix: carte d'appel, consigne unique, écart exact du contrôle, journal lu du plus récent`), qui ajoute `ea213079` → `951b7007` (fusion de `main` `15d29d14` et un commit de correction : 7 fichiers sous `src/app/apporteur`, +66 −9). `ea213079` a été relu en entier ; `951b7007` l'a été fichier par fichier sous `src/app/apporteur`. Le reste de la fusion de `main` n'est pas relu ici.
- Commit principal relu : `ea213079` (19 fichiers, 564 lignes ajoutées), au-dessus de `86d0e769` (tête du verdict `verdict/4144-opus`) et de la fusion de `main` `876c84bf`.
- Aucune correction faite dans la PR. Aucune action refusée pendant la relecture.
- Contexte qui limite le risque : aucun écrivain du régime `appel_v4` n'existe encore, et les gestes répondent « indisponible » tant que le moteur n'arrive pas. Aucun client réel n'est touché.

## 1. Points du verdict précédent

| Point | Résultat | Où |
| --- | --- | --- |
| **B1** Après un essai, le délai rallongé n'est pas expliqué, le second essai ne peut plus être noté | **Levé.** La phrase « Essai noté. Vous avez jusqu'à … » s'affiche dès que `essai === "premier_avant"`, même sans limite de départ. La limite de départ est déduite par `limiteInitiale` : heure de réception passée à `heureLimiteGarde`, acceptée seulement si elle vaut exactement `gardeJusquAt`, si elle précède la limite en cours et si le premier essai (lu au journal) tombe avant. Au moindre doute : `null`, la carte dit jusqu'à quand, sans ouvrir le second essai. Le lien du second essai s'ouvre strictement après la limite de départ (`>` et non `>=`). | `appel/construire-appel.ts` (`limiteInitiale`), `appel/CarteAppel.tsx:138-146`, `appel/appel-vue.ts:155-156` |
| Heure du premier essai (en base) | **Levé.** Une seule requête pour toutes les demandes lues (`lireJournalAppel`), les lignes remplacées ou écartées par le contrôle ne comptent pas, une erreur de lecture rend une table vide. Aucune requête quand aucune demande n'est en régime appel. | `lecture.ts:94-118`, `appel/journal-appel.ts` |
| **R1** Une clé d'envoi pour quatre formulaires | **Levé.** Un `randomUUID()` par formulaire. Test « deux rendus d'une même carte ne réutilisent aucune clé ». | `CarteAppelEspace.tsx:53,63,74,85` |
| **R2** Contact déjà noté montré comme une reprise | **Levé.** Le contact est lu au journal (état « Client appelé », aucune coordonnée). Journal muet : texte neutre « C'est noté. Axion-IA.com regarde cette demande. », jamais celui de la reprise. | `construire-appel.ts` (bloc `appelContactId`), `textes-appel.ts` (`contactNeutre`) |
| **R3** Clics sans résultat visible | **Levé.** Débit dépassé, lien non valable, dossier non signé, demande qui n'est pas à la personne : redirection vers `?refus=indisponible&demande=…` (adresse construite seulement avec ce que le formulaire a envoyé, `encodeURIComponent`, UUID vérifié). Le bandeau ne dit pas ce qui a échoué. | `appel/appel-actions.ts:101-155` |
| **R4** En-tête de l'ancien régime au-dessus de la carte | **Levé.** « Appuyez sur « Je prends », puis appelez le client avant l'heure indiquée. » quand au moins une carte propose d'agir ; aucune consigne quand toutes les cartes sont fermées ; en-tête habituel quand aucune demande n'a de carte. | `appel-vue.ts` (`enteteAppel`), `VueDemandes.tsx`, `_v10/VueDemandesV10.tsx` |
| **R5** Lisibilité mobile | **Levé.** « Son message : » devant le message ; numéro lu « 06 00 00 00 00 » (le lien `tel:` garde le numéro brut) ; « J'ai parlé au client » pleine largeur, 56 px. | `CarteAppel.tsx`, `appel-vue.ts` (`numeroGroupe`), `Feuille.tsx` (variante `large`) |
| **R6** Colonnes nouvelles | **Non concerné par le code.** À vérifier en production avant fusion : `prisma migrate status` (migration `20261218100000_demandes_appel_reel`). |  |

Autre changement relu : `IlotAppel.tsx` programme maintenant aussi un réveil à la limite de départ (le lien du second essai apparaît sans recharger la page).

## 2. Lecture de l'écran en apporteur novice, sur téléphone

Lu dans le code et les rendus de test ; **pas de capture ni de navigateur joués** (voir « Non joué »).

- **Un seul bouton principal par carte** : « Je prends » (carte à prendre), puis « J'ai parlé au client » (carte prise ou essai noté). Le reste est en liens de 48 px : « Appeler 06 00 00 00 00 », « J'ai essayé, pas de réponse », message. ✅
- **Verbes simples** : prendre, appeler, essayer, noter, écrire. ✅
- **Délai restant en clair** : « Jusqu'à aujourd'hui 18 h » et « dans 8 h 00 », décompte mis à jour par l'îlot. Après un essai : « Essai noté. Vous avez jusqu'à … » puis « Vous pourrez noter un autre essai à partir de … ». ✅
- **Aucun mot juridique ou technique** dans les textes de la carte (relus en entier dans `textes-appel.ts`). Un test interdit déjà les mots à éviter. ✅
- **Résultat visible après chaque clic** : bandeau sur la bonne carte, focus posé dessus. Tous les refus ont maintenant un texte (repli « Cela n'a pas été enregistré. Réessayez dans un instant. »). ✅
- **Refus compréhensible** : « Trop tard : l'heure est passée », « Cette demande est déjà prise », « Vos deux essais sont notés. Axion-IA.com appelle le client après … ». ✅
- **Interrupteur éteint = écran identique à avant.** Sans demande `appel_v4`, `enteteAppel` rend `null` et les deux vues retombent sur les mêmes en-têtes qu'avant ; `appel` est absent des demandes ; la lecture du journal sort sans requête quand il n'y a aucune demande en régime appel. Les tests d'interrupteur éteint passent. ✅

## 3. Réserves trouvées dans `ea213079`, levées par `951b7007`

1. **Deux consignes côte à côte pour un novice : levé.** Quand au moins une carte propose d'agir, la ligne « C'est une possibilité, pas une obligation : rien ne vous est demandé. » est remplacée, dans les deux vues, par « Vous pouvez aussi ne rien faire : Axion-IA.com appelle le client à l'heure indiquée. » (`textes-demandes.ts`, `entetePasObligationAppel`). Carte échue ou absente : la ligne habituelle reste. Deux tests le vérifient dans les deux vues.
2. **Liste de rejets en motif libre : levé.** `journal-appel.ts` n'écarte plus que `controle === "non_retenue"` (valeur exacte). Test paramétré : `refus`, `annulee`, `invalide`, `a_controler`, `doute`, `coherent`, `rejete` ne retirent pas la ligne.
3. **Plafond de 1 000 lignes : levé, avec une remarque.** Le journal est lu du plus récent au plus ancien (`faitAt: "desc"`), et le résultat ne dépend pas de l'ordre (test). Remarque, sans conséquence réelle : si le plafond était atteint, ce sont les plus anciennes lignes qui sauteraient, donc « le premier essai » serait lu plus tard qu'il n'a eu lieu ; la carte se ferait alors par prudence (lien du second essai fermé), jamais en ouvrant à tort. Il faudrait des milliers de lignes pour un seul apporteur.

## 4. Point à tenir au branchement du moteur (pas un défaut de cette PR)

La règle « le second essai n'est possible qu'après la limite de départ » est écrite à deux endroits : la carte (`limiteInitiale`) et, plus tard, le moteur des gestes. Les deux doivent appeler la même fonction. Si le moteur calcule la limite autrement, l'écran proposerait un lien que le serveur refuse (`essai_trop_tot`), dont le texte précis n'apparaît que lorsque la limite de départ est connue.

## 5. Ce qui a été joué (`pnpm install --frozen-lockfile` puis `prisma generate`, `NODE_OPTIONS` entre 6 000 et 13 000 Mo)

- À `ea21307994` : `pnpm vitest run 'src/app/apporteur/dossier/[id]/[jeton]/demandes' 'src/app/apporteur/dossier/[id]/[jeton]/_v10' tests/unit/apporteur` : 68 fichiers, 1 332 tests verts ; `tsc --noEmit` sur tout le dépôt : 0 erreur.
- **À `951b700725` (tête relue)** : même commande vitest : **68 fichiers, 1 342 tests, tous verts.** `tsc --noEmit` sur tout le dépôt : **0 erreur** (sortie 0).
- Les tests du commit relus : `lecture-appel-essai.spec.tsx` (nouveau, 15 cas dont limite à l'heure pile, limite incohérente, journal illisible, ligne remplacée, ligne écartée, requête unique), `carte-appel-espace.spec.tsx`, `carte-appel.spec.tsx`, `appel-actions.spec.ts`. Ils testent le comportement (phrase, présence ou absence du lien, adresse de refus) et non des valeurs recopiées.

**Non joué :** ESLint, Prettier, `next build` et `bundle:apporteur` (l'îlot change peu : un réveil de plus ; le budget était à 135,2 Ko pour 137,7 Ko, il faut relire le chiffre en CI), Playwright, capture sur téléphone réel ou émulé. La CI fait foi.
