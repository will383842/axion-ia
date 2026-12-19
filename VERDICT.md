# Vérifications S3 — 19 décembre 2026

Base : `main` au commit `02e54d9662`. Lecture seule : aucun code du produit n'a été touché.

## Tâche 2 — `fiche-v10-aiguillage.spec.tsx` trois fois sur main

**Verdict : vert, trois fois sur trois.** 45 tests passent à chaque lancement. Il n'y a donc ni test rouge à cause du test seul, ni rouge à cause du produit : pas de PR `claude/fiche-v10-aiguillage-test`, et rien à corriger.

Une précision : un premier lancement dans un dossier de travail neuf a échoué pour une raison d'installation (le client Prisma n'était pas généré dans ce dossier). Ce n'est ni le test ni le produit ; une fois le client copié, les trois lancements sont verts.

## Tâche 3 — #3825 (fermée) et #3980 comparées à main

### #3980 — « mots interdits côté client » (1 fichier)

Elle est **fusionnée** et sa garde est **déjà sur main**, avec un seul écart voulu : le dossier `src/app/[locale]/demande` n'existe plus (supprimé par #3990), donc la garde ne le parcourt plus. Ce qui manque encore, d'après sa propre description :

| Fichier                                                                                                                         | Ce qui manque                                                                                                                            |
| ------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `src/lib/email/templates/*` (3 fichiers hors tests : `apporteur-invitation-relance.tsx`, `guide-ia-envoi.tsx`, `rdv-salon.tsx`) | Le texte « Axion IA » sans `.com` y figure encore. La garde ne les parcourt pas (noté « reste à faire » dans le test). Texte à trancher. |
| `src/components/equipe/FicheWilliams.tsx`, `HeroCollaborateur.tsx`                                                              | « Siège · Grenoble » : laissé, décision à confirmer.                                                                                     |
| Liste des 14 constats                                                                                                           | Jamais retrouvée : impossible de dire lesquels restent.                                                                                  |
| Affichage des résultats d'envoi dans la console                                                                                 | Constat non identifié, non traité.                                                                                                       |

### #3825 — affectation automatique et suivi (60 fichiers, fermée sans fusion)

Méthode : pour chaque fichier, les lignes ajoutées par la PR sont cherchées dans le même fichier sur main. « x/y » = lignes retrouvées / lignes ajoutées. Seul le socle (migration, règles pures, interrupteurs) est sur main ; **tout le code de la partie B (PR 10 à 13) manque**.

**Fichiers absents de main (21 : 9 de code ou de doc, 12 de tests) — à reprendre en entier :**

- `src/features/apporteurs-reseau/affectation-demande-page.ts` (526 lignes), `suivi-demande-page.ts` (473), `textes-affectation-a-valider.ts`, `avenant-page/texte-v2.ts`
- `src/server/actions/equipe/suivi-demandes.ts`
- `src/app/apporteur/dossier/[id]/[jeton]/demandes/` : `SuiviDemande.tsx`, `actions-suivi.ts`, `saisie-suivi.ts`
- `docs/conception/affectation-suivi-textes-a-valider.md`
- 12 fichiers de tests : `affectation-demande-page`, `collaborateur-affectable-auto`, `purge-suivis-demandes-page`, `suivi-demande-page`, `textes-affectation-a-valider`, `avenant-page-v2`, `rgpd-erase-notes-suivi-avant-anonymisation`, `suivi-demandes`, `entreprise-deja-cliente-a-la-reception`, `actions-suivi-refus`, `saisie-suivi`, `suivi-formulaire`

**Fichiers présents sur main mais incomplets :**

| Fichier                                                                                                     | Retrouvé                 | Ce qui manque                                                                                                |
| ----------------------------------------------------------------------------------------------------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------ |
| `collaborateurs/demandes/suivi/page.tsx` (console)                                                          | 57/189                   | Une autre version existe ; les trois listes « Affectations et suivi » de la PR sont absentes.                |
| `collaborateurs/demandes/page.tsx`                                                                          | 2/4                      | Le lien « Affectations et suivi ».                                                                           |
| `_v10/VueDemandesV10.tsx`, `demandes/VueDemandes.tsx`                                                       | 2/7, 0/3                 | Le bloc `SuiviDemande` (mode apporteur).                                                                     |
| `demandes/lecture.ts`, `page.tsx`, `types.ts`, `textes-demandes.ts`                                         | 1/10, 6/22, 0/7, 1/33    | Lecture des suivis, refus du formulaire, saisie rendue, `TEXTES_SUIVI`.                                      |
| `affectation-demande-regles.ts` (+ son test)                                                                | 2/40 (18/67)             | Date de réservation (réception si SIRET sous 5 jours ouvrés), priorité de 4 h ouvrées, marque d'origine.     |
| `affectation-forcee.ts`                                                                                     | 9/20                     | `collaborateurAffectable` exporté, option `nouvelleAffectationAuto` (refus pendant préavis / accord retiré). |
| `reservation-presentation.ts`                                                                               | 8/20                     | Clôture d'une réservation sans droit.                                                                        |
| `signalements-presentation.ts`                                                                              | 5/12                     | Option `devisSignesAvantSeulement` (contrôle daté de la réception).                                          |
| `resiliation.ts`, `retrait/retrait.ts` (+ test)                                                             | 4/16, 1/6                | Neutralisation des notes de suivi (jamais de suppression).                                                   |
| `lib/rgpd-erase.ts`, `lib/rgpd-reseau-apporteur.ts`, `lib/rgpd-dossier-client.ts`                           | 7/26, 14/37, 0/1         | Notes de suivi neutralisées avant l'anonymisation ; export `suivisDemandesPage` (art. 15).                   |
| `server/equipe/demandes/enregistrer.ts`, `copie-interne.ts`, `entreprise-libre.ts`                          | 0/6, 4/23, 12/39         | Appel à `affecterApresDemande`, contrôle « déjà cliente à la réception », retour étendu de la résolution.    |
| `unified-contact/traiter.ts`                                                                                | 14/32                    | Repli `/contact?depuis=equipe-<slug>` qui écrit une demande.                                                 |
| `lib/equipe/source-contact.ts` (+ test)                                                                     | 0/4 (1/4)                | Correction du suffixe `-email` du slug.                                                                      |
| `server/equipe/interrupteurs.ts` (+ test)                                                                   | 2/10 (1/9)               | Libellés « réservé, sans effet » de l'avenant v2 ; compte de clés (42).                                      |
| `avenant-page/depot.ts`, `acceptation.ts`, `proposition.ts`, `avenant-page/page.tsx`, `BlocAvenantPage.tsx` | 7/24, 0/3, 0/2, 0/2, 0/2 | Statut hérité `propose_v2` (ne se crée plus, jamais présenté).                                               |
| `lib/__tests__/registre-colonnes-chiffrees.spec.ts`, 4 tests `rgpd-*`                                       | 0/4, 0/1 chacun          | Entrées de registre et faux `teamMemberSuivi`.                                                               |
| `server/equipe/demandes/__tests__/enregistrer.spec.ts`                                                      | 4/10                     | Mock de `affecterApresDemande`, version de l'avenant lié.                                                    |
| `tests/integration/apporteurs/isolation-entre-apporteurs.spec.ts`                                           | 20/32                    | Cas `noterSuiviAction`.                                                                                      |

Limites de la méthode : comparaison par lignes, pas par sens. Un fichier « incomplet » peut avoir été réécrit autrement sur main ; un fichier « absent » peut avoir un équivalent sous un autre nom (non trouvé). À relire avant toute reprise : #3825 empilait sur un socle, et main a avancé depuis.
