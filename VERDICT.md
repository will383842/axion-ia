# Relecture PR #4169 — angle « apporteur novice sur téléphone »

- Tête relue : `2f9b0960ed22d5ceeeca08c0a5ed8ee4c8cb6112` (branche `claude/appel-espace-moteur`).
- **Verdict : BON AVEC RÉSERVES.** Rien ne casse et le parcours est compréhensible. Quatre points méritent d'être corrigés avant de mettre des novices dessus (constats 1 à 4).
- Captures : dossier `captures/`. Données fictives seulement (« Alice Fictive », adresses en `@exemple.invalid`, SIREN fictifs). `parcours28-*` vient du parcours officiel, `explo-*` de mon exploration à la main.

## Ce qui a été lancé

| Contrôle                                                   | Résultat                                                                  |
| ---------------------------------------------------------- | ------------------------------------------------------------------------- |
| `tsc --noEmit`                                             | OK (code 0)                                                               |
| `eslint` sur les 12 fichiers de la PR                      | 0 erreur, 1 avertissement (constat 10)                                    |
| Vitest, dossiers `demandes/`                               | 75 fichiers, 1155 tests OK (22 sautés, 1 « todo » : déjà ainsi)           |
| Test Postgres réel `appel-espace-actions-postgres.spec.ts` | 9/9 OK (base jetable `axion_e2e_test`)                                    |
| Parcours 28 (`APPORTEUR_BAC_A_SABLE=1`, Chromium)          | 6/6 OK, à 360 et 1280 px, axe sans violation                              |
| Exploration à la main (Playwright)                         | 360, 390 et 1280 px, plus 320 px et zoom 200 % simulé                     |
| `pnpm bundle:apporteur`                                    | **non concluant** (constat 11) : écart PR − main = 0,0 Ko sur `/demandes` |

## Ce que comprend un novice, écran par écran

Un seul bouton plein par carte, dans tous les états (« Je prends », puis « J'ai parlé au client »). « J'ai essayé, pas de réponse » est un lien souligné. Aucun mot juridique ou technique relevé : ni « régime », ni « appel_v4 », ni `undefined`.

1. **Demande neuve** (`parcours28-360-a-prendre.png`). Lit : « Une entreprise attend un appel. Les détails s'affichent quand vous prenez la demande. Jusqu'à aujourd'hui 17 h 51, dans 2 h 00. » Doit faire : appuyer sur « Je prends ». Bloque : rien. Le texte d'en-tête dit la même chose en clair. Défaut visuel : constat 4.
2. **Je prends** (`explo-360-03-prise.png`). Bandeau vert « C'est à vous. Voici les coordonnées du client. », le nom et le numéro apparaissent, lien « Appeler +33… » sous le bouton principal. Résultat visible, le focus va sur le bandeau. Double clic : une seule prise. Bloque : rien.
3. **Feuille « J'ai essayé »** (`explo-360-05-feuille-essai.png`). Deux questions, « Comment ? » (sans valeur par défaut) et « Quand ? » (« À l'instant » déjà choisi), puis « Noter mon essai ». Compréhensible. Bloque : l'oubli de « Comment ? » (constat 6).
4. **Après le 1er essai** (`explo-k-2-essai1-realiste.png`). Bandeau « Essai noté. Vous avez jusqu'à mardi 11 h. », puis « Vous pourrez noter un autre essai à partir de lundi 11 h. » Le bouton « J'ai essayé » disparaît jusque-là : l'explication est bien affichée **avec des données réalistes**. Avec la donnée du parcours 28, elle manque (constat 8).
5. **2e essai** (`explo-360-09-essai2.png`). « Deuxième essai noté… Ensuite, Axion-IA.com appelle le client. » Plus de bouton d'essai : clair. Le délai « dans 74 h 00 » l'est moins (constat 5).
6. **Feuille « J'ai parlé au client »** (`explo-390-10-feuille-contact.png`, `explo-k-4-…`). Quatre questions et une case de confirmation. Libellés simples. Longue : constat 3.
7. **Contact noté** (`explo-360-12-contact.png`). « C'est noté, merci. », carte « Client appelé ». « Axion-IA.com regarde cette demande et vous répond » laisse un doute sur la suite (constat 7).
8. **Heure passée** (`explo-390-20-heure-passee.png`). « Délai passé. Trop tard : l'heure est passée. Axion-IA.com appelle le client. Cela ne change rien pour vos autres demandes. » Aucun bouton, rien à faire, ton rassurant. Clair.
9. **Onglet périmé / double prise** (`explo-390-21-onglet-perime.png`). « Déjà enregistré. » : vague, mais rassurant.
10. **Retour arrière et rechargement.** Retour arrière : on quitte la page sans renvoyer le formulaire (redirection en remplacement). Avancer puis recharger : le bandeau « C'est à vous » reste, l'état de la carte est le bon.

