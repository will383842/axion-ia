# Relecture PR #4144 — carte « appel réel » branchée dans l'espace apporteur

**Verdict : À CORRIGER** (un défaut bloquant d'exactitude et d'écran novice, état « essai » ; le reste est bon avec réserves).

- Tête relue : `86d0e76987adab3ca96b6721e6c01aab1e586462` (attendue 86d0e769 : conforme). Base : `claude/lecteurs-regime-appel` (`e53465ec`).
- Apport propre relu : commits `8c196ece77` (lecture et vues) et `86d0e76987` (tests), sous `demandes/` et `_v10/`, plus ce qu'ils appellent (`appel-vue.ts`, `CarteAppel.tsx`, `appel-actions.ts`, `gestes.ts`, `lecture-resultat.ts`, `masque-coordonnees.ts`, `IlotAppel.tsx`).
- Aucune correction faite. Aucune action refusée pendant la relecture.
- Contexte qui limite le risque : aucun écrivain du régime `appel_v4` n'existe (`src/server/equipe/demandes/garde.ts:106`) et le moteur des gestes répond toujours « indisponible » (`demandes/appel/gestes.ts:17`). Aucun client réel n'est donc touché tant que ces deux pièces n'arrivent pas.

## Bloquant

### B1. État « essai » : le délai rallongé n'est jamais expliqué, et un second essai ne peut plus être noté
- `demandes/appel/construire-appel.ts:37` pose toujours `finInitiale: null`.
- Dans `appel-vue.ts`, `premierApres` exige `finInitiale !== null`. Après un premier essai, la vue vaut donc toujours `essai: "premier_avant"`, et `lien.essai` reste faux pour toujours (`appel-vue.ts:155`).
- `CarteAppel.tsx:127` n'affiche la phrase « Essai noté. Vous avez jusqu'à … » que si `v.finInitiale` est posé. Résultat : aucune phrase.
- La capture `essai.png` le montre : « Essai noté », un délai, mais aucune phrase qui dise que le délai a été repoussé, et le lien « J'ai essayé, pas de réponse » a disparu. L'apporteur ne peut plus noter un second essai, et le refus `essai_trop_tot` ne peut plus donner son heure précise (il retombe sur le texte de repli).
- **Correctif** : lire `finInitiale` en base, ou à défaut afficher `T.essai1(v.fin)` dès que `v.essai === "premier_avant"` même sans `finInitiale`, et ouvrir le lien du second essai selon une règle qui ne dépende pas d'une valeur jamais lue. Ajouter un test de bout en bout lecture → carte à l'état essai, prolongations = 1, qui vérifie la phrase et la présence (ou l'absence voulue) du lien.

### Heure du premier essai : elle est en base
La description dit que cette heure n'est pas en base. Elle y est : le journal `TeamMemberDemandeAppel` (table `team_member_demande_appels`, migration `20261218100000_demandes_appel_reel`, déjà sur `main`) porte `faitAt` (`fait_at`, timestamptz), `nature`, `remplaceId` et `controle`. Lecture proposée, une seule requête pour toutes les demandes `appel_v4` lues, dans un try/catch qui rend une table vide en cas d'erreur, comme `lireFaitsAppel` :

```ts
const lignes = await prisma.teamMemberDemandeAppel.findMany({
  where: { demandeId: { in: idsAppel }, nature: "essai" /* valeur fermée à confirmer avec l'écrivain */ },
  orderBy: { faitAt: "asc" },
  select: { id: true, demandeId: true, faitAt: true, remplaceId: true, controle: true },
});
// écarter les lignes remplacées (id présent dans le remplaceId d'une autre ligne) et celles que le contrôle a rejetées,
// puis garder la première faitAt par demandeId.
```

⚠️ Ce journal ne donne que l'heure du premier essai. L'heure limite de départ (`finInitiale`), elle, n'est pas en base. Il faut soit la poser à l'écriture de l'essai (colonne nullable, règle app↔worker), soit la déduire de l'heure de prise et de la durée de l'option si cette durée est une constante. C'est à décider avec le lot du moteur ; d'ici là, appliquer le repli de B1.

## Réserves (à corriger, non bloquantes seules)

### R1. Une seule clé d'envoi pour les quatre formulaires d'une carte
`CarteAppelEspace.tsx:40` tire un seul `randomUUID()`, transmis à prendre, contact, essai et message (lignes 54, 64, 75, 86). L'index unique `(demande_id, cle_envoi)` du journal porte sur l'essai ET le contact. Si une page restée ouverte, ou revenue par le bouton Retour, envoie un contact avec la clé déjà prise par un essai, le moteur pourra le lire comme un envoi rejoué et répondre « Déjà enregistré » sans rien noter.
**Correctif** : une clé par formulaire (`randomUUID()` dans chaque emplacement), et un test qui vérifie que les clés diffèrent.

### R2. Contact déjà noté : l'écran reste lisible, mais il est faux pour l'apporteur
`construire-appel.ts:47` rend « inconnu ». `lecture.ts:323` vide alors aussi les champs à plat. La carte affiche « Axion-IA.com s'en occupe » (`CarteAppel.tsx:255`). Aucune donnée ne sort, donc c'est sûr. Mais l'apporteur qui vient de parler au client lit qu'on lui a retiré la demande, et il perd le numéro pendant la réservation, alors que `coordonneesMasquees` l'autorise.
**Correctif** (lot suivant) : lire le contact dans le journal pour rendre l'état `contact` déjà prévu par `appel-vue.ts`. En attendant, pour `inconnu` après un contact, un texte neutre du type « C'est noté. Axion-IA.com regarde cette demande. » plutôt que le texte de reprise.

### R3. Clics sans résultat visible
`appel-actions.ts:106-116` rend `null` sans redirection si le débit est dépassé, si le lien n'est plus valable, ou si la demande n'est pas à la personne. Le bouton repasse de « Un instant… » à son libellé, et rien n'apparaît. Le code vient de `main`, mais cette PR est la première à le rendre cliquable.
**Correctif** : quand le dossier a été relu par son lien, rediriger vers `?refus=indisponible&demande=…`. Pour le débit dépassé, faire le contrôle du débit après la relecture du dossier, ou rendre un refus générique sur la même adresse.

### R4. Texte d'en-tête de l'ancien régime au-dessus de la carte
Les captures (`a-prendre.png`, `prise.png`) montrent au-dessus de la carte : « Vous pouvez rappeler le client vous-même jusqu'à l'heure indiquée… C'est une possibilité, pas une obligation » (`textes-demandes.ts:11,15`). Pour une demande à prendre, c'est « Je prends » d'abord : les deux consignes se contredisent pour un novice.
**Correctif** : quand au moins une demande a `appel`, remplacer cet en-tête par une phrase du type « Appuyez sur « Je prends », puis appelez le client avant l'heure indiquée. »

### R5. Petites lisibilités mobiles (captures 390 px)
- Le message du client s'affiche sans étiquette (`CarteAppel.tsx:40`) : ajouter « Son message : ».
- Le numéro s'affiche collé (« Appeler 0600000000 ») : le grouper par deux chiffres pour l'affichage, sans toucher au lien `tel:`.
- « J'ai parlé au client » n'occupe pas toute la largeur, alors que « Je prends » oui : à aligner.

### R6. La rubrique dépend de trois colonnes nouvelles
`lecture.ts:195-197` lit `appelProlongations`, `siretOrigine` et `siren` dans la requête principale. Si la migration n'était pas passée, la rubrique entière tomberait en état d'erreur, y compris pour les demandes hors régime. La migration est sur `main` depuis #4042, donc le risque est faible. Le vérifier en production (`prisma migrate status`) avant de fusionner.

## Les trois angles

### 1) Données — conforme
- Masque unique : `construireAppel` réapplique `coordonneesMasquees` (`construire-appel.ts`, `visibles`). `lecture.ts:323` vide les champs à plat dès que la carte n'a pas de coordonnées. Les deux vues lisent les mêmes champs.
- Avant la prise (`appelPrisAt` vide), à l'heure pile (`maintenant >= appelJusquAt`), après reprise, contact noté (« inconnu »), état hors liste : rien, ni dans la carte ni dans les champs à plat. Tests 1, 3, 4, 6, 7 et 9 de `lecture-appel.spec.ts`.
- Autre apporteur : la requête filtre sur `apporteurId` (test 5), et les gestes revérifient l'appartenance côté serveur (`appel-actions.ts:112-116`).
- Erreur de lecture : `lireDemandesPourEspace` lève, la page passe en état d'erreur (`page.tsx`), et `sansCoordonneesClient` retire aussi `appel.coordonnees` (`garde-lecture.ts`, test 14).
- Composants client : `Echeance` reçoit des enfants déjà rendus par le serveur, qui ne contiennent les coordonnées que lorsqu'elles sont visibles. `FeuilleContact` ne reçoit le nom qu'à ce moment-là. Aucune trace écrite au journal : les `catch` sont muets.
- Faits d'avant la prise : origine `suggestion` ou `equipe` seulement, SIREN à 9 chiffres, `statutDiffusion === "diffusible"`, sans opposition ni désinscription, valeurs prises dans des listes fermées, besoin toujours `null` (`construire-appel.ts`, `faitsDepuisEntreprise` ; tests 11 à 13).

### 2) Exactitude
- Interrupteurs éteints, aucune demande `appel_v4` : rendu identique. `appel` est absent (`...(appel ? { appel } : {})`), les champs à plat sont calculés avec les mêmes expressions, et la page rend toujours le même 404 (`page-appel-eteint.spec.tsx`). Seul changement : une requête `count` de plus dans ce cas, sans effet sur l'écran.
- Heure du premier essai : voir B1 et la section qui le suit.
- Poids JS : mesuré sur un build `next build --webpack --experimental-build-mode compile` de la tête, puis `pnpm bundle:apporteur` : `/apporteur/dossier/[id]/[jeton]/demandes` **135,2 Ko ≤ 137,7 Ko** (mesure de référence 132,7 Ko, soit environ +2,5 Ko pour l'îlot `IlotAppel`). C'est vert. Le commentaire « AUCUN JavaScript client nouveau » de `CarteAppelEspace.tsx` est donc inexact pour cette page (l'îlot y entre pour la première fois) ; c'est sans gravité.
- Double envoi : le bouton est désactivé pendant l'envoi (`useFormStatus`), la clé d'envoi est unique en base pour l'essai et le contact, et la prise ne compte qu'une fois. Voir R1 pour la clé partagée entre formulaires.
- `error.tsx` (bouton « Réessayer ») : inchangé par la PR. La prop `retry` existe bien dans la version de Next installée (`node_modules/next/dist/client/components/error-boundary.js`). Les gestes ne lèvent jamais (`lancer` attrape tout), donc ils n'arrivent pas jusqu'à cette page d'erreur.

### 3) Apporteur novice (captures `captures/appel-espace`, 390 px)
- Un seul bouton plein par carte (« Je prends », puis « J'ai parlé au client ») : conforme. Verbes simples, délai en clair (« Jusqu'à aujourd'hui 18 h », « dans 8 h 00 ») : conforme. Aucun mot juridique ou technique dans la carte : conforme.
- Résultat après chaque clic : un bandeau sur la bonne carte, avec le focus posé dessus, pour tous les codes connus. **Manquant** dans les cas de R3, et après un essai une fois la page rechargée (B1).
- État échu (`echue.png`) : clair.

## Tests réellement joués (à la tête, `NODE_OPTIONS=--max-old-space-size=13000`, après `pnpm prisma generate`)
- `pnpm vitest run 'src/app/apporteur/dossier/[id]/[jeton]/demandes' 'src/app/apporteur/dossier/[id]/[jeton]/_v10' src/lib/equipe` : **147 fichiers, 2 371 tests, tous verts.**
- `pnpm vitest run <appel-actions-non-branchees.spec.ts> tests/unit/apporteur` : **8 fichiers, 45 tests, verts.**
- `next build --webpack --experimental-build-mode compile` (adresses de base et Redis factices, comme en CI) puis `pnpm bundle:apporteur` : vert (chiffres ci-dessus).
- Non joués : types (`tsc`), ESLint, Playwright, `bundle:check`.

Aucun test ne couvre B1 (lecture → carte à l'état essai), ni les clés distinctes par formulaire (R1).
