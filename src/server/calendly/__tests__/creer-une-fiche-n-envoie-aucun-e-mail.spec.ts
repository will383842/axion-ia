// Audit PR 3285 (2026-12-07) — ⛔ AUCUN E-MAIL ne part de la création de fiche ni du rattrapage.
//
// Deux verrous, qui rougissent vraiment :
//   1. à l'exécution : la file d'e-mails et le transport sont remplacés par des espions ; une création,
//      un rattachement et un passage de rattrapage complets ne les appellent jamais ;
//   2. statiquement : le graphe d'imports (transitif, dans `src/`) de la fonction commune, du rattrapage
//      et du script n'atteint AUCUN module d'envoi. Un `import { enqueueEmail }` ajouté demain, même
//      sans être appelé dans un test, le fait rougir.

import { existsSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const espions = vi.hoisted(() => ({ enqueueEmail: vi.fn(), sendMail: vi.fn() }));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: espions.enqueueEmail }));
vi.mock("nodemailer", () => ({
  default: { createTransport: () => ({ sendMail: espions.sendMail }) },
  createTransport: () => ({ sendMail: espions.sendMail }),
}));
vi.mock("@/lib/pii-crypto", () => ({ encryptPii: (v: string) => v, decryptPii: (v: string) => v }));
vi.mock("@/lib/security/email-hash", () => ({
  hashEmailForLookup: (v: string | null | undefined) => (v ? `h:${v.trim().toLowerCase()}` : null),
}));
vi.mock("@/lib/rgpd-erase", () => ({ ERASED_PLACEHOLDER: "[effacé]" }));
vi.mock("@/lib/observability/sentry-capture", () => ({ capturerException: vi.fn() }));
vi.mock("../api", () => ({ fetchCalendlyInvitee: vi.fn(async () => ({ ok: false })) }));
vi.mock("../rattachement-apporteur", () => ({
  chargerFichesPourNoms: async () => [],
  chargerFichesPourNomsAvecPlafond: async () => ({ fiches: [], plafondAtteint: false }),
  fichesAuNomDans: () => [],
}));

const etat = vi.hoisted(() => ({
  lignes: [] as Record<string, unknown>[],
  fiches: [] as Array<{ id: string; details: unknown }>,
  creees: 0,
}));
vi.mock("@/lib/prisma", () => {
  const tx = {
    $executeRaw: async () => 0,
    submission: {
      findMany: async () => etat.fiches,
      create: async () => ({ id: `fiche-${++etat.creees}` }),
    },
    calendlyEvent: { updateMany: async () => ({ count: 1 }) },
    activityLog: { create: async () => ({}) },
  };
  return {
    prisma: {
      calendlyEvent: {
        findUnique: async (a: { where: { id: string } }) =>
          etat.lignes.find((l) => l["id"] === a.where.id) ?? null,
        findMany: async () => etat.lignes,
      },
      submission: tx.submission,
      $transaction: async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx),
    },
  };
});

import { assurerFicheApporteur, rattraperFichesApporteur } from "../assurer-fiche-apporteur";

const ligne = (id: string): Record<string, unknown> => ({
  id,
  status: "completed",
  eventTypeName: "Échange apporteur",
  typeRendezVous: "apporteur",
  linkedSubmissionId: null,
  linkedJobApplicationId: null,
  inviteeName: "ANDELE",
  inviteeEmail: "a@exemple.fr",
  inviteePhone: null,
  inviteeUri: null,
  eventUri: null,
  rawPayload: { invitee: { email: "a@exemple.fr", name: "ANDELE" } },
  suivi: { decision: "retenu" },
});

beforeEach(() => {
  etat.lignes = [];
  etat.fiches = [];
  etat.creees = 0;
  espions.enqueueEmail.mockReset();
  espions.sendMail.mockReset();
});

describe("⛔ créer ou rattacher une fiche n'envoie aucun e-mail (exécution)", () => {
  it("création d'une fiche (nom en un mot)", async () => {
    etat.lignes = [ligne("rdv-1")];
    expect((await assurerFicheApporteur("rdv-1", { source: "enrichissement" })).etat).toBe("cree");
    expect(espions.enqueueEmail).not.toHaveBeenCalled();
    expect(espions.sendMail).not.toHaveBeenCalled();
  });

  it("rattachement à une fiche existante", async () => {
    etat.lignes = [ligne("rdv-1")];
    etat.fiches = [
      {
        id: "fiche-x",
        details: { unifiedType: "recrutement", subType: "candidature-commerciale" },
      },
    ];
    expect((await assurerFicheApporteur("rdv-1", { source: "issue" })).etat).toBe("rattache");
    expect(espions.enqueueEmail).not.toHaveBeenCalled();
    expect(espions.sendMail).not.toHaveBeenCalled();
  });

  it("passage de rattrapage complet (écriture)", async () => {
    etat.lignes = [ligne("rdv-1"), ligne("rdv-2")];
    const b = await rattraperFichesApporteur({ lot: 10 });
    expect(b.crees).toBe(2);
    expect(espions.enqueueEmail).not.toHaveBeenCalled();
    expect(espions.sendMail).not.toHaveBeenCalled();
  });
});

