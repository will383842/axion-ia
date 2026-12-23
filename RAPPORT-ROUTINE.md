# Routine 2 : contrôle en ligne et répétition (23/12/2026)

Branche `claude/geo-ouverture-auto-controle`, partie de `claude/geo-vague-2` (`fc165f4b`). Aucune PR, aucune fusion.

## Fichiers (tous nouveaux)

- `src/server/cas-concrets/controle-en-ligne.ts` (module pur, `fetch` et horloge injectés)
- `src/server/cas-concrets/__tests__/controle-en-ligne.spec.ts`
- `src/server/cas-concrets/__tests__/controle-en-ligne-balisage.spec.tsx` (vrai rendu des composants)
- `scripts/cas-concrets/repetition-ouverture.mjs`
- ce rapport (à retirer par le pilote)

## Résultats exacts

- `vitest run src/server/cas-concrets` : 2 fichiers, 30 tests réussis.
- `tsc --noEmit` : code 0. `eslint` : 0 erreur, 2 avertissements (le test de balisage importe des composants de `app/`
  depuis `server/`). `prettier` : conforme.
- Suite de tests complète, couverture et Gate B : **non jouées**.

### Contrôle contre https://axion-ia.com : **non exécuté**

Le réseau de cette session refuse le domaine (403 du proxy). Aucun résultat sur la production.

### Contrôle contre le site construit en local (même code que la branche) : vert

- Vague 1 : 40 pages lues, 0 défaut.
- Vagues 1 et 2 et 11 situations : 91 pages lues, 0 défaut ; 45 adresses fermées sondées.

### Répétition (PostgreSQL 16 avec pgvector et Redis jetables)

```
réussi        1. base jetable : migrations posées, aucune ouverture déjà écrite
réussi        2. construction avec la base bouchon
réussi        3. démarrage avec la vraie base locale
réussi        4. vague 3 fermée : 404
échoué        5. ouverture de la vague 3 : la route /api/internal/cas-concrets/vagues n'existe pas (PR 1 et 2)
non exécuté   6. construction neuve et redémarrage
non exécuté   7. base coupée
non exécuté   8. vague 4 : toujours 404
```

Le code des étapes 5 à 8 n'a donc **jamais tourné** : à rejouer après assemblage des PR 1 et 2.

Lancement : `pnpm prisma:generate`, puis
`DATABASE_URL=postgresql://…@127.0.0.1:…/base_vide REDIS_URL=redis://127.0.0.1:… node scripts/cas-concrets/repetition-ouverture.mjs`

## Ce que les autres lots doivent savoir

- **Entrée** : `controlerEnLigne({ base, ouvertes, fermees, fetch, maintenant })`. `fermees` doit contenir les cinq
  cas interdits et la vague suivante : le module ne les devine pas.
- **Mention des situations** : « Exemples types, non tirés de clients réels » (au pluriel), différente de celle des cas.
- **Résultat annulé** (version du site changée) : champ `annule: true`, `vert: false`. Le worker ne doit pas l'écrire
  dans `cas_concrets.controle`, et le schéma de la PR 1 doit tolérer ou ignorer ce champ.
- **Trois passages avant alerte** : `confirmerDefauts(compteurs, resultat)` ; le worker garde les compteurs.
- **Premier 404** : `pagesOuvertesEn404(resultat)` ; le worker réconcilie puis refait le contrôle.
- **La répétition suppose** : `POST` avec `{"action":"reconcilier"}`, en-tête `x-revalidate-secret`
  (`REVALIDATE_SECRET`), réponse 503 sans base.

## Écarts au plan

- JSON-LD : en plus d'être lisible, il doit contenir le nœud de la page (`#webpage` pour un cas, `#collectionpage`
  pour une situation). Sinon celui du gabarit général suffirait.
- La répétition ouvre la vague 3 en écrivant la ligne puis en appelant `reconcilier`, pas l'action `ouvrir`, qui
  dépend de l'heure et d'un contrôle récent. La règle d'ouverture n'est donc pas répétée.
- La répétition appelle `next build` et non `pnpm build`, dont le `postbuild` envoie un ping IndexNow.
- « Hub complet » est vérifié pour les cas, pas pour les situations.

## Non vérifié

- Passage du contrôle par Cloudflare : blocage éventuel du robot, et copies anciennes en cache qui porteraient une
  autre version (`x-axion-build-sha`) et annuleraient le contrôle à répétition.
