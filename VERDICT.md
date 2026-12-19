# Verdict de relecture : PR #4096 (lot 8, RGPD du journal des appels)

BON AVEC RÉSERVES

Relecture « données personnelles et sécurité » du seul commit propre de la PR, `1bb7251c54` (branche
`claude/rgpd-journal-appels`, empilée sur #4042, jugée par `git diff origin/claude/lot1-migration-appel-reel...`).
La PR n'a pas été modifiée. Relu le 2026-12-19.

## Contrôles joués

| Contrôle                                                      | Résultat                                                                                  |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `tsc --noEmit` (projet entier)                                | vert                                                                                      |
| `eslint` sur les 18 fichiers `.ts` touchés                    | vert                                                                                      |
| `vitest` sur les fichiers touchés                             | 14 fichiers, 128 tests, vert                                                              |
| Migration dans le diff                                        | aucune (aucun fichier `prisma/`)                                                          |
| Tests d'architecture (suppression, statistique par apporteur) | mordent : un `deleteMany` et un `groupBy` ajoutés à la main les font tomber tous les deux |

## Mutations (8 jouées, 6 tuées, 2 survivantes)

| Mutation                                                                    | Issue      |
| --------------------------------------------------------------------------- | ---------- |
| Lecture des fiches déplacée APRÈS l'anonymisation                           | tuée       |
| Borne de longueur retirée avant chiffrement                                 | tuée       |
| Filtre `regime: "appel"` retiré de l'export client                          | tuée       |
| `controleMotif` ajouté à la sélection de l'export client                    | tuée       |
| Neutralisation des demandes liées à la présentation retirée                 | tuée       |
| `controleMotif` retiré de la neutralisation                                 | tuée       |
| Mise à l'écart de la campagne : TOUTE panne avalée (au lieu de P2021/P2022) | **survit** |
| Export apporteur, journal : TOUTE panne avalée (au lieu de P2021/P2022)     | **survit** |

## Conforme à l'attendu

- Export client : demandes au régime « appel » (état, échéance, prolongations, date de prise) et lignes du journal,
  personne jointe et note déchiffrées par `dechiffrerParoleOuNull` ; ni apporteur, ni `saisi_par`, ni `auteur`, ni
  `controle_*` dans la sélection (vérifié par test et par mutation).
- Export apporteur : `where: { apporteurId: a.id }` seulement ; client et personne jointe rendus par des constantes de
  masque, jamais lus.
- Effacement : `updateMany` qui met `note`, `personne_jointe` et `controle_motif` à NULL ; aucune suppression ;
  identifiants des fiches lus AVANT l'anonymisation ; demandes mises à l'écart avec le motif « effacement ».
- Tolérance limitée à P2021/P2022 dans l'effacement (vérifié par test : une autre panne remonte).
- Un seul module d'écriture (`parole-appel.ts`) : texte borné puis chiffré par `chiffrerParole`, qui lève sans clé.
- Deux conteneurs : aucune route ni file n'appelle les effaceurs (procédure manuelle, garde existante) ; l'export tourne
  dans l'app et tolère une table ou colonne absente ; aucune forme de tâche ni énumération partagée n'est changée.

## Réserves, avec correction exacte

### R1. Échec partiel de l'effacement : le journal peut devenir inatteignable (à corriger avant le premier écrivain)

Preuve : dans `eraseSubmissionsForEmail` (`src/lib/rgpd-erase.ts`), `neutraliserAppelsDesDemandes` est appelée APRÈS
`submission.updateMany`, qui remet `contactEmailHash` à NULL et remplace `contactEmail`. Si la neutralisation lève (panne
autre que P2021/P2022, que le code remonte à raison), une seconde exécution de la procédure ne retrouve plus aucune
fiche : les textes du journal restent, sans chemin pour les atteindre.

Correction : appeler la neutralisation juste après la lecture des fiches, AVANT l'anonymisation :

```ts
const fiches = await prisma.submission.findMany({ where: ouFiche, select: { id: true } });
if (fiches.length > 0) {
  await neutraliserAppelsDesDemandes({ submissionId: { in: fiches.map((f) => f.id) } });
}
const result = await prisma.submission.updateMany({ where: ouFiche, data: { … } });
```

et ajouter au test d'ordre : `teamMemberDemandeAppel.updateMany` avant `submission.updateMany`.

### R2. Demande atteignable par l'empreinte d'affectation seulement

Preuve : une demande dont la fiche n'a pas d'empreinte (ligne antérieure au remplissage rétroactif) mais dont
`affectation_empreinte_email` correspond n'est pas désignée par `submissionId` ; la même fonction remet ensuite cette
empreinte à NULL, ce qui supprime le dernier chemin vers ses lignes du journal.

Correction : lire les demandes une fois, avant toute écriture, et passer leurs identifiants :

```ts
const demandes = await prisma.teamMemberDemande.findMany({
  where: {
    OR: [
      { submissionId: { in: idsFiches } },
      ...(lookupHash ? [{ affectationEmpreinteEmail: lookupHash }] : []),
    ],
  },
  select: { id: true },
});
// puis neutraliserAppelsDesDemandes({ id: { in: demandes.map((d) => d.id) } })
```

(lecture dans le même `try` tolérant P2021/P2022).

### R3. Export apporteur : déchiffrement hors du module unique

Preuve : `src/lib/rgpd-reseau-apporteur.ts` déchiffre la note du journal par `decryptPii(x.note)`, alors que l'écriture
passe par `chiffrerParole`. Même format aujourd'hui, mais sans clé `decryptPii` rend un substitut en silence là où
`dechiffrerParole` lève : l'apporteur recevrait un export faux sans que personne ne le voie.

Correction : `import { dechiffrerParoleOuNull } from "@/lib/chiffrer-parole";` et `note: dechiffrerParoleOuNull(x.note)`.

### R4. Deux tests aveugles (mutations survivantes)

- `rgpd-erase-journal-appels.spec.ts` : ajouter un cas où `teamMemberDemande.updateMany` (mise à l'écart) rejette
  P2021 puis P2022 (l'effacement aboutit) puis une panne quelconque (elle remonte).
- `rgpd-appel-export-apporteur.spec.ts` : ajouter un cas où `teamMemberDemandeAppel.findMany` rejette une panne sans
  code : `exporterReseauApporteurPour` doit rejeter.

### R5. Mise à l'écart de la campagne : trace incohérente si la demande était déjà écartée

Preuve : l'`updateMany` réécrit `campagne_exclue_at` et `campagne_exclue_motif` mais laisse `campagne_exclue_par` d'une
mise à l'écart antérieure : la ligne dit « écartée par tel administrateur, motif effacement ».

Correction : `data: { campagneExclueAt: new Date(), campagneExclueMotif: "effacement", campagneExcluePar: null }`.

### R6. Condition à écrire pour le premier écrivain du journal (non bloquant pour cette PR)

L'export apporteur rend la note de toute ligne portant son identifiant. Si une ligne est saisie par l'équipe au nom de
l'apporteur (`saisi_par` rempli), sa note est une note interne. Le premier écrivain doit trancher : soit filtrer
`saisiPar: null` dans l'export apporteur, soit garantir que l'équipe n'écrit jamais de note sur une ligne d'apporteur.
À ajouter au tableau de `docs/rgpd/demandes-garde.md`.

## Hors de cette PR (préexistant, pour mémoire)

Le repli `contactEmail: email` de `eraseSubmissionsForEmail` compare l'adresse telle quelle ; la recherche par empreinte,
elle, normalise la casse. Une fiche ancienne en clair, sans empreinte, saisie avec une casse différente n'est pas
atteinte, ni son journal. Préexistant, non introduit par #4096.

## Conclusion

Le lot tient sa promesse sur le fond : aucune suppression, aucune fuite entre client et apporteur dans la sélection des
champs, tolérance de migration bornée, aucune migration. R1 et R2 doivent être corrigées avant qu'un écrivain du
journal ne soit fusionné ; R3 à R5 sont courtes et peuvent suivre dans la même PR.
