-- PR #4092 — effet du PREMIER passage après mise en ligne. LECTURE SEULE.
-- Transaction en lecture seule : toute écriture est refusée par Postgres.
-- Approximations (signalées) : la fenêtre de page (E9b) n'est pas exclue ; « Société première »
-- n'emploie ni le repos de 30 jours ni le rendez-vous pris en attente ; « soldée » = toutes les
-- factures (hors avoirs, hors essai) du devis sont payées. Le chiffre est donc un MAJORANT.
BEGIN TRANSACTION READ ONLY;

WITH RECURSIVE
pres AS ( -- présentations NON confirmées dont la réservation n'est pas validée
  SELECT p.id, p.apporteur_id, p.siren, p.recue_at, r.reservee_jusqu_at
  FROM presentations_entreprise p
  JOIN presentation_reservation r ON r.presentation_id = p.id AND r.validee_at IS NULL
  WHERE p.statut IN ('reservee','terminee') AND p.confirmee_at IS NULL
),
fac AS ( -- factures payées éligibles, avec le SIREN retenu par la PR (client, sinon SIRET du devis)
  SELECT f.id, f.devis_id, f.emise_at, d.accepted_at,
         COALESCE(NULLIF(c.siren,''), CASE WHEN de.siret ~ '^[0-9]{14}$' THEN left(de.siret,9) END) AS siren,
         (NULLIF(c.siren,'') IS NULL) AS siren_du_devis
  FROM factures_formation f
  LEFT JOIN clients c ON c.id = f.client_id
  LEFT JOIN devis d ON d.id = f.devis_id
  LEFT JOIN devis_etablissement de ON de.devis_id = f.devis_id
  WHERE f.statut = 'payee' AND f.avoir_de_id IS NULL AND f.plan_recurrent_id IS NULL
    AND f.numero NOT LIKE '%-ESSAI-%'
),
soldee AS ( -- une ligne par commande (devis), toutes ses factures payées
  SELECT DISTINCT ON (fac.devis_id) fac.*
  FROM fac
  WHERE fac.devis_id IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM factures_formation x
                    WHERE x.devis_id = fac.devis_id AND x.avoir_de_id IS NULL
                      AND x.statut NOT IN ('payee','annulee'))
  ORDER BY fac.devis_id, fac.emise_at
),
chaine(devis_racine, id, replaces, emis, n) AS ( -- date d'émission opposable : la plus ancienne de la chaîne
  SELECT d.id, d.id, d.replaces_devis_id, COALESCE(d.sent_at, d.created_at), 0 FROM devis d
  UNION ALL
  SELECT ch.devis_racine, d.id, d.replaces_devis_id, COALESCE(d.sent_at, d.created_at), ch.n + 1
  FROM chaine ch JOIN devis d ON d.id = ch.replaces WHERE ch.n < 10
),
emission AS (SELECT devis_racine, min(emis) AS emis_at FROM chaine GROUP BY devis_racine),
candidats AS (
  SELECT s.devis_id, s.siren_du_devis, p.id AS presentation_id, p.apporteur_id,
         (e.emis_at < p.recue_at) AS devis_anterieur,
         EXISTS (SELECT 1 FROM prises_en_charge_societe pc
                 WHERE pc.siren = p.siren AND pc.enregistree_at <= p.recue_at
                   AND (pc.terminee_at IS NULL OR pc.terminee_at > p.recue_at)
                   AND COALESCE(pc.protegee_jusqu_at, pc.reservee_jusqu_at) >= p.recue_at) AS societe_premiere
  FROM soldee s
  JOIN pres p ON p.siren = s.siren
  JOIN emission e ON e.devis_racine = s.devis_id
  WHERE COALESCE(s.accepted_at, s.emise_at) >= p.recue_at
    AND COALESCE(s.accepted_at, s.emise_at) <= p.reservee_jusqu_at
    AND NOT EXISTS (SELECT 1 FROM commissions_apporteur ca JOIN factures_formation y ON y.id = ca.facture_id
                    WHERE y.devis_id = s.devis_id AND ca.apporteur_id = p.apporteur_id AND NOT ca.parrainage)
    AND NOT EXISTS (SELECT 1 FROM commande_a_attribuer a JOIN factures_formation y ON y.id = a.facture_id
                    WHERE y.devis_id = s.devis_id)
)
SELECT
  count(*) FILTER (WHERE devis_anterieur OR societe_premiere)                   AS passeraient_a_attribuer,
  count(*) FILTER (WHERE devis_anterieur)                                       AS dont_devis_anterieur,
  count(*) FILTER (WHERE societe_premiere AND NOT devis_anterieur)              AS dont_societe_premiere,
  count(*) FILTER (WHERE NOT devis_anterieur AND NOT societe_premiere)          AS commission_naitrait_sans_alerte,
  count(*) FILTER (WHERE siren_du_devis AND NOT devis_anterieur AND NOT societe_premiere)
                                                                                AS dont_rattrapage_siren_du_devis
FROM candidats;

ROLLBACK;
