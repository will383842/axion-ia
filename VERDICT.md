BON AVEC RÉSERVES

# Relecture #4094 — carte et feuilles « appel réel » (tête a94de863)

Relecteur Sonnet. PR non modifiée. Dossier `src/app/apporteur/dossier/[id]/[jeton]/demandes/appel/` + variante `lien` de `_v10/blocs/Feuille.tsx`. Non branchée (aucune page ne l'importe).

## Contrôles

| Contrôle | Résultat |
| --- | --- |
| prettier --check (14 fichiers) | vert |
| eslint (14 fichiers) | vert, 0 message |
| tsc --noEmit | 0 erreur dans les fichiers de la PR. Le run complet sort en erreur (5 671) uniquement parce que le client Prisma n'est pas généré dans ce dossier de relecture (`prisma/generated/client` introuvable) : bruit d'environnement, aucun message ne cite `demandes/appel` ni `Feuille.tsx`. |
| vitest du dossier `appel` | 105/105 verts (53 + 35 + 17) |
| 7 mutations | 6 tuées, 1 survivante (M5) |
| Poids de l'îlot client | `IlotAppel.tsx` seul fichier `"use client"` du dossier ; empaqueté (esbuild, minifié, react/next externes) : 2,0 kB, 1,2 kB gzip ; `TEXTES_APPEL` (gros objet) est bien éliminé (0 occurrence de « Sans réponse » dans le paquet). Mesure à l'esbuild, pas au `next build` : à reconfirmer par `pnpm bundle:check` quand la carte sera branchée. |
| Captures 360 px | NON JOUÉ : la PR n'en contient pas, aucune route ne rend la carte, et un rendu fidèle demande le CSS Tailwind du site. À fournir avant le branchement. |

Mutations (rejouées sur le dossier `appel`, puis annulées) :
1. Bouton principal même en lecture seule : tuée.
2. Coordonnées rendues à l'état « offre » : tuée.
3. Coordonnées gardées 1 h après l'heure (pris/essai) : tuée (3 tests rouges).
4. Lien « Appeler » en lecture seule : tuée.
5. **`min-h-[48px]` → `min-h-[40px]` dans `Secondaire` : SURVIVE** (105 verts). Aucun test ne protège la zone de 48 px (voir C4).
6. Bloc « délai » retiré aux états pris/essai : tuée.
7. `FocusBandeau` ne pose plus le focus : tuée.

## Conforme (preuve)

- **Un seul bouton plein par carte** : `principal` vaut `prendre` (offre) OU `contact` (pris, essai), `null` sinon et `null` en lecture seule (`peutAgir=false`) ; tout le reste est lien souligné (`Feuille variante="lien"`, `Secondaire`). Essai et message sont en lien, contact en bouton plein.
- **Aucune coordonnée avant la prise ni après l'heure** : `vueCarteAppel` ne renseigne `coordonnees` qu'aux états pris/essai (`m < fin`) et contact ; l'état « offre » et tout état fermé passent par `fermee(...)` avec `coordonnees: null` (mutations 2 et 3 tuées).
- **Verbes simples** : « Je prends », « J'ai parlé au client », « J'ai essayé, pas de réponse », « Appeler », « Écrire au client », « Noter mon essai », « Enregistrer ».
- **Zones tactiles** : tous les liens, boutons, `summary`, étiquettes de choix et champs ont `min-h-[48px]` (bouton d'envoi 56 px) ; le bouton « Fermer » de la feuille 48 × 48.
- **Clavier / lecteur d'écran** : feuilles en `popover` natif (Échap, focus rendu), `fieldset/legend/label` natifs, `details/summary`, icônes `aria-hidden`, bandeau `role=status|alert` avec `tabIndex=-1` et focus posé par `FocusBandeau` ; le décompte n'est jamais annoncé, seul « Trop tard » l'est.
- **Hors connexion** : `BoutonEnvoi` n'envoie pas, garde la saisie et affiche « Pas de connexion. Rien n'a été envoyé. Réessayez. ».
- **Un seul composant client** : voir poids ci-dessus.

## Constats

### C1 — Le décompte n'est branché nulle part (réserve, à fermer au branchement)
`Echeance` (compte à rebours, bascule « Trop tard » à l'heure, un seul `router.refresh()`) est exportée par `IlotAppel.tsx` mais `CarteAppel` ne l'utilise pas : `grep -rn Echeance` ne la trouve que dans `IlotAppel.tsx` et ses tests. La carte affiche « dans 1 h 05 » figé au moment du rendu et les boutons restent là après l'heure ; la carte ne change qu'au rechargement. Le commentaire de `Delai` dit « texte statique », mais le commentaire d'en-tête de l'îlot promet l'inverse. Correction : dans `CarteAppel`, envelopper `<Delai/>` et les gestes d'action (états offre, pris, essai) dans `<Echeance finMs={appel.fin.getTime()} etapeMs={…} maintenantServeurMs={maintenant.getTime()} texteInitial={…}>`, ou écrire dans la PR de branchement que c'est fait là ; sans cela, le critère « délai restant en clair à chaque état » n'est tenu qu'à l'instant du rendu.

### C2 — Un refus peut ne rien afficher (réserve : « résultat visible après chaque geste »)
`bandeauResultat` renvoie `null` quand le code de refus ne colle pas à l'état affiché. Vérifié par exécution : `{refus:"indisponible"}` sur une carte « trop_tard » → `null` ; `{refus:"essai_trop_tot"}` sur une carte « offre » → `null`. Cas réel : l'horloge du serveur et celle de l'action divergent de quelques secondes, le geste est refusé, la carte se réaffiche sans bandeau ni annonce. Correction : en dernier recours (`return null` final et branches de cohérence), rendre `alerte(texteEtatFerme(v.etat) ?? TEXTES_APPEL.refus.indisponible)` pour tout `refus` valide ; ajouter un test « chaque code de refus rend un bandeau sur chacun des dix états ».

### C3 — « Écrivez-nous » sans moyen d'écrire (réserve)
`lienEcrire` est facultatif : sans lui, `PhraseEcrire` rend le texte « Une erreur ? Écrivez-nous. » sans lien ni adresse. Un apporteur novice ne sait pas comment. Correction : rendre `lienEcrire` obligatoire pour les états `contact` et `trop_tard` (type), ou, à défaut, supprimer la phrase tant que le lien n'existe pas.

### C4 — Zone de 48 px non gardée par un test (réserve, mutation survivante)
Mutation 5 : passer `Secondaire` à 40 px ne casse aucun test. Les enfants (liens, bouton de feuille) portent aussi `min-h-[48px]`, donc le risque réel est faible, mais rien ne l'impose. Correction : un test qui lit la classe `min-h-[48px]` sur chaque `a`, `button`, `summary` et `label` de la carte et des trois feuilles.

### C5 — Coordonnées de l'état « contact » sans limite de temps (question à trancher)
`vueCarteAppel` (cas `contact`) affiche toujours les coordonnées, même quand `reserveeJusqua` est passée (vérifié : réservation échue le 01/02, coordonnées rendues). Si « après l'heure passée » inclut la fin de la réservation, il faut comparer à `maintenant`. Sinon, l'écrire. Correction proposée : n'afficher les coordonnées en `contact` que si `suite !== "reservee"` ou `m < reserveeJusqua`.

### C6 — Pas de délai à l'état « client joint » (réserve mineure)
Aux états `contact` (suites « fiche_a_completer » et « a_trancher »), la carte dit « Axion-IA.com complète la fiche… Rien à faire » / « …vous répond » sans dire quand. Correction : « Réponse sous 1 jour ouvré » (ou la durée réelle), ou « Rien à faire. Pas de délai pour vous. ».

### C7 — Doublon de délai à l'état « pris » (nit)
Le bloc « Jusqu'à aujourd'hui 18 h / dans 2 h » et la phrase « Appelez le client avant 18 h » disent deux fois la même chose. Garder le bloc, raccourcir en « C'est à vous. Appelez le client. ».

## Textes relus comme un apporteur novice

À changer (mot technique, juridique ou flou) :
- « Je certifie que cet échange a eu lieu. » → **« Je confirme que j'ai bien parlé à ce client. »** (formule d'attestation).
- « Action impossible depuis cette vue. » (`refus.emprunt`) → **« Vous ne pouvez pas faire cela ici. »** (« vue » est un mot de développeur).
- « Il manque une réponse. Ouvrez la fiche et complétez-la. » → **« Il manque une réponse. Répondez à toutes les questions, puis envoyez. »** (quelle fiche ?).
- « Axion-IA.com complète la fiche de l'entreprise. Rien à faire de votre côté. » → **« Axion-IA.com s'occupe de la suite. Vous n'avez rien à faire. »**.
- Étiquette « Client joint » → **« Client appelé »** (« joint » est un mot du métier).
- « L'entreprise est réservée pour vous jusqu'au 17/02/2027. » → **« Cette entreprise reste à vous jusqu'au 17/02/2027. »**.
- Étiquette « Pris en charge par Axion-IA.com » (états reprise, inconnu, non prenable) : trois états différents, même mot ; acceptable, mais « Axion-IA.com s'en occupe » est plus court et plus clair.
- Étiquette « Terminée » pour « trop tard » : « Délai passé ».
- « Essai noté » comme étiquette : « 1 essai noté » ; le novice ne sait pas combien il lui en reste.
- « Le numéro est faux » : « Mauvais numéro ».

Bons en l'état : « Une entreprise attend un appel. », « Sans réponse de votre part, Axion-IA.com l'appelle. », « Trop tard : l'heure est passée. », « Cela ne change rien pour vos autres demandes. », « Message envoyé au client. », « Pas de connexion. Rien n'a été envoyé. Réessayez. ». Aucune formule de pression ou de sanction relevée. Aucun mot juridique ni technique en dehors de ceux ci-dessus.

## Verdict

Structure, règles de coordonnées, bouton unique, accessibilité native et poids de l'îlot sont conformes et protégés par des tests (6 mutations sur 7 tuées). Avant le branchement : brancher `Echeance` (C1), garantir un bandeau pour tout refus (C2), rendre le lien « Écrivez-nous » obligatoire (C3), protéger les 48 px par un test (C4), trancher C5, corriger les textes listés, fournir les captures 360 px.
