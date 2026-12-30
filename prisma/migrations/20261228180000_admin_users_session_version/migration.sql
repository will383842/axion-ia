-- Version de session des comptes de la console (additive).
ALTER TABLE "admin_users" ADD COLUMN "session_version" INTEGER NOT NULL DEFAULT 0;
