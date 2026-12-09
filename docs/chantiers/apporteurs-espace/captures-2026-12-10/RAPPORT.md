# Captures de l'espace apporteur — 2026-12-10

Apporteur fictif « Camille Fictif » (données inventées, e-mails @example.test), base Postgres et Redis jetables, serveur `next dev` local, Chromium. Page à ouvrir : `index.html`.

- 14 écrans × 2 largeurs (1280 / 390 px) × 2 séries (équipe.* éteints / allumés), plus la carte de visite ouverte, 4 PDF rendus.
- Non capturés : « Challenge du mois » (interrupteur éteint → 404, capturé tel quel) ; « Demandes reçues » en série A (404 tant que equipe.* est éteint).
- Défaut constaté : à 390 px, l'accueil et « Mes entreprises » débordent (52 / 26 px) quand un statut long (« En attente d'une réponse — nous revenons vers vous ») écrase le nom de l'entreprise.
- Limites : serveur de développement (pas la version compilée), polices du site chargées, pas de worker ni d'e-mails, pas de faux R2 (aucun téléchargement de contrat), interrupteurs reconstitués d'après la consigne (mes commissions allumé pour pouvoir capturer cet écran), temps ~8 min.
- Reproduire : `outillage/semer-camille.ts` (semeur, refuse toute base non locale), `capturer.cjs`, `capturer-cartes.cjs`, `fabriquer-index.cjs`.