## Constats

### 1. Plafond de débit par adresse IP : 30 gestes par 15 min, message sans durée — moyen

`appel-actions.ts:37-40` (limite), `:59` (clé = IP seule), `:120` (refus → adresse générique). Sur un réseau mobile partagé ou un bureau, les apporteurs se partagent la même adresse. Une fois la limite atteinte, tout geste renvoie « Cela n'a pas été enregistré. Réessayez dans un instant. » pendant 15 min. Je l'ai atteinte moi-même en une session d'exploration : les clics « Je prends » étaient refusés et ce texte s'affichait, sans que rien ne dise que c'est temporaire. Le texte vague est voulu (ne rien révéler), mais « dans un instant » est faux pour 15 min.
Correctif : clé par apporteur (ou apporteur + IP) ; sinon un texte propre au débit : « Beaucoup de clics en peu de temps. Réessayez dans quelques minutes. » Ne pas compter les refus.

### 2. La feuille n'est pas modale : le focus clavier s'échappe derrière — moyen

`_v10/blocs/Feuille.tsx:29-30,52-53` (`popover` + `popoverTarget`). Au clavier seul à 390 px : Tab enchaîne Fermer → « Comment ? » → « Quand ? » → « Noter mon essai » → **« Retour à l'accueil », puis le pied de page et la barre du bas**, pendant que la feuille reste ouverte. Après Échap, le focus est resté sur « Accueil » au lieu de revenir au bouton qui a ouvert la feuille (l'en-tête du fichier, ligne 9, promet ce retour). À l'ouverture par Entrée, le focus restait sur le bouton déclencheur au moment de la mesure (à la souris, il passait sur « Fermer »).
Correctif : `showModal()` sur un `<dialog>` (ou `inert` sur le reste de la page), focus initial sur le premier champ, retour du focus au déclencheur.
Limite : lecteur d'écran réel non testé.

### 3. La feuille « J'ai parlé au client » est très longue sur téléphone — moyen

`demandes/appel/FeuilleContact.tsx`. À 390×780 la feuille fait 1339 px de contenu pour 663 px visibles (mesure `scrollHeight`). Quatre moyens, deux moments, quatre souhaits, cinq motifs « Rien pour l'instant » affichés d'emblée (`explo-1280-10-feuille-contact.png`), un détail, une case : « Enregistrer » est hors écran. À 200 % de zoom, il faut défiler à travers toute la feuille (`explo-z-*`).
Correctif : bouton « Enregistrer » collant en bas de la feuille ; n'afficher les cinq motifs qu'après le choix « Rien pour l'instant » (qui est aujourd'hui un simple libellé gris, sans case, au-dessus de la liste).

### 4. Coupures au milieu d'une heure à 360 px — faible

`demandes/format.ts:19` (`hhmm`) et `:53` (`dureeCourte`) : espaces ordinaires. À 360 px : « Jusqu'à aujourd'hui 17 h / 51 » et « Demande reçue le 19/12 à 15 / h 51 » (`parcours28-360-a-prendre.png`). Un novice lit « 51 » seul sur une ligne.
Correctif : espace insécable (U+00A0) entre l'heure, « h » et les minutes ; `text-wrap: balance` sur les titres de carte.

### 5. Délai en heures brutes : « dans 74 h 00 » — faible

`format.ts:50-54`. « dans 50 h 00 » ou « 74 h 00 » demande un calcul mental ; le jour (« lundi 17 h 55 ») est déjà écrit juste au-dessus. Correctif : « dans 3 jours » au-delà de 36 h, « dans 2 h » sans « 00 ».

### 6. Erreurs de saisie : bulles natives seulement — faible

