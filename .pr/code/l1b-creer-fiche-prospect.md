# L1b — Bouton « Créer la fiche prospect » sur la page d'un message

## Ce que ça change

- Sur la page d'un message, quand la personne n'a **aucune fiche**, un bouton « Créer la fiche prospect » apparaît sous la pastille (il remplace, pour ce cas, l'ancien « Convertir en client » retiré par L1a). Après le clic, un message court dit ce qui s'est passé ; la pastille « Prospect » s'affiche.
- Le bouton sert aux messages que le balayage automatique ne traite pas (type « autre », chatbot) ou quand son interrupteur est éteint. Il n'est pas affiché pour un apporteur, un message en corbeille ou archivé, ni sans adresse.
- Une personne reste prospect automatiquement, puis devient client selon la règle existante (devis accepté ou signé, `devis-signe-fait-client.ts`) : **rien n'est touché de ce côté**, aucun écrivain de `Client.statut` ajouté.

## Comment (pas de seconde porte)

- `src/features/dossier-client/fiche-demande.ts` : `assurerFicheDemande` reçoit une option `manuelle: { parAdminId }`. Elle passe par la **porte unique** `creerOuRetrouverClient` et écrit `Submission.ficheClientId`. Mêmes refus que le balayage : apporteur, captcha non validé, corbeille, archivé, adresse effacée, exclue du CRM ou sous opposition, plusieurs fiches à la même adresse (« à trancher »). Différences voulues : pas de date d'activation, trace `client.creation_depuis_message` avec la personne qui a cliqué, `origine: "manuelle"`. Le comportement du balayage est inchangé (test dédié).
- `src/features/admin-submissions/fiche-prospect-action.ts` (action serveur, garde `requireAdminWrite`, identifiant validé en UUID) ; `BoutonCreerFicheProspect.tsx` (client) ; `EtatCommercialFiche.tsx` et `SubmissionDetailContent.tsx` (le bouton n'est donné que si le message est actif).
- Idempotent : deux clics donnent une seule fiche (le second constate le lien) ; une page restée ouverte alors qu'une fiche existe pour la même adresse relie le message à cette fiche, sans doublon.

## Tests

- `dossier-client/__tests__/creer-la-fiche-prospect-depuis-un-message.spec.ts` : création `autre` et chatbot, idempotence, liaison sans doublon, refus apporteur / captcha / corbeille / archivé / opposition / adresse exclue / adresse effacée / plusieurs fiches / refus de la porte, balayage inchangé.
- `admin-submissions/__tests__/creer-la-fiche-prospect-depuis-le-message.spec.ts` : garde d'accès, UUID, sens des réponses (un refus n'est jamais un succès), panne.
- Non lancés sur le PC du poste (pas d'installation lourde) : c'est la CI qui juge.

## Risque

Écriture CRM par un clic : relecture Opus + auditeur demandés par le plan. Pas de migration, pas de nouveau job, pas de changement côté worker (le module partagé gagne une option facultative, valeur absente = comportement d'avant). Aucune donnée de personne dans le dépôt (jeux d'essai fictifs). Budget Web Vitals : composant admin seulement, aucun effet sur les 15 pages publiques.

## Retour arrière

Revert de la PR : le bouton disparaît, les fiches déjà créées restent (aucune suppression de donnée).

🤖 Generated with [Claude Code](https://claude.com/claude-code)
