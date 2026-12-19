# relecture #4103 (gabarits dormants de la règle « appel réel »)

Tête relue : e3641cca0562357fbb88b073905468fa990c3098 (branche claude/gabarits-appel).

## Verdict : À CORRIGER (avant le premier émetteur ; rien ne part aujourd'hui, donc rien d'urgent)

Deux trous dans la relecture au départ (A3 et A7) : la règle « l'e-mail ne part pas si la demande a changé d'état » n'est pas tenue pour ces deux gabarits. Le reste est conforme.

## Contrôles

- `tsc --noEmit` : propre.
- Vitest `src/lib/email`, `src/server/email`, test du worker « gabarit inconnu » : 174 fichiers, 7378 tests verts.
- Rendu de `contact-confirmed` sans champ `appel` (3 charges valides, 3 charges `appel` illisibles ou en `v: 2` ou sans prénom, en fr et en en = 12 rendus) comparé à `origin/main` : objet et HTML **identiques** (comparaison directe, pas seulement les empreintes figées du test).
- `_layout.tsx` : aucune ligne modifiée.
- Aucun émetteur : les 11 noms sont dans `GABARITS_DORMANTS` (lus depuis `demande-appel-noms.ts`) et la garde « aucun gabarit orphelin » passe. Un worker qui ne connaît pas le nom reporte le job (mécanisme existant) ; le nom est dans le registre des gabarits connus et dans `EmailJobName`.
- Échappement : les valeurs saisies passent par `<Text>` de React (échappées), bornées en longueur, sans saut de ligne ; le lien du bouton est refusé s'il n'est pas en https.
- Mots : aucun « Grenoble », « aucun gain garanti » ni mention d'une vérification du collaborateur dans les gabarits ; « Axion-IA.com » écrit en entier partout.

## Écarts

1. **Moyenne : A3 `demande-appel-coordonnees` part même si la demande a changé** (relecture-au-depart.ts, `reglesCoordonnees`, l. 807). Seul le délai est relu. Sonde réelle : demande reprise par Axion-IA.com, demande non prise, ou demande d'un autre apporteur, avec un délai encore ouvert → retour `null`, l'e-mail part et dit « vous avez pris la demande, ses coordonnées sont dans votre espace ». Il faut relire au minimum : demande encore à cet apporteur, état « pris », pas de reprise.
2. **Moyenne : A7 `demande-appel-reservee` ne vérifie pas que la réservation est à ce destinataire** (`reglesReservee`, l. 831 : contrôle `appelContactId` et `affectation === "gardee"`, jamais `d.apporteurId === job.entityId`, alors que `reglesReponse` le fait). Sonde : demande gardée par un autre apporteur → l'e-mail part et dit « vous est réservée ». Aucun test ne couvre ces deux cas (les 5 mutations ci-dessous ne les touchent pas).
3. **Faible : C2 `demande-appel-client-essai` ne lit pas l'interrupteur `equipe.garde_demandes`** (`relireClientEssai`, l. 867), contrairement à A1-A9 : interrupteur éteint, l'e-mail au client pourrait partir. À trancher : voulu ou oubli.
4. **Faible : la règle des délais (18 h le même jour, 11 h avant 9 h, sinon 11 h le jour ouvré suivant) n'est pas dans cette PR.** C1 reçoit `promesse` toute faite de l'émetteur et ne contrôle que la forme (« … N h ») ; les exemples de l'aperçu sont figés. Rien à lire ici pour vérifier la règle : à contrôler dans la PR de l'émetteur. Note : « d'ici jeudi 17 décembre 12 h » se lit mal, alors que « d'ici 18 h » et « d'ici demain 12 h » passent.
5. **Faible : français.** Mots qui peuvent sonner juridiques ou administratifs pour un apporteur : « pénalité » (A1, A5, A6), « contester », « décision », « motif » (A10b), « déclaration » (A10a). Les textes se disent copiés de la fiche ; je n'ai pas la fiche, à confirmer par Will.
6. **Faible : le champ `besoin` (A1) est un texte libre du client** (borné à 400 signes) : si l'émetteur le recopie tel quel, un numéro ou une adresse saisis par le client partiraient avant la prise. À filtrer côté émetteur ; le gabarit ne peut pas le garantir.
7. Écart de doctrine, assumé dans le code : aucun `gabaritRepli` (AGENTS.md demande un repli sûr pour tout nouveau nom). Justifié par « aucun gabarit ancien n'est vrai pour ces messages » ; un worker sans le nom reporte puis échoue franchement. Acceptable tant qu'aucun émetteur n'existe.

## Mutations (arbre remis propre)

| Mutation                                 | Résultat        |
| ---------------------------------------- | --------------- |
| `v: 1` non exigée dans `verifierVersion` | tuée (12 tests) |
| lien http accepté pour le bouton         | tuée (1 test)   |
| contrôle d'opposition retiré (A1-A9)     | tuée (24 tests) |
| « heure limite changée » retiré (A5)     | tuée (1 test)   |
| C1 : `appel.v !== 1` accepté             | tuée (3 tests)  |

Aucune mutation n'a visé A3 / A7 : c'est précisément ce que le jeu de tests ne protège pas (écarts 1 et 2).
