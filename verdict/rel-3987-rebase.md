# Verdict rel-3987-rebase

PR #3987 (brouillon), rebasée sur `origin/main` 10f2a4be.

## Conflits (rebase)

- Fichiers du circuit « client témoin » / « Rien reçu ? » : #3990 les a supprimés (offre de priorité). Suppression gardée : page `/demande/[id]/[jeton]`, route `demande-client`, `lien-demande-client`, `client-garde`, `emails-garde.ts` (version de main), `catalogue.ts`, `reglages-lecture.ts`. L'intention de la PR (retirer « Rien reçu ? ») est donc déjà atteinte par main.
- Gabarit `garde-client-temoin` : main le conserve dormant (fenêtre app/worker). La PR le retirait de `queue/types.ts`, `outbox-policy.ts`, `templates/index.tsx`, `demande-garde.tsx` et des tests ; rétabli comme sur main (sinon `tsc` rouge sur `catalogue.ts`).
- Aucun conflit sur migration ni sur argent.

## Texte de l'avenant (article 7, P.2)

Seul écart avec la décision : « avant 9 h → 11 h le jour même ». Corrigé : 9 h–16 h (16 h exclu) d'un jour ouvré → 18 h le jour même ; tout autre moment, dont avant 9 h → 11 h le premier jour ouvré suivant (Paris). Déjà conforme : rappel seulement sur option, désactivé par défaut (P.12) ; « offre de priorité », « Je prends cette demande » (P.3) ; aucune obligation d'appeler ni de rappeler (P.3). `garde.ts` et `textes-v10/avenant.ts` non touchés (lot L8).

## Contrôles

tsc, prettier, eslint : verts. Vitest (avenant, contrat-2-11, templates e-mail, demandes, apercu, gdpr-export) : 151 fichiers, 6474 tests verts.

## Réserves pour la relecture

- `docs/rgpd/demandes-garde.md` mentionne encore `envoyerEmailClientGarde` et « message laissé », supprimés par #3990 : à reprendre (hors périmètre ici).
- P.2 renvoie à la règle « jour ouvré » de la Société (hors fériés métropole) ; la règle de calcul côté code relève de L8.

Verdict : OK sous réserve de la relecture Opus.
