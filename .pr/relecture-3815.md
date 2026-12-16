A CORRIGER — trois points avant fusion (une règle d'argent, le retour arrière, une empreinte d'e-mail) ; le reste est bon.

# Relecture unique de la PR #3815 (`feat/socle-provisoire-affectation`, `e8103bf0`)

Référence : `.pr/conception-page-provisoire.md` (branche `verdict/conception-page-provisoire`), avec **D13 = date de RÉCEPTION**.
Relu sans toucher au code de la PR. Les 6 fichiers de tests concernés passent en local (131 tests : règles, interrupteurs, migration additive, gardes RGPD).

## À corriger

1. **Argent : une entreprise « gardée » peut être perdue après coup, par le travail même de la personne.**
   `evaluerAffectation` (`src/features/apporteurs-reseau/affectation-demande-regles.ts`) est annoncée « rejouable … à chaque geste », mais `entrepriseDejaCliente` n'est daté nulle part. Un appelant qui contrôle l'art. 3.3 **au moment de l'évaluation** verra le devis (moins de 6 mois) ou la facture qu'Axion-IA.com émet **grâce** à la personne, et la règle rend `perdue / deja_cliente`. Vérifié : `actuelle: "gardee"`, `entrepriseDejaCliente: true` → `perdue` ; et le test `affectation-demande-regles.spec.ts` l. 86 verrouille ce comportement.
   Même famille : une entreprise `gardee` retombe en `a_trancher` si le contrôle échoue plus tard (`null`), et en `aucune` si l'avenant est lu faux (`avenant_non_accepte` est testé avant `actuelle`).
   Correction attendue : nommer et documenter l'entrée « déjà cliente **à la réception** » (`entrepriseDejaClienteALaReception`), ou rendre `gardee` stable face à l'art. 3.3 et aux contrôles impossibles postérieurs ; adapter le test l. 86 et ajouter le cas « devis émis après le geste ⇒ reste gardée ».

2. **Retour arrière non rejouable.** `rollback.sql` renomme les deux tables mais **ni leurs clés primaires ni leurs index**. Après ce retour arrière, une relance de la migration échoue (`apporteur_page_provisoire_accords_pkey` existe déjà), et les `CREATE INDEX IF NOT EXISTS` sauteraient en silence — dont l'index **unique** sur `apporteur_id`. Les retours arrière voisins du dépôt (`20261210120000_team_member_photos`, `20261213100000_paiement_telegram_tables`) le disent et le font : `SET SCHEMA "retrait"`, ou renommage de la table **et** de chaque index. Reprendre ce modèle, avec la ligne « ne pas relancer `migrate deploy` tant que le dossier reste dans le dépôt ».

3. **RGPD : `team_member_demandes.affectation_empreinte_email` n'est pas effacée.** C'est l'empreinte HMAC de l'e-mail de l'interlocuteur de l'entreprise (souvent prénom.nom@…), donc une donnée personnelle pseudonymisée. `eraseSubmissionsForEmail` remet `contactEmailHash` à NULL précisément pour ça (`rgpd-erase.ts` ≈ l. 248), mais rien ne vide la nouvelle colonne, et l'annotation du modèle (`rgpd: technique — … aucun nom, e-mail`) devient inexacte. Correction : mettre à NULL par l'empreinte dans `eraseSubmissionsForEmail` (ou au moins l'exiger avant le premier écrivain, comme pour la note de `TeamMemberSuivi`) et corriger l'annotation.

## Bon

- **Migration** : une seule, additive, tout nullable ou avec défaut, `IF NOT EXISTS` partout (rejouable sur une base déjà migrée), horodatage postérieur au dernier dossier de `main` (`20261214100000`). Sans clé étrangère, comme le reste du domaine. Sur la base de prod : `ADD COLUMN` nullable sans défaut = instantané ; index créés sur des tables vides ou petites.
- **Deux conteneurs** : aucune lecture par le worker, aucune forme de tâche BullMQ, aucun motif `informe` nouveau ; l'ancien code ignore les colonnes. Rien ne bouge dans la fenêtre app/worker.
- **Effacement et dossier** : les deux tables entrent dans `EXCEPTIONS_EFFACEMENT_DOSSIER` et `EXCLUSIONS_EXPORT_DOSSIER` avec un motif juste (preuve de consentement 7.1/17(3)(e) ; table vide, export et neutralisation de la note livrés avec le premier écran). Le garde « une exception sans écrivain n'a pas d'écrivain » tient.
- **Interrupteurs** : cinq clés `equipe.*`, absentes de l'allumage des pages, éteintes sans ligne en base (testé). Aucun appelant : aucun changement de comportement.
- **Règles d'attribution** : D13 respectée (`horodatageReservation` = réception, avec ou sans SIRET) ; antériorité stricte, égalité → humain ; `perdue` terminale ; geste antérieur à la réception ignoré ; « prévu » ne garde pas. Heures ouvrées : 9 h-19 h Paris, fériés exclus — vérifié : reçue le 24/12 à 17 h → fin le lundi 28/12 à 11 h ; reçue le 31/12 à 22 h → fin le lundi 04/01 à 13 h.
- **Page provisoire** : avatar seulement en provisoire (`PHOTO_OBLIGATOIRE_POUR_PUBLIER` intact), département par défaut, `noindex, follow`, aucun mot « provisoire », 90 jours, personnes déjà signées exclues.

## Remarques (non bloquantes)

- `etatPublic` ne lit ni le retrait de l'accord (`retireAt`) ni le préavis (D9 : retrait immédiat de la provisoire à la démission). Le lot de retrait devra le faire ; une garde de plus dans la règle pure serait plus sûre.
- Doublons entre pages : `reservationAutreAt` ne prend qu'une date ; l'appelant doit passer la **plus ancienne** réservation concurrente. À écrire dans le contrat de la fonction.
- La colonne `presentations_entreprise.origine` de la conception (§ 2.4) n'est pas dans cette migration : la prochaine qui la portera devra partir seule dans son lot.
- `affectation` en `VARCHAR(16)` (conception : 24) suffit aux valeurs actuelles.
