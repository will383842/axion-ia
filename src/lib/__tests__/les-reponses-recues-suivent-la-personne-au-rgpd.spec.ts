// Les réponses reçues par e-mail des candidats apporteurs (2026-09-27) sont
// des données de la personne : effacées à l'art. 17, restituées à l'art. 15,
// et purgées avec sa fiche. Ce fichier le garde.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it, vi } from "vitest";

const deleteMany = vi.hoisted(() => vi.fn(async () => ({ count: 2 })));
vi.mock("@/lib/prisma", () => ({
  prisma: { submissionInboundReply: { deleteMany } },
}));

import { encryptPii } from "../pii-crypto";
import { exporterReponsesRecues } from "../rgpd-echanges";
import { eraseReponsesEntrantesForEmail } from "../rgpd-erase";
import { hashEmailForLookup } from "../security/email-hash";

const lire = (chemin: string) => readFileSync(join(process.cwd(), chemin), "utf8");

beforeAll(() => {
  process.env["PII_ENCRYPTION_KEY"] = "b".repeat(64);
});

describe("🔴 art. 17 — l'effacement", () => {
  it("supprime les réponses par l'EMPREINTE de l'expéditeur, casse et espaces normalisés", async () => {
    const r = await eraseReponsesEntrantesForEmail("  Camille@Exemple.FR ");
    expect(r).toEqual({ supprimees: 2 });
    expect(deleteMany).toHaveBeenCalledWith({
      where: { fromEmailHash: hashEmailForLookup("camille@exemple.fr") },
    });
  });

  it("11/11/2026 — la route d'effacement ne l'appelle plus (mise à l'écart, rien n'est supprimé)", () => {
    const route = lire("src/app/api/gdpr-erase/route.ts");
    expect(route).not.toMatch(/eraseReponsesEntrantesForEmail\(email\)/);
    expect(route).toContain("ecarterPourDemandeEffacement(");
  });
});

describe("🔴 art. 15 — l'export", () => {
  it("restitue date, objet, extrait et texte déchiffrés, nature et pièces jointes, pour l'empreinte de la personne", () => {
    const texte = encryptPii("Bonjour, texte de test");
    const { reponses, avertissements } = exporterReponsesRecues(
      [
        {
          receivedAt: new Date("2026-01-02T10:00:00.000Z"),
          fromEmailHash: "h1",
          subject: "Objet",
          excerpt: encryptPii("Bonjour"),
          corpsChiffre: texte,
          auto: true,
          piecesJointes: 2,
        },
      ],
      "h1",
    );
    expect(avertissements).toEqual([]);
    expect(reponses[0]).toEqual({
      recueLe: new Date("2026-01-02T10:00:00.000Z"),
      objet: "Objet",
      extrait: "Bonjour",
      texte: "Bonjour, texte de test",
      reponseAutomatique: true,
      piecesJointes: 2,
    });
    expect(JSON.stringify(reponses)).not.toContain("h1");
  });
});

describe("🔴 minimisation et rétention — le schéma", () => {
  const schema = lire("prisma/schema.prisma");
  const modele = /model SubmissionInboundReply \{([\s\S]*?)\n\}/.exec(schema)?.[1] ?? "";

  it("le modèle existe", () => {
    expect(modele).not.toBe("");
  });

  it("il suit sa fiche : suppression EN CASCADE (effacement console ou RGPD)", () => {
    expect(modele).toMatch(
      /submission\s+Submission\s+@relation\(fields: \[submissionId\], references: \[id\], onDelete: Cascade\)/,
    );
  });

  it("aucune adresse en clair, aucun corps complet : une empreinte, un objet, un extrait", () => {
    expect(modele).toMatch(/fromEmailHash\s+String/);
    expect(modele).not.toMatch(/^\s*(email|fromEmail|fromAddress|body\w*|html|text)\s/m);
    expect(modele).toMatch(/excerpt\s+String\?/);
    expect(modele).toMatch(/subject\s+String\s+@db\.VarChar\(500\)/);
  });
});