`demandes/appel/champs-appel.tsx:41` (`required`), `:76` (`datetime-local`). Aucun message dans la feuille : seule la bulle du navigateur dit quoi faire (en anglais dans mon Chrome : « Please select one of these options »). Le champ « Date et heure » est un sélecteur natif (`mm/dd/yyyy` en anglais), peu intuitif. Vu en mesure, pas en capture (une capture n'affiche pas la bulle). Correctif : message en français en ligne sous la question (`aria-describedby`), et libellé d'exemple pour la date.

### 7. Texte de fin de contact ambigu — faible

`textes-appel.ts:46` : « Axion-IA.com regarde cette demande et vous répond. » Promet une réponse sans dire laquelle ni quand ; « Vous n'avez rien à faire » (ligne 44) est plus net. Les variantes « réservée » et « fiche » n'ont **pas** pu être vues : aucune donnée fictive n'a de SIRET, la carte tombe toujours sur « à trancher ». Correctif : ajouter « Vous n'avez rien à faire pour l'instant. »

### 8. Le bouton d'essai disparaît sans explication quand la limite initiale n'est pas reconnue — faible

`demandes/appel/construire-appel.ts:43-61` (`limiteInitiale` rend `null` « au moindre doute »). Dans ce cas la carte n'affiche pas « Vous pourrez noter un autre essai à partir de… ». Le bac à sable du parcours 28 est dans ce cas (`outillage/monde-appel.ts` pose `gardeJusquAt` à la main, sans passer par `heureLimiteGarde`) : la capture `explo-360-07-essai1.png` n'a ni le bouton ni l'explication, alors qu'avec une garde réaliste (`explo-k-2-essai1-realiste.png`) tout est écrit. Le parcours 28 ne vérifie donc jamais cette phrase.
Correctif : phrase de repli fixe (« Vous pourrez noter un autre essai plus tard. ») et fixture alignée sur `heureLimiteGarde`.

### 9. Traces d'équipe jamais couvertes par les tests — faible (tests)

`tests/e2e/apporteurs-ui/outillage/monde-appel.ts:69` : `memberId: randomUUID()`. La clé étrangère `team_member_events_member_id_fkey` échoue à chaque geste (visible dans le journal du serveur et dans le test Postgres) ; `tracer()` (`src/server/equipe/demandes/appel-gestes.ts:179-188`) avale l'erreur par conception. Résultat : aucune des traces (`demande.appel_contact`, `…_tardif`, etc.) n'est vérifiée. Correctif : créer un membre fictif dans la fixture et lire la trace. Le double clic n'est testé que sur « Je prends » (`28-…spec.ts:98`), pas sur l'essai ni le contact.

### 10. Avertissement ESLint — info

`tests/e2e/apporteurs-ui/outillage/monde-appel.ts:141` : `console.log` (règle `no-console`). Sortie voulue de l'outil ; ajouter la dérogation locale.

### 11. Poids du bundle : non concluant — info

`pnpm bundle:apporteur` échoue sur **toutes** les 669 routes (même `/apporteur/dossier/retrouver`, 144,5 Ko pour 137,7 Ko de plafond) dans mon bac à sable : j'ai bâti en `next build --experimental-build-mode compile`, qui n'est pas le build de la CI. Pour avoir un écart utile, j'ai bâti `main` dans le même mode : `/apporteur/dossier/[id]/[jeton]/demandes` = **157,5 Ko sur `main` et 157,5 Ko sur la PR** (écart 0,0 Ko), page d'accueil du dossier 177,9 Ko des deux côtés. La PR n'ajoute donc pas de poids client mesurable ; le verdict de la gate CI reste à lire dans la CI.

## Autres points relevés (sans correctif demandé)

- Cibles tactiles : aucun bouton, lien ni champ de la carte ou des feuilles sous 44 px de côté, à 360 et 390 px.
- Aucun débordement horizontal à 320, 360, 390 et 1280 px. En zoom 200 % simulé (largeur CSS 180 et 195 px), débordement de 98 et 83 px : en dessous de 320 px, hors critère de reflux WCAG ; à 640 px (1280 px à 200 %) tout est atteignable.
- Plusieurs cartes « à prendre » se ressemblent (même titre, seule l'heure change) : voulu, le nom de l'entreprise est masqué avant la prise.
- Le pied de page « N » et le message « Rendering… » des captures viennent du serveur de développement, pas de la PR. La barre du bas qui coupe certaines captures pleine page vient de la capture (élément fixe).

## Ce qui n'a pas été vérifié

- Aucun vrai téléphone, ni VoiceOver ni TalkBack. Les annonces ont été lues dans le DOM (`role=status`, focus sur le bandeau après la prise) et non écoutées.
- Navigateur en français pour les bulles de validation natives (constat 6).
- Cartes « contact réservée » et « fiche » (pas de SIRET dans les données fictives), et les refus `reprise_equipe`, `deja_prise`, `non_prenable` en situation réelle (une adresse forgée affiche le texte générique car l'état lu ne colle pas : comportement voulu par `lecture-resultat.ts`).
- Build complet de la CI et gate `bundle:apporteur` à sa vraie mesure ; Lighthouse.
- Aucun e-mail, aucune production : bac à sable local seulement.
