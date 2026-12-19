BON AVEC RÉSERVES

# Contre-relecture de la PR #3987 (contrat 2.11 : conservation trois ans, 4.5 ter, 12.1 bis)

Tête relue : `7841257a386d275186d3040498fcbdb535c50976` (commit propre `7841257a`), base `origin/main` au 2026-12-19. La PR n'a pas été modifiée.

## Ce qui est conforme (vérifié par le code et les tests)

| Demande de la relecture précédente                                | Constat                                                                                                                                                                                                                                                                         | Preuve                                                                                                                  |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| 12.1 bis présent dans la 2.11, avant 12.2                         | ✅ une seule occurrence, entre 12.1 et 12.2                                                                                                                                                                                                                                     | `contrat-v2-11.ts` (remplacement sur `**12.2** **Les autofactures`), test « 12.1 bis : dans le texte 2.11 avant 12.2… » |
| 12.1 bis limité à l'article 11.1, pas l'article 16                | ✅ « au titre de l'article 11.1 » ; exclut expressément 11.2 ; aucune mention de l'article 16                                                                                                                                                                                   | constante `ARTICLE_12_1_BIS_2_11`, test `not.toMatch(/article 16/)`                                                     |
| 12.1 commence par « Sous réserve de l'article 12.1 bis »          | ✅                                                                                                                                                                                                                                                                              | remplacement `**12.1** Les réservations provisoires`, test dédié                                                        |
| Même texte dans l'avenant n° 2 (constante unique)                 | ✅ l'article 7 de l'avenant cite `${ARTICLE_12_1_BIS_2_11}` ; engagement unilatéral pour qui refuse                                                                                                                                                                             | `texte-avenant-2-11.ts`, test « l'avenant cite 12.1 bis tel quel »                                                      |
| Résumé 2.11                                                       | ✅ pour les trois ajouts de la PR (4.5 ter, trois ans, 12.1 bis) ; exact par rapport au texte. Voir réserve 3 pour un manque hors diff                                                                                                                                          | `resume-changements.ts`                                                                                                 |
| 4.5 ter : renvoi à l'article 22 ter et correction selon 5.7       | ✅ placé avant 4.6 ; 22 ter et 5.7 existent dans la 2.11 ; absent de la 2.8 et de la 2.9                                                                                                                                                                                        | test « 4.5 ter… » et « 5.7 existe dans la 2.11… »                                                                       |
| Empreintes 2.8 et 2.9 figées et inchangées                        | ✅ 2.8 = `d8884a81…663c` (`console.spec.ts`), 2.9 = `379d3331…93f7` (nouveau test) ; `contrat-v2.ts` et `contrat-v2-9.ts` absents du diff                                                                                                                                       | recalcul par `sha256` hors test                                                                                         |
| Test bloquant la 2.11 tant que la notice ne dit pas « trois ans » | ✅ dans le dépôt (voir réserve 2 pour la production) ; la rubrique ne contient aujourd'hui aucun « trois ans »                                                                                                                                                                  | `contrat-2-11-notice-trois-ans.spec.ts`                                                                                 |
| `src/content/legal.ts` intouché                                   | ✅                                                                                                                                                                                                                                                                              | `git diff origin/main...HEAD -- src/content/legal.ts` vide                                                              |
| Ancres de remplacement uniques dans la 2.9                        | ✅ les 21 ancres apparaissent chacune **une fois** dans `CONTRAT_V2_9_MARKDOWN` et une fois au moment de leur application                                                                                                                                                       | script de comptage sur le texte de base                                                                                 |
| Interrupteurs éteints                                             | ✅ `APPORTEURS_CONTRAT_2_11` exige la valeur exacte « true » et n'est allumé par aucun fichier versionné ; `gabaritContrat2_11` n'a aucun appelant ; `VERSION_AVENANT_CIBLE` reste « 2.8 »                                                                                      | `grep` dans `src`, `.github`, `Dockerfile*`, `.env*`                                                                    |
| Appelants de `resumeCeQuiChange` acceptent plus de trois puces    | ✅ un seul appelant : la page `src/app/apporteur/dossier/[id]/[jeton]/avenant/page.tsx`, qui fait `resume.map(...)`. Ni le PDF d'acceptation (`acceptation-pdf.tsx`) ni les e-mails (`apporteur-avenant-propose`, `-relance`) ne lisent ce résumé ; aucun ne suppose un triplet | `grep resumeCeQuiChange\|RESUME_CE_QUI_CHANGE`                                                                          |

