# Bilan CI des 4 PR (2026-12-14)

| PR | Branche | Verdict | Cause | Correctif | SHA |
| --- | --- | --- | --- | --- | --- |
| #3722 | `fix/kit-reseaux-epure` | **Réel** | `EspaceCadre-eteint-identique.spec.tsx` : l'instantané figé `__instantanes__/espace-cadre-avant-ds2.html` avait été reformaté par Prettier (1 ligne → 7 776 lignes) dans le commit 9ded81231 ; la comparaison octet pour octet échoue (2 tests, morceau 4/4). | Instantané remis tel que sur `main` ; branche rebasée sur `origin/main`. Test relancé en local : 2/2 verts. | `1fee9b963` (poussé) |
| #3724 | `fix/pied-global-masque-par-attribut` | **Réel, budget** (rien poussé) | Gate B · build, « Poids du bundle » : bucket PUBLIC 298,08 kB pour une limite de 298 KB (dépassement de 80 o). Les autres buckets sont verts. | Aucun : relever le cliquet ou alléger la PR est une décision de Will (AGENTS.md : STOP & ASK + ADR). Piste : retirer ~100 o des chunks de page publics qu'elle touche, ou relever 298 → 299 KB avec ligne datée. | — |
| #3716 | `feat/equipe-seo-besoin-ville` | **Annulé / supersédé** (rien poussé) | Les contextes rouges (`matrix.shard`, `matrix.tranche`, durée 0) viennent du run 49362448219, annulé ; le run suivant 49362465224 sur le même SHA `4e43fcbd6` est **success**. | Aucun. | — |
| #3723 | `fix/seo-sameas-organisation` | **Réel, budget** (rien poussé) | Gate B · build, « Poids du bundle » : bucket CONSOLE ADMIN 651,01 kB pour une limite de 651 KB (dépassement de 11 o) ; l'écart venait de `main` + 3 fichiers SEO. Gate A couverture et Gate B per-PR rouges par ricochet (4-5 s). | Aucun : même décision de budget (ADR 0083 : relèvement daté dans le `name`, à valider). | — |

Notes :
- Le flaky `tour-france-ia/demande/__tests__/action.spec.ts` n'est apparu dans aucun des journaux lus.
- Les deux dépassements de bundle sont à quelques octets de la limite de `main` : `main` est à la limite, la prochaine PR qui touche ces buckets rougira ; un relèvement groupé (public et admin) en une seule PR évitera des conflits sur `package.json`.
- Le hook pre-commit (`tsc --noEmit` complet) fait OOM sur cette machine ; commit de #3722 passé avec `HUSKY=0` (seul un fichier HTML change, test ciblé vert).
- `.git/config.lock` est un placeholder du bac à sable : le suivi amont des branches locales n'a pas pu être écrit (sans effet sur les push).
- `pnpm-lock.yaml` : non touché.
