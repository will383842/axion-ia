-- M-CH2, challenges 2027 : règlement accepté, « présenté par », clé des primes de présentation, lots remis,
-- enveloppes du budget, correction d'une prime, décision à la main sur une Journée, plafond du total versé.
-- À mettre en ligne SEULE, après M-CH1 (20261226150000) vérifiée en production.
--
-- AJOUT SEUL : colonnes nullables SANS valeur par défaut sur trois tables existantes, cinq tables neuves,
-- aucune clé étrangère, aucune énumération Postgres. La migration n'écrit aucune ligne.
--
-- UN SEUL RETRAIT, un index (aucune donnée) : « une prime par challenge et par apporteur » devient deux index
-- uniques partiels, créés AVANT que l'ancien soit retiré ; la table n'est jamais sans garde. Une prime ordinaire
-- (`presente_id` nul, donc toute prime déjà en base et toute prime écrite par le code actuel) garde exactement
-- la même unicité et la même erreur (P2002). Seules les primes de présentation peuvent être plusieurs.
--
-- Fenêtre app/worker : l'ANCIEN client Prisma ignore ces objets et continue. Le NOUVEAU client, lui, demande les
-- colonnes neuves : sur une base pas encore migrée, une lecture sans `select` échoue (P2022). Après la mise en
-- ligne, vérifier la colonne `presente_id` en base, pas seulement le déploiement vert.

ALTER TABLE "challenges_apporteur" ADD COLUMN "acceptation_requise" BOOLEAN;

ALTER TABLE "challenges_primes" ADD COLUMN "presente_id" UUID,
  ADD COLUMN "montant_corrige_ht_cents" INTEGER,
  ADD COLUMN "correction_code" VARCHAR(30),
  ADD COLUMN "correction_motif" VARCHAR(300),
  ADD COLUMN "corrigee_par" VARCHAR(64),
  ADD COLUMN "corrigee_at" TIMESTAMPTZ(3);
ALTER TABLE "challenges_primes" ADD CONSTRAINT "challenges_primes_correction_code_check"
  CHECK ("correction_code" IN ('erreur_calcul', 'journee_mal_comptee', 'reglage_errone', 'autre'));
ALTER TABLE "challenges_primes" ADD CONSTRAINT "challenges_primes_correction_complete_check"
  CHECK ("montant_corrige_ht_cents" IS NULL OR ("montant_corrige_ht_cents" > 0 AND "correction_code" IS NOT NULL
    AND "correction_motif" IS NOT NULL AND "corrigee_par" IS NOT NULL AND "corrigee_at" IS NOT NULL));

-- Bénéficiaire = `apporteur_id`. Prime du parrain : `presente_id` est quelqu'un d'autre ; prime du présenté :
-- `presente_id` = `apporteur_id`.
CREATE UNIQUE INDEX "challenges_primes_une_ordinaire_uniq" ON "challenges_primes"("challenge_id", "apporteur_id")
  WHERE "presente_id" IS NULL;
CREATE UNIQUE INDEX "challenges_primes_une_par_presente_uniq" ON "challenges_primes"("challenge_id", "apporteur_id", "presente_id")
  WHERE "presente_id" IS NOT NULL;
-- Un présenté ne fonde, tous challenges confondus, qu'une prime côté parrain et une côté présenté.
CREATE UNIQUE INDEX "challenges_primes_presente_une_fois_uniq" ON "challenges_primes"("presente_id", ("apporteur_id" = "presente_id"))
  WHERE "presente_id" IS NOT NULL AND "statut" <> 'refusee';
CREATE INDEX "challenges_primes_challenge_id_idx" ON "challenges_primes"("challenge_id");
DROP INDEX "challenges_primes_challenge_id_apporteur_id_key";

ALTER TABLE "challenges_primes_versements" ADD COLUMN "version_reglement" INTEGER,
  ADD COLUMN "payable_le" DATE;