// ── Verrou statique ─────────────────────────────────────────────────────────

const RACINE = process.cwd();
// Commentaires retirés seulement en DÉBUT de ligne : un `next/*` ou une URL `https://` au milieu d'une
// ligne ne doit pas avaler la suite du fichier (et ses imports).
const code = (t: string): string =>
  t.replace(/^\s*\/\*[\s\S]*?\*\//gm, "").replace(/^\s*\/\/.*$/gm, "");

function resoudre(depuis: string, spec: string): string | null {
  let base: string;
  if (spec.startsWith("@/")) base = join(RACINE, "src", spec.slice(2));
  else if (spec.startsWith(".")) base = resolve(dirname(depuis), spec);
  else return null; // paquet externe : noté à part
  for (const c of [base, `${base}.ts`, `${base}.tsx`, join(base, "index.ts")]) {
    if (existsSync(c) && c.match(/\.tsx?$/)) return c;
  }
  return null;
}

// Arrêt du parcours : `rgpd-erase.ts` n'est importé que pour la CONSTANTE `ERASED_PLACEHOLDER`, et
// son propre graphe (synchro partenaires → notifications) sait envoyer des e-mails. On ne le descend
// pas ; un test ci-dessous vérifie qu'on n'en importe que cette constante.
const ARRETS = new Set([join(RACINE, "src/lib/rgpd-erase.ts")]);

function graphe(entrees: readonly string[]): { fichiers: Set<string>; paquets: Set<string> } {
  const fichiers = new Set<string>();
  const paquets = new Set<string>();
  const pile = entrees.map((e) => join(RACINE, e));
  while (pile.length > 0) {
    const f = pile.pop()!;
    if (fichiers.has(f) || ARRETS.has(f)) continue;
    fichiers.add(f);
    const texte = code(readFileSync(f, "utf8"));
    // `import … from "x"`, `export … from "x"`, `import("x")` — pas les `import type`.
    const motif =
      /(?:import|export)\s+(?!type\b)[^"';]*?from\s*["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)/g;
    for (const m of texte.matchAll(motif)) {
      const spec = (m[1] ?? m[2])!;
      const cible = resoudre(f, spec);
      if (cible) pile.push(cible);
      else if (!spec.startsWith(".") && !spec.startsWith("@/")) paquets.add(spec);
    }
  }
  return { fichiers, paquets };
}

describe("⛔ créer ou rattacher une fiche n'envoie aucun e-mail (graphe d'imports)", () => {
  const { fichiers, paquets } = graphe([
    "src/server/calendly/assurer-fiche-apporteur.ts",
    "src/features/apporteurs-reseau/rattrapage-rendez-vous.ts",
    "scripts/rattrapage-rendez-vous-apporteurs.ts",
  ]);
  const chemins = [...fichiers].map((f) => relative(RACINE, f).split(sep).join("/"));

  it("contre-témoin : le graphe contient bien la fonction commune et ses voisins", () => {
    expect(chemins).toContain("src/server/calendly/assurer-fiche-apporteur.ts");
    expect(chemins).toContain("src/server/calendly/fiche-rendez-vous-apporteur.ts");
    expect(chemins).toContain("src/server/calendly/rattachement-apporteur.ts");
  });

  it("de `rgpd-erase`, le graphe n'importe que la constante ERASED_PLACEHOLDER", () => {
    for (const c of chemins) {
      const t = code(readFileSync(join(RACINE, c), "utf8"));
      for (const m of t.matchAll(/import\s+\{([^}]*)\}\s*from\s*["']@\/lib\/rgpd-erase["']/g)) {
        expect(
          m[1]!
            .split(",")
            .map((x) => x.trim())
            .filter(Boolean),
          c,
        ).toEqual(["ERASED_PLACEHOLDER"]);
      }
    }
  });

  it("aucun module de file ou d'envoi d'e-mail n'est atteint", () => {
    const envoi = chemins.filter((c) =>
      /^src\/server\/queue\/|^src\/server\/email|^src\/lib\/email|^src\/emails\/|mailer|zeptomail/i.test(
        c,
      ),
    );
    expect(envoi).toEqual([]);
    expect([...paquets].filter((p) => /mail|bullmq|resend/i.test(p))).toEqual([]);
  });

  it("aucun fichier du graphe n'appelle enqueueEmail / sendMail / envoyerEmail", () => {
    const appelants = chemins.filter((c) =>
      /\b(enqueueEmail|sendMail|envoyerEmail|envoyerLien|envoyerIssue)\s*\(/.test(
        code(readFileSync(join(RACINE, c), "utf8")),
      ),
    );
    expect(appelants).toEqual([]);
  });
});
