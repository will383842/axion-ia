# Relecture Opus — PR #4034 « Heure limite d'une demande reçue avant 9 h : 11 h le jour même »

Tête relue : `ea546fa1` (brouillon). Base : `main` @ `8511a0ed`.

## Verdict : **BON** (fusionnable en l'état) — avec une correction OBLIGATOIRE avant l'ouverture de la signature de l'avenant (lot L8)

### Règle de Will vérifiée sur le code (`src/lib/equipe/garde-demande.ts:88-100`)

| Réception (Paris)                          | Branche                         | Échéance                      | Conforme |
| ------------------------------------------ | ------------------------------- | ----------------------------- | -------- |
| Jour ouvré, 00:00 ≤ h < 09:00              | nouvelle (l. 96-98)             | 11 h le jour même             | oui      |
| Jour ouvré, 09:00 ≤ h < 16:00              | inchangée (l. 93-95)            | 18 h le jour même             | oui      |
| Jour ouvré ≥ 16:00, week-end, férié        | inchangée (l. 99)               | 11 h du jour ouvré suivant    | oui      |

Bornes exactes : 08:59:59.999 → 11 h même jour, 09:00:00.000 → 18 h (testé en ms). Heures murales via
`fromParisLocalInput` : juste aux changements d'heure (cas mars/octobre 2027 testés, y compris lundi de Pâques et
1er novembre fériés). Constantes (`DEBUT_FENETRE`, `FIN_FENETRE`, `LIMITE_MEME_JOUR`, `LIMITE_LENDEMAIN`,
`RAPPEL_AVANT_MIN`) **inchangées** ; la nouvelle branche réutilise `LIMITE_LENDEMAIN` (= 11).

### Appelants de `heureLimiteGarde` (grep complet de `src`, `prisma`, `scripts`, `tests`)

Deux seulement, tous deux dans `src/server/equipe/demandes/garde.ts` (`poserGarde`) :

- l. 317 : rattachement d'un doublon (repli quand l'offre d'origine est échue) ;
- l. 323 : pose de l'offre, puis `promesseClient(gardeJusquAt)` (l. 324).

Tout le reste lit la valeur **stockée** `gardeJusquAt` et ne la recalcule jamais : rappels et passage d'échéance
(`garde.ts` / `suivi-garde.ts`), clic « Je prends cette demande » (`garde-clic.ts`), e-mail d'information
(`informer.ts:146`, `libelleLimite`), vue apporteur (`garde-vue.ts`, `VueDemandesV10.tsx`), console (`suivi-garde.ts`).
`affectation-demande-regles.ts` (`finPriorite`, 4 h ouvrées) n'appelle ni la fonction ni les constantes : non concerné.

Effets du changement sur ces consommateurs (une fois le régime ouvert) :
- rappel 60 min avant (`heureRappelAvant`) : demande reçue à 08:59 → rappel 10:00, limite 11:00 ; toujours après la
  réception, aucun rappel « dans le passé » ;
- promesse client : limite 11 h → 12 h ; même comportement que les limites de 11 h existantes (demi-journée fermée
  inchangée) ;
- caducité : la prise en charge par la Société (art. 3.5) est datée de la limite, donc **plus tôt** (jusqu'à
  ~24 h plus tôt) pour une demande reçue avant 9 h ;
- barre de progression console (`suivi-garde.ts:256-257`) : fenêtre plus courte, calcul inchangé.

### Demandes déjà en base

`regimeDemande` (`garde.ts:98-103`) rend **toujours `false`** tant que L8 n'existe pas : `poserGarde` sort en
`hors_regime` avant tout calcul, donc aucune ligne réelle n'a reçu d'échéance de ce régime. **Aucun recalcul
nécessaire.** Si une ligne existait, elle garderait son ancienne échéance (plus généreuse, jamais recalculée) :
sans danger. Pas de migration, pas de reprise de données.

### Argent, données, interrupteurs, publicité

- Commission / réservation : aucun effet aujourd'hui (régime fermé). Après L8, la seule conséquence est la date de
  caducité plus précoce décrite ci-dessus — c'est la règle voulue.
- Données : aucune écriture, aucune migration.
- Interrupteurs : aucun changé (`reglages-lecture.ts` ne modifie que le texte `effet`, console interne).
- Aucune promesse chiffrée ne devient publique : `reglages-lecture.ts` est lu par la console d'administration seule.

## Points

1. **`src/app/apporteur/dossier/[id]/[jeton]/_v10/textes-v10/avenant.ts:18` — IMPORTANT (bloquant pour L8, pas pour
   cette fusion).** « Demande reçue à tout autre moment : répondez avant 11 h le jour ouvré suivant » contredit
   désormais le moteur, et dans le sens défavorable à l'apporteur : le texte promet jusqu'au lendemain 11 h, le
   moteur rend l'offre caduque à 11 h le jour même pour une demande reçue avant 9 h. Le jour où la signature ouvre,
   l'apporteur aurait signé un délai plus long que celui appliqué. Aujourd'hui sans effet (régime fermé, signature
   « pas encore ouverte »). À trancher par Will (texte gelé) et à corriger avec `ma-page-avenant-v10.spec.tsx`
   **avant** que `regimeDemande` puisse rendre `true`. La PR le signale honnêtement.
2. **`src/lib/equipe/__tests__/garde-demande.spec.ts:47` — MINEUR.** Libellé faux : le 02/01/2027 est un
   **samedi**, pas « ven », et le cas ne teste pas un « lendemain de férié » ouvré. L'attendu (lun 04/01 11 h) est
   juste, et le vrai « lendemain de férié ouvré » est déjà couvert par « mar 02/11/2027 08:30 » (1er novembre
   férié la veille). Corriger seulement le libellé (« sam 02/01/2027 »).
3. **`src/lib/equipe/garde-demande.ts:96` — MINEUR (lisibilité).** La branche avant 9 h réutilise `LIMITE_LENDEMAIN`
   pour une limite « le jour même » : correct (11 h), mais le nom induit en erreur et lie deux règles qu'une future
   décision pourrait séparer. Une constante `LIMITE_AVANT_FENETRE = 11` (figée par le test des constantes) serait
   plus claire. Non bloquant.
4. **CI — INFORMATION.** PR en brouillon : « Gate A · couverture » et « Gate B · per-PR » rouges par construction ;
   Gate A per-commit et Gate D verts. Le verdict réel viendra au passage en « prête ».
