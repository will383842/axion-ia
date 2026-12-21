# Proposition : rattacher trois pages d'interventions à `/fr/un-a-un` (NON activée)

Les pages suivantes décrivent le même coaching individuel que la page de référence `/fr/un-a-un`.
Depuis la décision V2-08, elles déclarent déjà `/fr/un-a-un` comme canonique (aucune URL supprimée).
La version v2027 de chacune est codée (interrupteur `interventions`, éteint) et garde cette canonique.

| Page actuelle                                    | Cible proposée |
| ------------------------------------------------ | -------------- |
| `/fr/interventions/individuel`                   | `/fr/un-a-un`  |
| `/fr/interventions/dirigeants`                   | `/fr/un-a-un`  |
| `/fr/interventions/dirigeant-vision-strategique` | `/fr/un-a-un`  |

Restent en ligne, chacune avec sa page : `/fr/interventions/coaching-decouverte` (format « optimisation du poste »)
et `/fr/interventions/demande` (formulaire).

## À décider par Will

1. **Quand** : la règle V2-08 attendait quatre semaines de Search Console avant toute 301.
2. **Coût** : les trois URL sont encore citées ailleurs dans le code (hors dossiers de pages, donc non touchées ici) :
   anciennes redirections `src/lib/legacy-redirects.ts` (`claude-dirigeant`, `dirigeant-productivite`,
   `coaching-avance` pointent vers elles : à raccourcir pour éviter une double redirection), `src/lib/routes.ts`,
   `src/lib/offer-url.ts` (offres `intervention-dirigeants`, `intervention-dirigeant-vision`), `src/app/sitemap.ts`
   (lignes 257 à 259) et les liens entre les pages d'interventions elles-mêmes (tuiles « format » de `individuel` et
   de `dirigeants` vers `dirigeant-vision-strategique`). À reprendre dans la PR d'activation.
3. **Le format « Vision IA stratégique »** n'aurait plus de page propre : à confirmer (ou à porter par une ancre de
   `/fr/un-a-un`).

## Redirection à ajouter (si Will valide)

Dans `next.config.ts`, au tableau des redirections permanentes :

```ts
{ source: "/fr/interventions/individuel", destination: "/fr/un-a-un", permanent: true },
{ source: "/fr/interventions/dirigeants", destination: "/fr/un-a-un", permanent: true },
{ source: "/fr/interventions/dirigeant-vision-strategique", destination: "/fr/un-a-un", permanent: true },
```

Puis : retirer les trois URL du sitemap, repointer les liens internes, et supprimer les trois dossiers de pages
(avec leur `_v2027`) dans la même PR. Rien de cela n'est fait ici : un test (`interventions-2027.spec.tsx`) vérifie
qu'aucune de ces redirections n'existe encore.