CREATE TABLE "challenges_acceptations" (
    "id" UUID NOT NULL,
    "challenge_id" UUID NOT NULL,
    "apporteur_id" UUID NOT NULL,
    "version_reglement" INTEGER NOT NULL,
    "empreinte_sha256" CHAR(64) NOT NULL,
    "accepte_le" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "canal" VARCHAR(20) NOT NULL,
    "ip_hash" VARCHAR(64),
    "saisie_par" VARCHAR(64),
    "ip_videe_le" TIMESTAMPTZ(3),

    CONSTRAINT "challenges_acceptations_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "challenges_acceptations_version_check" CHECK ("version_reglement" >= 1),
    CONSTRAINT "challenges_acceptations_canal_check" CHECK ("canal" IN ('espace_clic', 'courriel_archive')),
    CONSTRAINT "challenges_acceptations_ip_videe_check" CHECK ("ip_videe_le" IS NULL OR "ip_hash" IS NULL),
    CONSTRAINT "challenges_acceptations_courriel_check" CHECK ("canal" <> 'courriel_archive' OR "saisie_par" IS NOT NULL)
);
CREATE UNIQUE INDEX "challenges_acceptations_une_par_version_key" ON "challenges_acceptations"("challenge_id", "apporteur_id", "version_reglement");
CREATE INDEX "challenges_acceptations_apporteur_id_idx" ON "challenges_acceptations"("apporteur_id");

CREATE TABLE "presentations_contact" (
    "id" UUID NOT NULL,
    "presentateur_id" UUID,
    "submission_id" UUID,
    "presente_id" UUID,
    "code_lien" VARCHAR(32),
    "source" VARCHAR(20) NOT NULL,
    "presente_le" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "coupe_le" TIMESTAMPTZ(3),
    "coupe_motif" VARCHAR(300),
    "maj_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "presentations_contact_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "presentations_contact_source_check" CHECK ("source" IN ('lien', 'champ', 'console')),
    CONSTRAINT "presentations_contact_pas_soi_meme_check" CHECK ("presentateur_id" <> "presente_id"),
    CONSTRAINT "presentations_contact_entiere_ou_coupee_check" CHECK ("coupe_le" IS NOT NULL
      OR ("presentateur_id" IS NOT NULL AND ("submission_id" IS NOT NULL OR "presente_id" IS NOT NULL))),
    CONSTRAINT "presentations_contact_code_suit_presentateur_check" CHECK ("presentateur_id" IS NOT NULL OR "code_lien" IS NULL)
);
CREATE UNIQUE INDEX "presentations_contact_submission_id_key" ON "presentations_contact"("submission_id");
CREATE UNIQUE INDEX "presentations_contact_presente_id_key" ON "presentations_contact"("presente_id");
CREATE INDEX "presentations_contact_presentateur_id_idx" ON "presentations_contact"("presentateur_id");

CREATE TABLE "challenges_remises_lots" (
    "id" UUID NOT NULL,
    "prime_id" UUID NOT NULL,
    "palier_rang" SMALLINT NOT NULL,
    "type_recompense" VARCHAR(20) NOT NULL,
    "libelle" VARCHAR(200) NOT NULL,
    "valeur_ht_cents" INTEGER NOT NULL,
    "statut" VARCHAR(20) NOT NULL DEFAULT 'lot_a_commander',
    "choisi_le" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fournisseur" VARCHAR(160),
    "facture_fournisseur_numero" VARCHAR(80),
    "facture_fournisseur_cle" VARCHAR(300),
    "cout_reel_ttc_cents" INTEGER,
    "commande_le" DATE,
    "remis_le" DATE,
    "preuve_remise" VARCHAR(500),
    "adresse_livraison" TEXT,
    "adresse_videe_le" TIMESTAMPTZ(3),
    "motif" VARCHAR(300),
    "modifie_par" VARCHAR(64),
    "cree_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "maj_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "challenges_remises_lots_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "challenges_remises_lots_adresse_videe_check" CHECK ("adresse_videe_le" IS NULL OR "adresse_livraison" IS NULL),
    CONSTRAINT "challenges_remises_lots_rang_check" CHECK ("palier_rang" >= 1),
    CONSTRAINT "challenges_remises_lots_type_check" CHECK ("type_recompense" IN ('bon_achat', 'coffret', 'voyage', 'objet', 'autre')),
    CONSTRAINT "challenges_remises_lots_valeur_check" CHECK ("valeur_ht_cents" > 0),
    CONSTRAINT "challenges_remises_lots_cout_check" CHECK ("cout_reel_ttc_cents" >= 0),
    CONSTRAINT "challenges_remises_lots_statut_check" CHECK ("statut" IN ('lot_a_commander', 'commande', 'remis', 'refuse')),
    CONSTRAINT "challenges_remises_lots_remis_prouve_check" CHECK ("statut" <> 'remis' OR ("remis_le" IS NOT NULL AND "preuve_remise" IS NOT NULL)),
    CONSTRAINT "challenges_remises_lots_refus_motive_check" CHECK ("statut" <> 'refuse' OR "motif" IS NOT NULL)
);
CREATE UNIQUE INDEX "challenges_remises_lots_un_en_cours_uniq" ON "challenges_remises_lots"("prime_id", "palier_rang")
  WHERE "statut" <> 'refuse';