Cohérence interne vérifiée sur le texte 2.11 construit : articles 3 (3.2, 3.4, 3.4 bis, 3.7), 4 (4.5, 4.5 bis, 4.5 ter), 5 (5.5, 5.7), 7.2, 11, 12, 16, 21 et 22 ter. Les renvois de 12.1 bis (articles 3, 4, 5, 11.1, 11.2, 12.3) pointent tous vers des articles existants. 12.5 (décès, cessation) et 16 (résiliation de l'Apporteur après cession) restent hors de 12.1 bis, comme demandé.

## Contrôles

- `tsc --noEmit` (projet entier) : 0 erreur.
- `eslint` sur les fichiers `.ts` du diff : 0 erreur. `prettier --check` sur tout le diff : conforme.
- `vitest` (`contrat-2-11*`, `avenant/**`, `contrat-v2*`, `rgpd-registre-garde`) : 16 fichiers, 216 réussis, 1 `todo`.

## Mutations (9, toutes détectées)

| #   | Mutation                                                           | Résultat       |
| --- | ------------------------------------------------------------------ | -------------- |
| M1  | 12.1 sans « Sous réserve de l'article 12.1 bis »                   | 2 tests rouges |
| M2  | 12.1 bis étendu à l'article 16                                     | 3 rouges       |
| M3  | 12.1 bis inséré après 12.2 (avant 12.3)                            | 2 rouges       |
| M4  | l'avenant cite une copie divergente de 12.1 bis                    | 1 rouge        |
| M5  | un fichier `.env*` versionné allume `APPORTEURS_CONTRAT_2_11=true` | 1 rouge        |
| M6  | résumé 2.11 sans « conservées trois ans »                          | 1 rouge        |
| M7  | 4.5 ter renvoie à 4.5 au lieu de 5.7                               | 2 rouges       |
| M8  | contrôle d'unicité des ancres retiré de `remplacer`                | 1 rouge        |
| M9  | interrupteur allumé par défaut                                     | 2 rouges       |

## Réserves

### 1. Articles 11.1 bis et 12.1 : vocabulaire de la 2.9 (« a lieu ») resté dans la 2.11

**Constat.** Dans la 2.11, l'attribution devient définitive à la **réservation** du rendez-vous (3.2). Or deux phrases héritées de la 2.9 parlent encore du rendez-vous **tenu** :

- 11.1 bis : « les rendez-vous **qui ont lieu** pendant le préavis valident l'attribution dans les conditions de l'article 3.2 » ;
- 12.1 (l'article que la PR modifie) : « un rendez-vous **qui a lieu** après cette date est sans effet, même s'il a été pris avant elle ».

La première contredit 3.2 ; la seconde laisse croire qu'une réservation faite avant la fin du contrat peut être privée d'effet, alors que 3.2 l'a déjà rendue définitive. Les deux ancres sont uniques dans la 2.9.

**Correction exacte** (deux entrées à ajouter à `REMPLACEMENTS` de `contrat-v2-11.ts`, puis mise à jour de l'empreinte 2.11 du test sur décision de Will, le texte ayant été validé le 10/12) :

```ts
  // 11.1 bis — la validation se fait à la réservation (article 3.2 de la 2.11)
  [
    "les rendez-vous qui ont lieu pendant le préavis valident l'attribution",
    "les rendez-vous réservés pendant le préavis valident l'attribution",
  ],
  // 12.1 — même règle après la fin du contrat
  [
    "un rendez-vous qui a lieu après cette date est sans effet, même s'il a été pris avant elle",
    "un rendez-vous réservé après cette date est sans effet",
  ],
```

La seconde entrée doit être placée **avant** celle qui ajoute « Sous réserve de l'article 12.1 bis » ou après, indifféremment : les ancres ne se recouvrent pas. Ajouter au test : `expect(t).not.toContain("qui ont lieu pendant le préavis")` et `expect(t).not.toContain("même s'il a été pris avant elle")`.

### 2. La garde « trois ans » ne protège que le dépôt, pas la production

**Constat.** `contrat-2-11-notice-trois-ans.spec.ts` lit les fichiers versionnés (`.env*`, `Dockerfile*`, `compose*`, `.github`). En production, `APPORTEURS_CONTRAT_2_11` se pose dans Coolify, hors dépôt : aucun test ne le voit. Le premier test (`contrat2_11Actif({})`) est toujours faux par construction et ne garde rien. Sans effet aujourd'hui (`gabaritContrat2_11` n'a aucun appelant), mais la garde doit exister **avant** le branchement. Par ailleurs `includes("trois ans")` serait satisfait par un « trois ans » portant sur une autre donnée de la même rubrique.

**Correction exacte.** Mettre la condition dans le code, sans toucher `legal.ts` (lecture seule) :

```ts
// contrat-v2-11.ts
import { LEGAL_PAGES } from "@/content/legal";

/** Vrai si la rubrique publique des personnes présentées annonce la durée de la 2.11 (article 7.2). */
export function noticePorteTroisAns(): boolean {
  return JSON.stringify(LEGAL_PAGES).includes("trois ans à compter de");
}

export function contrat2_11Actif(env: Record<string, string | undefined> = process.env): boolean {
  return env.APPORTEURS_CONTRAT_2_11 === "true" && noticePorteTroisAns();
}
```

(au mieux, restreindre la recherche au `body` de l'ancre `personnes-presentees-par-un-apporteur`, comme le fait déjà `corpsRubrique()` du test, en déplaçant cette fonction dans le code), et dans le test : `expect(contrat2_11Actif({ APPORTEURS_CONTRAT_2_11: "true" })).toBe(dureeEcrite)` avec `dureeEcrite = corpsRubrique().includes("trois ans à compter de")`.

### 3. Résumé de l'avenant : l'ajout de l'article 3.7 n'y figure pas (hors diff, déjà sur `main`)

**Constat.** La 2.11 ajoute à 3.7 l'interdiction de faire ou provoquer la réservation d'un rendez-vous sans l'accord de l'entreprise, et en fait un motif de l'article 4.5 bis (aucune commission sur l'affaire). Ni `RESUME_CE_QUI_CHANGE["2.11"]` ni l'article 2 de l'avenant ne le disent, alors que la 2.8 marquait « (moins favorable) » et que la case 1 de l'avenant 2.11 a perdu « y compris ce qui m'est moins favorable ».

**Correction exacte.** Ajouter la même puce aux deux endroits, après celle de la propre entreprise :

- `resume-changements.ts` (2.11) : `"Vous ne faites ni ne provoquez la réservation d'un rendez-vous au nom d'une entreprise sans son accord ; sinon aucune commission n'est due sur l'affaire (moins favorable)."`
- `texte-avenant-2-11.ts`, article 2 : `- Vous ne faites ni ne provoquez la réservation d'un rendez-vous au nom d'une entreprise sans son accord ; sinon aucune commission n'est due sur l'affaire (articles 3.7 et 4.5 bis).`

Décision à Will : qualifier aussi 4.5 ter de « moins favorable » dans le résumé, et rétablir « y compris ce qui m'est moins favorable » dans la case 1 de l'article 5 de l'avenant.

### 4. Mineur : article 21 (survie) et maintien de 12.1 bis

**Constat.** 12.1 bis maintient après la fin du contrat des réservations et attributions « dans les conditions de l'article 3 » ; l'article 21 ne fait survivre que 3.3 et 3.5. L'article 12 survit, et son renvoi suffit probablement, mais la lecture serait plus sûre avec une survie explicite.

**Correction exacte** (entrée `REMPLACEMENTS`, ancre unique dans la 2.9) :

```ts
  ["Les articles 3.3, 3.5, 4, 5", "Les articles 3.3, 3.4, 3.4 bis, 3.5, 3.7, 4, 5"],
```

## Hors périmètre, non proposé

« Propre entreprise » = même SIREN : décision prise, non rediscutée.
