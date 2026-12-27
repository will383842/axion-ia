-- Espace client entreprise, M2 (ADR 0086, lot L6) : le journal des accès, en AJOUT SEUL.
-- Une table neuve, un index de plus sur les liens, et un motif de retrait de plus. Aucune colonne ajoutée
-- à une table existante, aucune ligne écrite ni supprimée. L'espace reste éteint.
--
-- Le journal ne porte que des identifiants : jamais d'IP, de nom, d'adresse, de jeton ni de titre. Aucune
-- clé étrangère, comme `projet_evenements` : CASCADE ou SET NULL réécriraient des lignes, ce que le
-- déclencheur refuse. Après une fusion, les lignes restent à la fiche où le geste a eu lieu.
--
-- `piece_ouverte` et `changement_espace` sont admis, mais aucun code ne les écrit encore.
--
-- Déclencheurs : UPDATE et TRUNCATE sont toujours refusés. DELETE n'est permis que sous le drapeau
-- d'effacement `axion.effacement_rgpd`, que seul `src/lib/rgpd-erase.ts` pose. AUCUN code ne supprime de
-- ligne aujourd'hui.
--
-- Motif `entreprise_changee` : le CHECK des membres est remplacé par la même liste, plus ce motif. Il
-- s'élargit : aucune ligne existante ne peut le violer, et l'ancien code continue d'écrire.
--
-- `lock_timeout` borné : le remplacement du CHECK et l'index posent un verrou sur les membres et les liens.
-- S'il expire, tout le fichier est annulé et Prisma inscrit la migration « failed » (P3009). Reprise :
-- `prisma migrate resolve --rolled-back 20261227193000_espace_client_journal`, puis `prisma migrate deploy`.
-- Tant que la table manque : un retrait (fusion, effacement, départ…) aboutit sans trace ; inviter, entrer
-- et changer un rôle échouent ; changer le SIREN ou le type d'une fiche qui a des accès VIVANTS échoue aussi
-- (l'ancien CHECK refuse `entreprise_changee`) : sens fermé, rien n'est écrit. Après la mise en ligne,
-- contrôler `prisma migrate status`, et n'ouvrir l'espace qu'une fois cette migration appliquée.
-- Retour arrière : `rollback.sql`.
SET lock_timeout = '5s';

CREATE TABLE "espace_client_journal" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "client_id" UUID NOT NULL,
    "membre_id" UUID,
    "action" VARCHAR(30) NOT NULL,
    "motif" VARCHAR(20),
    "role" VARCHAR(20),
    "acteur_type" VARCHAR(10) NOT NULL,
    "acteur_id" UUID,
    "piece_type" VARCHAR(30),
    "piece_id" UUID,
    "cree_le" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "espace_client_journal_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "espace_client_journal_action_check"
      CHECK ("action" IN ('lien_demande', 'lien_envoye', 'connexion', 'piece_ouverte', 'membre_invite',
             'membre_retire', 'role_change', 'adresse_changee', 'acces_coupes', 'changement_espace')),
    CONSTRAINT "espace_client_journal_membre_check"
      CHECK ("membre_id" IS NOT NULL OR "action" = 'acces_coupes'),
    CONSTRAINT "espace_client_journal_motif_check"
      CHECK ("motif" IN ('retrait', 'contact_parti', 'fusion', 'fiche_archivee',
             'effacement', 'dormant', 'acces_coupes', 'entreprise_changee')),
    CONSTRAINT "espace_client_journal_motif_present_check"
      CHECK (("motif" IS NOT NULL) = ("action" = 'membre_retire')),
    CONSTRAINT "espace_client_journal_role_check"
      CHECK ("role" IN ('responsable', 'facturation', 'formation_rh', 'lecteur')),
    CONSTRAINT "espace_client_journal_role_present_check"
      CHECK (("role" IS NOT NULL) = ("action" IN ('membre_invite', 'role_change'))),
    CONSTRAINT "espace_client_journal_acteur_type_check"
      CHECK ("acteur_type" IN ('membre', 'console', 'systeme', 'public')),
    CONSTRAINT "espace_client_journal_acteur_id_check"
      CHECK (("acteur_id" IS NOT NULL) = ("acteur_type" IN ('membre', 'console'))),
    CONSTRAINT "espace_client_journal_piece_check"
      CHECK (("piece_type" IS NOT NULL) = ("action" = 'piece_ouverte')
         AND ("piece_id" IS NOT NULL) = ("action" = 'piece_ouverte'))
);
CREATE INDEX "espace_client_journal_client_id_cree_le_idx"
  ON "espace_client_journal"("client_id", "cree_le");
CREATE INDEX "espace_client_journal_membre_id_cree_le_idx"
  ON "espace_client_journal"("membre_id", "cree_le");
CREATE INDEX "espace_client_journal_cree_le_idx" ON "espace_client_journal"("cree_le");

CREATE FUNCTION "espace_client_journal_garde"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' AND current_setting('axion.effacement_rgpd', true) = 'on' THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'espace_client_journal : ajout seul (% refusé)', TG_OP
    USING ERRCODE = 'restrict_violation';
END $$;
CREATE TRIGGER "espace_client_journal_ajout_seul" BEFORE UPDATE OR DELETE
  ON "espace_client_journal" FOR EACH ROW EXECUTE FUNCTION "espace_client_journal_garde"();
CREATE TRIGGER "espace_client_journal_pas_de_truncate" BEFORE TRUNCATE
  ON "espace_client_journal" FOR EACH STATEMENT EXECUTE FUNCTION "espace_client_journal_garde"();

-- Le plafond des demandes de lien compte les liens par nature sur la dernière heure.
CREATE INDEX "espace_client_liens_nature_cree_le_idx" ON "espace_client_liens"("nature", "cree_le");

ALTER TABLE "espace_client_membres"
  DROP CONSTRAINT "espace_client_membres_retire_motif_check",
  ADD CONSTRAINT "espace_client_membres_retire_motif_check"
    CHECK ("retire_motif" IN ('retrait', 'contact_parti', 'fusion', 'fiche_archivee',
           'effacement', 'dormant', 'acces_coupes', 'entreprise_changee'));

-- Le réglage ne déborde pas sur les migrations suivantes de la même connexion.
RESET lock_timeout;