CREATE INDEX "challenges_remises_lots_prime_id_idx" ON "challenges_remises_lots"("prime_id");
CREATE INDEX "challenges_remises_lots_statut_idx" ON "challenges_remises_lots"("statut");

CREATE TABLE "challenges_enveloppes" (
    "id" UUID NOT NULL,
    "annee" SMALLINT NOT NULL,
    "bloc" VARCHAR(30) NOT NULL,
    "montant_ht_cents" INTEGER NOT NULL,
    "alerte_pct" SMALLINT,
    "alerte_le" TIMESTAMPTZ(3),
    "modifie_par" VARCHAR(64),
    "modifie_le" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "motif" VARCHAR(300),

    CONSTRAINT "challenges_enveloppes_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "challenges_enveloppes_annee_check" CHECK ("annee" BETWEEN 2026 AND 2100),
    CONSTRAINT "challenges_enveloppes_bloc_check" CHECK ("bloc" IN ('mensuel', 'temps_fort', 'demarrage', 'annuel', 'cooptation', 'entrants_decembre', 'nature', 'reserve')),
    CONSTRAINT "challenges_enveloppes_montant_check" CHECK ("montant_ht_cents" >= 0),
    CONSTRAINT "challenges_enveloppes_alerte_check" CHECK ("alerte_pct" > 0)
);
CREATE UNIQUE INDEX "challenges_enveloppes_annee_bloc_key" ON "challenges_enveloppes"("annee", "bloc");

CREATE TABLE "challenges_decisions_journees" (
    "id" UUID NOT NULL,
    "challenge_id" UUID NOT NULL,
    "apporteur_id" UUID NOT NULL,
    "facture_id" UUID NOT NULL,
    "decision" VARCHAR(10) NOT NULL,
    "journees" SMALLINT,
    "motif" VARCHAR(300) NOT NULL,
    "decidee_par" VARCHAR(64) NOT NULL,
    "decidee_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "annulee_le" TIMESTAMPTZ(3),
    "maj_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "challenges_decisions_journees_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "challenges_decisions_journees_decision_check" CHECK ("decision" IN ('compter', 'ecarter')),
    CONSTRAINT "challenges_decisions_journees_nombre_check" CHECK ("journees" >= 1),
    CONSTRAINT "challenges_decisions_journees_motif_check" CHECK (btrim("motif") <> '')
);
CREATE UNIQUE INDEX "challenges_decisions_journees_une_par_facture_key" ON "challenges_decisions_journees"("challenge_id", "apporteur_id", "facture_id");
CREATE INDEX "challenges_decisions_journees_apporteur_id_idx" ON "challenges_decisions_journees"("apporteur_id");

-- Même règle que M-CH1 pour une prime ordinaire (une par période et par niveau). Une prime de présentation n'est
-- ni comptée ni bloquée par cette règle, mais elle ne peut naître que d'un challenge de niveau `cooptation`,
-- et un tel challenge n'admet pas de prime ordinaire.
CREATE OR REPLACE FUNCTION "challenges_primes_une_par_periode"() RETURNS trigger AS $$
BEGIN
  IF (NEW."presente_id" IS NOT NULL) <> EXISTS (
    SELECT 1 FROM "challenges_apporteur" ce WHERE ce."id" = NEW."challenge_id" AND ce."niveau" = 'cooptation'
  ) THEN
    RAISE EXCEPTION 'challenges_primes : prime de présentation et challenge de présentation vont ensemble';
  END IF;
  IF NEW."presente_id" IS NOT NULL THEN
    RETURN NEW;
  END IF;
  IF NEW."statut" <> 'refusee' AND EXISTS (
    SELECT 1
    FROM "challenges_primes" p
    JOIN "challenges_apporteur" autre ON autre."id" = p."challenge_id"
    JOIN "challenges_apporteur" ce ON ce."id" = NEW."challenge_id"
    WHERE p."apporteur_id" = NEW."apporteur_id"
      AND p."presente_id" IS NULL
      AND p."statut" <> 'refusee'
      AND COALESCE(ce."niveau", 'mensuel') = COALESCE(autre."niveau", 'mensuel')
      AND ce."debut_le" <= autre."fin_le" AND autre."debut_le" <= ce."fin_le"
  ) THEN
    RAISE EXCEPTION 'challenges_primes : une seule prime par apporteur et par période';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Une acceptation est une preuve : ni suppression, ni modification. Seule exception : vider l'empreinte
