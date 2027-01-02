# Train 18 : règles en vigueur, conditions, annonces tenues

## Diagnostic (lu dans le code, pas dans les journaux de production)

1. **Collecteur.** Toute page de moins de 36 mois est admise. Rien ne distingue une règle de droit d'une statistique.
2. « Axonaut (2026) » passe donc : page lue, extrait exact, année présente. L'âge est tenu, la validité n'est jamais demandée.
3. La consigne dit « texte officiel d'abord, source secondaire s'il ne s'ouvre pas » : ce repli suffit à faire entrer la règle.
4. Aucune question « cette règle a-t-elle changé ? » n'est posée, même quand la date du jour suit un 1er janvier.
5. **`domaines-reference`** ne sert qu'à exempter de la limite d'âge ; **`reperes-droit`** ne couvre que l'AI Act et ISO 9001.
6. **Rédacteur.** Il reçoit l'énoncé du fait, jamais son extrait : la condition « moins de 10 salariés, 2 M€ » se perd là.
7. Le fait n'a aucun champ « pour qui, à partir de quand, à quelles conditions » : rien ne signale la perte.
8. **Vérificateur.** Il confirme une phrase si le dossier la porte : une source fausse ou périmée se confirme elle-même.
9. Le web n'est rouvert que si le fait manque au dossier. L'hôte de la source n'est jamais jugé.
10. « Le médiateur peut être saisi » n'a ni chiffre ni mot « loi » : la phrase n'est ni vérifiable ni sensible, donc jamais lue.
11. **Vérification ciblée** : même angle mort (`aSignaler`), après l'éditeur.
12. **Réparation.** Une phrase répétée à l'identique (corps et FAQ) n'est jamais retirée : chaque retrait, essayé seul, est annulé par « encore présente ailleurs ».
13. Une FAQ au minimum de questions, ou un paragraphe d'une phrase, fait aussi renoncer : la règle fausse reste.
14. **Cohérence.** Chaque phrase est jugée seule contre le dossier, jamais contre une autre phrase : l'accise « fixe » puis « au kWh » passe.
15. **FAQ vide.** Sous 3 questions reconnues mot pour mot, `filtrerFaq` jette tout, y compris les bonnes réponses, sans nouvel essai.

## Ce qui change

- **Règle en vigueur** (`fact-check/regles-en-vigueur.ts`). Une règle de droit, fiscale, sociale ou un tarif réglementé n'entre au dossier que lue sur un site officiel et valable à la date du jour. Sinon elle est écartée, et un seul appel borné (3 recherches, 2 pages) cherche la page officielle.
- **Champ d'application.** Le collecteur rend « pour qui, à partir de quand, à quelles conditions », vérifié dans la page lue. Le rédacteur reçoit l'extrait exact de chaque règle.
- **Vérificateur.** Le code refuse une règle sans source officielle, ou dont la condition (taille, chiffre d'affaires, option, public) manque à la phrase, que le modèle l'ait confirmée ou non.
- **Réparation.** La règle refusée sort du corps et de la FAQ ensemble. Si le retrait est impossible, un conseil de vérification sans chiffre prend sa place. Dans un intertitre ou une ligne de tableau (lue avec ses en-têtes), elle est signalée par un doute qui la nomme.
- **Cohérence.** Le vérificateur cite deux phrases qui se contredisent. Le passage que les sources contredisent est corrigé ; sinon, c'est un doute, donc une relecture humaine.
- **Annonces.** « Trois cas » suivis de quatre éléments : le nombre n'est jamais corrigé ; il est signalé comme un point à lire, et seulement si la liste suit immédiatement la phrase qui l'annonce. Un intertitre « calendrier » sans délai est signalé.
- **FAQ.** Une question du brief retouchée d'un petit mot est reconnue. Sous trois réponses, un appel court redemande les questions manquantes du brief, et elles seules.

## Corrections après la relecture du 2 janvier 2027

- **Fin d'une règle (D1).** Une année dans la page (« © 2027 ») ne prouve rien. Il faut : « en vigueur » dit par la collecte, une page qui se dit publiée, vérifiée ou mise à jour cette année, ou une règle datée de cette année dans l'extrait. Une fin annoncée (supprimé, disparaît, remplacé, prend fin, fixé à) sur le même domaine écarte la règle, même dite en vigueur.
- **Contraire au fait officiel (D2).** Rythme, négation, côté du seuil ou règle supprimée : refus. Sans « confirme » du modèle sur une source officielle : toujours un doute.
- **Condition (D4).** Elle se dit avec son seuil ; « quel que soit », « sans condition » ou « toutes les entreprises » ne la disent pas.
- **Reprise (D6).** Une règle sortie du dossier relu pose un doute sur chaque phrase proche de l'article déjà écrit, et impose la relecture.
- **Contrôle humain (D7).** « Le comptable doit valider la TVA proposée par l'outil » n'est pas une règle, sauf chiffre, délai ou mot de loi.
- **Conseils répétés.** Au-delà de deux « Vérifiez la règle en vigueur », un doute est posé.

## Coût et latence

Deux appels au plus s'ajoutent, et seulement si le cas se présente : confirmation d'une règle (0,14 $ au pire) et FAQ manquante (0,08 $ au pire), soit 0,22 $ au pire. Une règle refusée peut aussi déclencher les deux appels courts qui existaient déjà (correction ciblée, dernière vérification), environ 0,04 $ chacun au pire. Total : 0,30 $ au pire, rien quand l'article ne porte aucune règle et que sa FAQ est complète. Latence estimée, non mesurée : une recherche web courte et une réponse courte.

## Limites

- La liste de mots qui reconnaît une règle est fermée : une règle sans aucun de ces mots passe encore.
- Une lecture officielle est crue si le modèle dit « en vigueur » : le code ne détecte un changement que si la page l'annonce.
- La règle vaut à la date d'écriture. Un article publié des semaines plus tard n'est pas revérifié.
- Les repères de `reperes-droit.ts` (AI Act, ISO 9001) restent admis : ils sont contrôlés à la main, pas relus à chaque article.
- La cause de l'article sans FAQ est déduite du code. Le journal de cet article (« FAQ vide : … ») dira laquelle des deux a joué.

## Hors périmètre : proposition courte

- **Apport original.** Demander au stratège une donnée que le lecteur peut relever chez lui en dix minutes, et bâtir l'exemple chiffré dessus. Alimenter la réserve avec des notes de terrain réelles, seule source d'un apport que personne d'autre n'a.
- **Lien avec l'IA.** Exiger dans le plan une section qui nomme la tâche précise que l'outil prépare, ce qu'une personne vérifie ensuite, et le cas où l'IA n'apporte rien.
