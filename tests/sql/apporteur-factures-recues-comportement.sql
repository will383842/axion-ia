-- Factures reçues des apporteurs (lot 4-F1) : décision prise une fois, preuve conservée. Tout est ANNULÉ.
\set ON_ERROR_STOP on
BEGIN;
INSERT INTO apporteur_factures_recues (id, apporteur_id, numero_fournisseur, numero_norme, date_facture, recue_le,
  regime_tva, total_ht_cents, total_tva_cents, total_ttc_cents, commission_ids, cle_r2, sha256, taille, saisie_par)
SELECT ('00000000-0000-4000-8000-00000000000' || n)::uuid, '00000000-0000-4000-8000-0000000000aa', 'F' || n, 'F' || n,
  '2027-01-10', '2027-01-12', 'franchise_293b', 7000, 0, 7000, ARRAY[gen_random_uuid()], 'k' || n, repeat(n::text, 64), 9, 'a'
FROM generate_series(1, 4) n;
UPDATE apporteur_factures_recues SET statut = 'conforme', reference = 'ESSAI-' || numero_norme, echeance_le = '2027-02-11',
  decidee_par = 'a', decidee_at = now() WHERE numero_norme IN ('F1', 'F2');
UPDATE apporteur_factures_recues SET statut = 'retiree', motif_code = 'montant', retiree_par = 'b', retiree_at = now()
  WHERE numero_norme = 'F2';
UPDATE apporteur_factures_recues SET statut = 'refusee', motif_code = 'tva', motif = 'm', decidee_par = 'a', decidee_at = now()
  WHERE numero_norme = 'F3';
-- Effacement d'une personne : fichier et motif d'une facture refusée ou pas encore contrôlée.
UPDATE apporteur_factures_recues SET cle_r2 = NULL, motif = NULL WHERE numero_norme IN ('F3', 'F4');
DO $$
DECLARE q text;
BEGIN
  FOREACH q IN ARRAY ARRAY[
    'DELETE FROM apporteur_factures_recues', 'TRUNCATE apporteur_factures_recues',
    'UPDATE apporteur_factures_recues SET total_ht_cents = 1, total_ttc_cents = 1 WHERE numero_norme = ''F4''',
    'UPDATE apporteur_factures_recues SET statut = ''a_controler'' WHERE numero_norme = ''F3''',
    'UPDATE apporteur_factures_recues SET statut = ''refusee'', motif_code = ''tva'' WHERE numero_norme = ''F1''',
    'UPDATE apporteur_factures_recues SET echeance_le = ''2030-01-01'' WHERE numero_norme = ''F1''',
    'UPDATE apporteur_factures_recues SET decidee_par = ''z'' WHERE numero_norme = ''F1''',
    'UPDATE apporteur_factures_recues SET retiree_par = ''z'' WHERE numero_norme = ''F2''',
    'UPDATE apporteur_factures_recues SET cle_r2 = NULL WHERE numero_norme = ''F1''',
    'UPDATE apporteur_factures_recues SET cle_r2 = ''z'' WHERE numero_norme = ''F4''',
    'UPDATE apporteur_factures_recues SET statut = ''conforme'', reference = ''Z'', echeance_le = ''2027-02-11'', decidee_par = ''a'', decidee_at = now() WHERE numero_norme = ''F4''',
    'UPDATE apporteur_factures_recues SET reference = ''Z'' WHERE numero_norme = ''F1''',
    'UPDATE apporteur_factures_recues SET mentions = ''{}'' WHERE numero_norme = ''F1''',
    'UPDATE apporteur_factures_recues SET decidee_at = ''2020-01-01'' WHERE numero_norme = ''F1''',
    'UPDATE apporteur_factures_recues SET retiree_at = ''2020-01-01'' WHERE numero_norme = ''F2''',
    'UPDATE apporteur_factures_recues SET numero_tva = ''Z'' WHERE numero_norme = ''F4''',
    'UPDATE apporteur_factures_recues SET taille = 1 WHERE numero_norme = ''F4''',
    'UPDATE apporteur_factures_recues SET saisie_par = ''z'' WHERE numero_norme = ''F4''',
    'UPDATE apporteur_factures_recues SET saisie_at = ''2020-01-01'' WHERE numero_norme = ''F4''',
    'UPDATE apporteur_factures_recues SET reference = ''Z'' WHERE numero_norme = ''F4''',
    'UPDATE apporteur_factures_recues SET statut = ''retiree'', motif_code = ''montant'' WHERE numero_norme = ''F1''',
    'INSERT INTO apporteur_factures_recues SELECT (jsonb_populate_record(f, jsonb_build_object(''id'', gen_random_uuid(), ''numero_norme'', ''F5'', ''sha256'', repeat(''5'', 64), ''commission_ids'', ARRAY[NULL]::uuid[]))).* FROM apporteur_factures_recues f WHERE numero_norme = ''F4''']
  LOOP
    BEGIN
      EXECUTE q;
      RAISE EXCEPTION USING ERRCODE = 'AXT99', MESSAGE = 'ACCEPTÉ À TORT : ' || q;
    EXCEPTION WHEN raise_exception OR check_violation THEN NULL;
    END;
  END LOOP;
END $$;
ROLLBACK;