-- d'adresse IP (effacement demandé par la personne), une seule fois, en datant le geste.
CREATE OR REPLACE FUNCTION "challenges_acceptations_ajout_seul"() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW."ip_hash" IS NULL AND NEW."ip_videe_le" IS NOT NULL AND OLD."ip_videe_le" IS NULL
    AND (to_jsonb(NEW) - 'ip_hash' - 'ip_videe_le') = (to_jsonb(OLD) - 'ip_hash' - 'ip_videe_le') THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'challenges_acceptations : preuve en ajout seul';
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "challenges_acceptations_ajout_seul_trg"
  BEFORE UPDATE OR DELETE ON "challenges_acceptations"
  FOR EACH ROW EXECUTE FUNCTION "challenges_acceptations_ajout_seul"();

CREATE OR REPLACE FUNCTION "challenges_mch2_pas_de_delete"() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION '% : une ligne ne se supprime pas', TG_TABLE_NAME;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "challenges_remises_lots_pas_de_delete_trg"
  BEFORE DELETE ON "challenges_remises_lots"
  FOR EACH ROW EXECUTE FUNCTION "challenges_mch2_pas_de_delete"();
CREATE TRIGGER "challenges_decisions_journees_pas_de_delete_trg"
  BEFORE DELETE ON "challenges_decisions_journees"
  FOR EACH ROW EXECUTE FUNCTION "challenges_mch2_pas_de_delete"();

-- Une prime se verse palier par palier, chaque palier donnant la DIFFÉRENCE avec le précédent : la somme des
-- versements validés (ou à reprendre) ne dépasse jamais le montant de la prime (le montant corrigé s'il existe).
-- Contrôlé quand un versement est VALIDÉ : en attente, il n'engage rien. Le montant de la prime s'écrit donc AVANT
-- la validation du versement, dans la même transaction. L'écriture à vide sur la prime met en file deux validations
-- simultanées et, contrairement à un simple verrou, refuse celle dont l'instantané est périmé (Serializable).
-- Limite : baisser ensuite la prime n'est pas contrôlé (baisser d'abord le versement).
-- `OR REPLACE` sur le déclencheur : après `rollback.sql`, il est resté en place (sans effet) sur cette table.
CREATE OR REPLACE FUNCTION "challenges_primes_versements_total"() RETURNS trigger AS $$
DECLARE plafond INTEGER; deja BIGINT;
BEGIN
  IF NEW."statut" <> 'validee' THEN RETURN NEW; END IF;
  UPDATE "challenges_primes" p SET "maj_at" = p."maj_at" WHERE p."id" = NEW."prime_id"
    RETURNING COALESCE(p."montant_corrige_ht_cents", p."montant_ht_cents") INTO plafond;
  SELECT COALESCE(SUM(v."montant_ht_cents"), 0) INTO deja FROM "challenges_primes_versements" v
   WHERE v."prime_id" = NEW."prime_id" AND v."id" <> NEW."id" AND v."statut" IN ('validee', 'a_reprendre');
  IF plafond IS NULL OR deja + NEW."montant_ht_cents" > plafond THEN
    RAISE EXCEPTION 'challenges_primes_versements : le total versé dépasse le montant de la prime';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE OR REPLACE TRIGGER "challenges_primes_versements_total_trg"
  BEFORE INSERT OR UPDATE ON "challenges_primes_versements"
  FOR EACH ROW EXECUTE FUNCTION "challenges_primes_versements_total"();
