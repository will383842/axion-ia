// Les réponses reçues par e-mail des candidats apporteurs (2026-09-27) sont
// des données de la personne : effacées à l'art. 17, restituées à l'art. 15,
// et purgées avec sa fiche. Ce fichier le garde.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

const deleteMany = vi.hoisted(() => vi.fn(async () => ({ count: 2 })));
vi.mock("@/lib/prisma", () => ({
  prisma: { submissionInboundReply: { deleteMany } },
}));

import { eraseReponsesEntrantesForEmail } from "../rgpd-erase";
import { hashEmailForLookup } from "../security/email-hash";

const lire = (chemin: string) => readFileSync(join(process.cwd(), chemin), "utf8");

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
  it("restitue date, objet, extrait déchiffré et nature, par la même empreinte", () => {
    const route = lire("src/app/api/gdpr-export/route.ts");
    // Même empreinte (L7 : plus, les fiches de la personne), jamais l'adresse en clair.
    expect(route).toMatch(/submissionInboundReply\.findMany\(\{[\s\S]*?fromEmailHash: lookupHash/);
    // Date, objet, extrait, texte entier : lus, puis rendus par l'aide qui déchiffre.
    expect(route).toMatch(
      /receivedAt: true,\s*subject: true,\s*excerpt: true,\s*corpsChiffre: true/,
    );
    expect(route).toMatch(/reponsesRecues: reponsesRecues\.reponses/);
    const aide = lire("src/lib/rgpd-echanges.ts");
    expect(aide).toMatch(/recueLe: r\.receivedAt/);
    expect(aide).toMatch(/objet: r\.subject/);
    expect(aide).toMatch(/extrait: extrait\.texte/);
    expect(aide).toMatch(/texte: lu\.texte/);
    expect(aide).toMatch(/reponseAutomatique: r\.auto/);
    expect(aide).toMatch(/decryptPii\(/);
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
