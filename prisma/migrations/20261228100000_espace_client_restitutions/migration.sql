-- Espace client entreprise, M4 (ADR 0086, lot L8) : présence et satisfaction moyennes, en AJOUT SEUL.
-- Une table neuve, vide. Aucune table existante n'est touchée, aucune ligne n'est écrite ni supprimée.
--
-- Une ligne par (session, entreprise), publiée une fois pour toutes. Elle ne porte aucune personne : ni nom,
-- ni identifiant de stagiaire, ni réponse. Valeur NULL = moins de 5 personnes mesurées, définitivement ;
-- l'effectif n'est alors pas écrit non plus. Les bornes (5 à 95 %, 1,2 à 4,8 sur 5) sont tenues ici aussi :
-- un résultat parfait dirait la réponse de chacun.
--
-- Aucune clé étrangère, comme `espace_client_journal` : CASCADE ou SET NULL réécriraient une ligne figée.
-- UPDATE, DELETE et TRUNCATE sont toujours refusés. Le drapeau `axion.effacement_rgpd` n'ouvre rien ici.
--
-- Échec (P3009) : `prisma migrate resolve --rolled-back 20261228100000_espace_client_restitutions`, puis
-- `prisma migrate deploy`. Tant que la table manque, l'espace n'affiche aucun chiffre et la tâche s'arrête.
--
-- Retour arrière : `rollback.sql`, qui met la table de côté sous le nom `espace_client_restitutions_r1228`.
-- Il ne se joue qu'UNE fois. AVANT de rejouer cette migration ensuite, garder `RESTITUTION_DEPUIS` à `null`
-- jusqu'à la recopie des lignes mises de côté : sinon les mêmes sessions seraient publiées une seconde fois,
-- avec des données plus récentes, et la différence se lirait. Recopie, juste après ce fichier :
--   INSERT INTO "espace_client_restitutions" SELECT * FROM "espace_client_restitutions_r1228";
SET lock_timeout = '5s';

CREATE TABLE "espace_client_restitutions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "session_id" UUID NOT NULL,
    "client_id" UUID NOT NULL,
    "presence_pct" SMALLINT,
    "presence_effectif" INTEGER,
    "satisfaction_dixiemes" SMALLINT,
    "satisfaction_effectif" INTEGER,
    "publie_le" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "espace_client_restitutions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "espace_client_restitutions_presence_check"
      CHECK ("presence_pct" BETWEEN 5 AND 95),
    CONSTRAINT "espace_client_restitutions_presence_seuil_check"
      CHECK ("presence_effectif" >= 5),
    CONSTRAINT "espace_client_restitutions_presence_paire_check"
      CHECK (("presence_pct" IS NULL) = ("presence_effectif" IS NULL)),
    CONSTRAINT "espace_client_restitutions_satisfaction_check"
      CHECK ("satisfaction_dixiemes" BETWEEN 12 AND 48),
    CONSTRAINT "espace_client_restitutions_satisfaction_seuil_check"
      CHECK ("satisfaction_effectif" >= 5),
    CONSTRAINT "espace_client_restitutions_satisfaction_paire_check"
      CHECK (("satisfaction_dixiemes" IS NULL) = ("satisfaction_effectif" IS NULL))
);
CREATE UNIQUE INDEX "espace_client_restitutions_session_id_client_id_key"
  ON "espace_client_restitutions"("session_id", "client_id");
CREATE INDEX "espace_client_restitutions_client_id_idx"
  ON "espace_client_restitutions"("client_id");

CREATE FUNCTION "espace_client_restitutions_garde"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'espace_client_restitutions : ajout seul (% refusé)', TG_OP
    USING ERRCODE = 'restrict_violation';
END $$;
CREATE TRIGGER "espace_client_restitutions_ajout_seul" BEFORE UPDATE OR DELETE
  ON "espace_client_restitutions" FOR EACH ROW EXECUTE FUNCTION "espace_client_restitutions_garde"();
CREATE TRIGGER "espace_client_restitutions_pas_de_truncate" BEFORE TRUNCATE
  ON "espace_client_restitutions" FOR EACH STATEMENT EXECUTE FUNCTION "espace_client_restitutions_garde"();

-- Le réglage ne déborde pas sur les migrations suivantes de la même connexion.
RESET lock_timeout;
