4040: A CORRIGER ; 4041: A CORRIGER

Relecture en lecture seule (gh pr diff), le 2026-12-18. Aucun des fichiers interdits (garde-demande.ts, garde-clic.ts, relances.ts, alerte-telegram.ts, workflows, migrations) n'est touché par #4040 ni #4041. Dépôt public : pas de détail de faille ici.

## PR #4040 (tête 90de1e8e) : masque de l'offre sur la page « demandes de contact »

1. `src/server/equipe/demandes/acces-collaborateur.ts:73-113` : chevauchement certain avec #4036 (propriétaire du fichier). Les deux PR ajoutent `regime` au `select`, calculent le même `masque` et réécrivent les mêmes lignes `contact`, `telephone`, `email`, `message`. Fusionner les deux donne un conflit sur ces lignes. Seule différence utile : #4040 masque aussi `entreprise` (et importe `ENTREPRISE_MASQUEE`), #4036 non.
2. Ordre conseillé : fusionner #4036 d'abord, puis rebaser #4040 en ne gardant dans `acces-collaborateur.ts` que l'import et la ligne `entreprise`. Les tests de #4040 (`masque-offre-demandes-contact.spec.ts`) doublent en partie celui de #4036 (`acces-demandes-contact-regime.spec.ts`) : garder les deux est sans danger, mais un seul suffit pour le cas « page ».
3. `src/app/apporteur/dossier/[id]/[jeton]/demandes/lecture.ts:25-27,169` : le texte `ENTREPRISE_MASQUEE` est marqué « Provisoire : attend Will ». Une PR ne devrait pas partir en « prête » avec un libellé dont la forme n'est pas décidée. Le masquage du nom de l'entreprise dans l'espace apporteur est aussi une décision produit (l'en-tête du fichier ne parle que du nom, de l'e-mail, du téléphone et du message du client) : à faire valider par Will avant fusion.
4. `lecture.ts:169` (effet sur l'espace, `_v10/VueDemandesV10.tsx`) : la même phrase devient le titre de chaque carte et le libellé de chaque ligne de « Offres en cours ». Plusieurs offres en attente s'affichent alors avec un texte identique : l'apporteur ne les distingue plus que par la ville ou l'heure. À traiter (ex. « Demande n° 1 · ville ») ou à assumer explicitement.
5. `lecture.ts:169` et `acces-collaborateur.ts:106` : l'export JSON reçoit la phrase de masque comme si c'était un nom d'entreprise. Pour un export de données (art. 15), `null` serait plus juste qu'un faux nom ; au minimum le dire dans le test.
6. `acces-collaborateur.ts:15-18` : le code serveur importe depuis `src/app/.../demandes/lecture`. Déjà le cas dans #4036 pour `coordonneesMasquees` ; mieux vaut sortir `coordonneesMasquees` et la constante dans un module neutre (après #4036, pas avant).
7. Cloisonnement entre apporteurs : le diff ne change ni le `where` (`apporteurId`) ni la route d'export. Rien de nouveau à signaler.
8. Tests : réels (vrais appels à `lireAccesDemandesContact` et à la route `GET`, base simulée seulement, vérification du corps JSON entier). Le test existant `lecture-masque-coordonnees.spec.ts` est bien mis à jour. Manque : un cas « issue renseignée mais autre que acceptée » (ex. refus) pour la page ; la fonction `coordonneesMasquees` le couvre déjà ailleurs.
9. Français : correct et simple.

## PR #4041 (tête 48364be5) : petits correctifs de robustesse

1. `demandes/CarteGarde.tsx` (nouveau bloc `jeton === JETON_EMPRUNT`) : le bouton « Je prends cette demande » est masqué pour tout emprunt, mais `acteInterditEnEmprunt` (`emprunt/verification.ts`) laisse faire l'acte sur un dossier d'ESSAI (« tout reste actif »). Régression pour les dossiers d'essai : plus de bouton, et la phrase « il doit prendre la demande lui-même » est fausse pour eux. À corriger : ne masquer que pour un apporteur réel, ou laisser le bouton et compter sur le refus serveur (déjà en place).
2. `demandes/garde-actions.ts:89-95` : la garde « acceptation_offre » passe par `refusActeEnEmprunt`, générique : un nouvel acte est bien bloqué même sans l'ajouter à un ensemble. Le contrôle serveur est donc réel. Le refus est écrit au journal d'audit par la fonction existante. OK.
3. `garde-actions.ts:131-141` : `redirect()` est bien hors du `try/catch` (sinon il serait avalé). La destination est construite avec `id` et `jeton` du formulaire, limités à `[A-Za-z0-9_-]{1,100}`, sur un chemin interne fixe : pas de redirection ouverte. Si le jeton sort de ce motif, rien ne se passe (comme avant) : acceptable.
4. `demandes/page.tsx:46-53` : seuls un code connu (`Object.hasOwn`) et un identifiant de forme UUID sont repris de l'adresse. Aucun texte libre affiché, pas d'accès à une demande d'un autre apporteur (le code ne fait qu'afficher une phrase dans la carte dont l'identifiant correspond). Rien à signaler côté cloisonnement.
5. Tests : `garde-actions.spec.ts` et `carte-garde.spec.tsx` testent du vrai code. Limite : `refusActeEnEmprunt` y est simulé, et le test « Agir comme lui » écrit le jeton en dur (`"voir-en-tant-que"`) au lieu de la constante. Aucun test pour la lecture de `?refus=` dans `page.tsx`, ni pour le changement de `unified-contact/traiter.ts`.
6. `src/features/unified-contact/traiter.ts:652-657` : le journal ne garde qu'un code court ; le détail part dans Sentry. Bon pour la vie privée. Perte de diagnostic possible pour une erreur sans `code` (affiche « sans-code ») : à accepter, Sentry reste la source.
7. Le titre parle de « console » : aucun fichier de la console n'est touché ; seuls l'espace apporteur et le formulaire de contact le sont. Corriger le titre ou la description.
8. Français : simple et clair (« Vous regardez cet espace à la place de l'apporteur… »). Une réserve : « L'offre est terminée » est dupliqué entre `heurePasseeRefus` et `refusParCode.heure` ; à factoriser, sans urgence.

## Ordre de fusion

#4036, puis #4040 (rebasée, réduite à `entreprise` et à la lecture de l'espace, une fois le texte du masque validé par Will), #4041 indépendante des deux (aucun fichier en commun) après la correction du point 1.
