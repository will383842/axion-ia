// 🔴 Le passage AFFICHE, il n'agit pas : aucune écriture dans le journal d'envoi, aucune file,
// aucune relance ; et aucun autre lecteur de la table (donc aucun plafond ni statistique).
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  clientDouble,
  creerPrisma,
  empreinte,
  etatVierge,
  message,
  type EtatBase,
} from "./doublures";

const h = vi.hoisted(() => ({ prisma: null as unknown }));
vi.mock("@/lib/prisma", () => ({
  get prisma() {
    return h.prisma;
  },
}));
vi.mock("@/server/queue/lib/sentry-worker", () => ({ captureWorkerError: vi.fn() }));

import { passerEnvoyesZoho, reinitialiserJournaux } from "../passage";

let etat: EtatBase;
beforeEach(() => {
  etat = etatVierge();
  h.prisma = creerPrisma(etat);
  process.env["ZOHO_ENVOYES_SYNC"] = "true";
  process.env["DATABASE_URL"] = "postgresql://u:p@db.local/x";
  reinitialiserJournaux();
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

describe("comportement", () => {
  it("un passage complet n'appelle aucune écriture de EmailLog / EmailManuel (elles LÈVENT si appelées)", async () => {
    etat.connus.apporteur.push(empreinte("camille@exemple.fr"));
    const { client } = clientDouble([message({ messageId: "1" }), message({ messageId: "2" })]);
    await expect(passerEnvoyesZoho({ client })).resolves.toMatchObject({
      erreurs: 0,
      enregistres: 2,
    });
  });
});

const RACINE = process.cwd();
function fichiers(dossier: string): string[] {
  return readdirSync(dossier).flatMap((nom) => {
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory())
      return nom === "__tests__" || nom === "node_modules" ? [] : fichiers(chemin);
    return /\.(ts|tsx)$/.test(nom) && !/\.(spec|test)\./.test(nom) ? [chemin] : [];
  });
}

describe("garde statique", () => {
  const passage = readFileSync(
    join(RACINE, "src/features/admin-emails/zoho-envoyes/passage.ts"),
    "utf8",
  );
  const code = passage
    .split("\n")
    .filter((l) => !l.trim().startsWith("//"))
    .join("\n");

  it("le module n'importe ni la file, ni l'enfileur d'e-mails, ni les relances", () => {
    for (const interdit of [
      /server\/queue\/queues/,
      /enfileur-email/,
      /relances-/,
      /annulerRelances/,
    ]) {
      expect(code).not.toMatch(interdit);
    }
  });

  it("le module n'écrit dans aucune autre table que `emails_zoho_envoyes` et `settings`", () => {
    const ecritures = [
      ...code.matchAll(
        /prisma\.(\w+)\.(create|createMany|update|updateMany|upsert|delete|deleteMany)\b/g,
      ),
    ];
    expect(new Set(ecritures.map((m) => m[1]))).toEqual(new Set(["setting", "emailZohoEnvoye"]));
    expect(code).not.toMatch(/emailZohoEnvoye\.(delete|deleteMany)/);
  });

  it("aucun fichier hors liste blanche ne mentionne `emailZohoEnvoye` (ni plafond ni statistique ne peut le lire)", () => {
    const BLANCHE = [
      "src/features/admin-emails/zoho-envoyes/passage.ts",
      "src/features/admin-emails/emails-de-la-personne.ts",
      // Fil de la conversation (L5b) : lecture seule, pour l'AFFICHAGE sur la fiche d'une demande ;
      // aucun effet sur les envois, les plafonds ni les statistiques.
      "src/features/echanges/fil-conversation.ts",
      "src/lib/rgpd-dossier-client.ts",
      "src/lib/rgpd-erase.ts",
      // Registre de rotation de la clé PII : des NOMS de colonnes seulement, aucune lecture.
      "src/lib/pii-colonnes-chiffrees.ts",
    ];
    const fautifs = fichiers(join(RACINE, "src"))
      .map((f) => relative(RACINE, f).split("\\").join("/"))
      .filter((f) => !BLANCHE.includes(f))
      .filter((f) => /emailZohoEnvoye/.test(readFileSync(join(RACINE, f), "utf8")));
    expect(fautifs).toEqual([]);
  });
});
