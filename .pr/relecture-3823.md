# Relecture PR #3823 (`feat/page-provisoire`) — partie A, PR 3 à 9

Périmètre : `git diff e8103bf04f..origin/feat/page-provisoire` (11 commits, `be82e2f3`), le socle n'est pas relu ici.
Référence : `.pr/conception-page-provisoire.md` (branche `verdict/conception-page-provisoire`).
PR en brouillon. « Gate A · per-commit » est verte ; les deux verdicts sont rouges, ce qui est normal pour un brouillon.

## VERDICT : À CORRIGER

### À corriger avant de passer la PR en « prête »

1. **L'accord n'est retiré que par le geste de la console, et le filet quotidien peut recréer une page retirée.**
   - `retirerAccordProvisoire` n'est appelé que par `retirerPageEtCouperLesDemandes`.
   - Deux cas ne le retirent pas :
     - « Oui, retirer ma page web » (`ma-page/actions-v2.ts:505`, motif `personne`) ;
     - l'effacement de la fiche (`retrait/retrait.ts:484`, `teamMember.delete`).
   - Dans ces deux cas, l'accord garde `retireAt = null` et aucun `ConsentEvent` « optout » n'est écrit.
   - Une fois la fiche effacée, `rattraperPagesProvisoires` trouve un accord actif, un dossier `signe` et aucune fiche. Il **recrée donc la page** au passage suivant, contre la volonté de la personne. C'est un problème de RGPD et de retrait.
   - Correction : appeler `retirerAccordProvisoire` dans `retirerPageEquipeDeLApporteur` (tous motifs) et dans l'effacement. Le filet doit aussi ignorer un dossier dont une fiche a déjà existé (événement `provisoire.creee` ou redirection).
2. **Le socle (`edf731eb`) ajoute à `etatPublic` deux entrées facultatives, `accordRetireAt` et `preavisOuvert`, que cette PR ne passe pas.**
   - Les deux appels de `src/lib/equipe/provisoire-lecture.ts` (l. 81, page, et l. 163, carte) ne les fournissent pas.
   - La fusion ne crée aucun conflit (`merge-tree` propre) et le code compile : c'est justement ce qui rend l'oubli silencieux.
   - Conséquence : un préavis ouvert par la Société, ou un accord retiré, laisse la page et le point de carte en ligne. D9 demande le contraire.
   - `resilieAt` est déjà lu (l. 79) mais n'est pas utilisé.
   - Correction : lire `apporteurPageProvisoireAccord.retireAt` et passer `preavisOuvert: resilieAt !== null` (ou utiliser l'exclusion `preavis`), aux deux endroits, et ajouter un test par cas.
   - Le renommage `entrepriseDejaCliente` → `entrepriseDejaClienteALaReception` (D13 = date de réception) ne demande **rien** ici : la PR n'appelle pas `evaluerAffectation`.
3. **Adresse figée avec la ville (D4) : la ville reste dans l'URL après qu'elle a été retirée.**
   - `page-equipe.ts:352` fige l'adresse dès la mise en ligne provisoire.
   - Si la personne a choisi sa ville à la signature puis la décoche dans « Ma page », la page n'affiche plus la ville, mais l'URL `prenom-ville` reste publique. De plus, `publier.ts` refuse alors la mise en ligne (`slug_ville_non_consentie`).
   - D4 prévoit ce cas : l'ancienne adresse passe dans `previousSlugs` (redirection 308), puis l'adresse est recalculée sans la ville. Ce n'est pas implémenté.

### Avant d'allumer les interrupteurs (pas bloquant pour fusionner éteint)

4. **Promesses publiques pas encore tenues.**
   - **Politique de confidentialité** : `legal.ts` n'est pas mis à jour (textes FR et EN en attente dans `page-provisoire-textes.ts`), alors que le formulaire « Écrire à » y renvoie.
   - **« Je peux retirer cette page… depuis mon espace »** : ce retrait n'existe pas pour une page provisoire, en dehors de « Ma page » (voir le point 1). Le jeton de retrait est aléatoire et n'est remis à personne.
   - **D8 (90 jours)** : la page est seulement **masquée** par `etatPublic`. Il n'y a ni retrait, ni e-mail, ni expiration du cache de la carte (`carte-collaborateurs`). Le même cache garde aussi les points si on éteint `provisoire_sur_carte` après l'avoir allumé.
   - **Phrase « transmis à personne d'autre »** (`TEXTES_ECRIRE_A_PROVISOIRE.mention`) : elle devra changer si D18 (partie B) affecte ces demandes.
5. **Un effet en ligne dès la fusion, sans interrupteur : le geste « Retirer la page et couper les demandes ».**
   - Il apparaît sur tout dossier signé qui a une fiche, y compris une page **validée** (`BlocPageProvisoire`, onglet Fin). Le retrait est réservé à un administrateur et la conception le veut (D9), mais il échappe aux interrupteurs.
   - Le motif `blocage` n'est pas réversible, contrairement à D10 :
     - il n'existe aucun geste pour débloquer ;
     - `withdrawnBy = blocage` exclut l'invitation à « Ma page » pour toujours (`page-equipe-eligibilite.ts:99`).
   - À décider : le mettre derrière `equipe.page_provisoire`, ou ajouter « Débloquer ».

### Ce qui est conforme

- **Case facultative** : non cochée au départ, hors `ACCEPTATIONS`. Elle est ignorée côté serveur si l'interrupteur est éteint, même si le navigateur l'envoie. Le lieu est revalidé avant la signature : département choisi, jamais déduit du registre ; commune unique dans le département, sinon refus. La preuve est enregistrée (IP hachée, navigateur, SHA-256 du texte) avec une ligne `ConsentEvent`.
- **Création** : refusée si un interrupteur est éteint, sans accord, sans dossier signé, en préavis, ou si une fiche existe déjà. Elle reste non bloquante. Elle utilise un avatar (pas de photo), ne lance pas d'IndexNow et n'envoie aucun e-mail. Les coordonnées sont arrondies à 2 décimales et le module ne charge ni `server-only` ni `next/cache` (il tourne aussi dans le worker).
- **Référencement** : `noindex, follow`, canonique sur elle-même. Le JSON-LD est réduit, sans FAQ ni photo. La page reste hors plan du site et hors `llms` (filtre `publie`). Le mot « provisoire » n'apparaît nulle part au public (D6).
- **Routage** : le motif `non_envoye_page_provisoire` est testé juste après l'interrupteur, puis la demande est reprise par `reprendreSansFenetre`. Aucune coordonnée n'est transmise. Les textes du formulaire sont adaptés, et le bouton garde son libellé (D7).
- **Validation** : à la publication, `provisoireEnLigneAt` repasse à `null`, l'adresse est conservée et toutes les gardes de `publier.ts` restent en place.
- **Interrupteurs éteints** : pas d'autre effet public que le point 5.
