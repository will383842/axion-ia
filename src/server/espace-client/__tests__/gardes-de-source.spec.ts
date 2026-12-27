// @vitest-environment node
/**
 * Espace client (ADR 0086, lot L4), gardes lues dans le code :
 *   1. un seul chemin vers le cookie de session, et il est limité en débit ;
 *   2. la demande de lien n'a, avant sa réponse, aucun moyen de chercher une adresse ;
 *   3. les services d'accès ne lisent aucune pièce, aucun devis, aucun stagiaire ;
 *   4. rien n'allume l'interrupteur ; toute page et toute route de l'espace le lit en premier.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

const SRC = path.join(process.cwd(), "src");
const ROUTES = "app/[locale]/espace-client";
const SERVICES = "server/espace-client";

/** Le code sans ses commentaires. */
const code = (f: string): string =>
  readFileSync(path.join(SRC, f), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|\s)\/\/.*$/gm, "$1");

const sous = (dossier: string): string[] =>
  readdirSync(path.join(SRC, dossier), { recursive: true, encoding: "utf8" })
    .map((f) => path.posix.join(dossier, f.split(path.sep).join("/")))
    .filter((f) => /\.tsx?$/.test(f) && !/__tests__|\.(?:spec|test)\./.test(f));

const tout = sous(".").map((f) => f.replace(/^\.\//, ""));
const appelants = (motif: RegExp) => tout.filter((f) => motif.test(code(f))).sort();

describe("un seul chemin vers la session", () => {
  const ENTREE = `${ROUTES}/acces/valider/route.ts`;

  it("le balayage voit le dépôt", () => {
    expect(tout.length).toBeGreaterThan(1000);
    expect(tout).toContain(ENTREE);
  });

  it("une seule route pose le cookie de session", () => {
    expect(appelants(/\bposerSession\b/)).toEqual([ENTREE, `${SERVICES}/acces/http.ts`]);
  });

  it("le nom du cookie ne s'écrit que dans son module ; personne d'autre ne le pose", () => {
    expect(appelants(/__Secure-espace_client/)).toEqual([`${SERVICES}/routes.ts`]);
    expect(appelants(/cookies?\.set\(\s*COOKIE_(?:SESSION|ESPACE_CLIENT)\b/)).toEqual([
      `${SERVICES}/acces/http.ts`,
    ]);
  });

  it("une session ne se crée qu'en consommant un lien", () => {
    expect(appelants(/espaceClientSession\s*\.\s*(?:create|upsert)/)).toEqual([
      `${SERVICES}/acces/entrer.ts`,
    ]);
    expect(code(`${SERVICES}/acces/entrer.ts`).match(/^export /gm)).toHaveLength(1);
  });

  it("origine puis débit, AVANT de consommer", () => {
    const c = code(ENTREE);
    const rangs = ["refuserSiFerme(", "vientDuSite(", "limiterParIp(", "entrerParLien("].map((a) =>
      c.indexOf(a),
    );
    expect(rangs.every((r) => r > 0)).toBe(true);
    expect([...rangs].sort((a, b) => a - b)).toEqual(rangs);
  });
});

describe("la demande de lien ne peut rien apprendre avant sa réponse", () => {
  const DEMANDE = `${ROUTES}/demander-acces/envoi/route.ts`;

  it("ses imports sont une liste fermée, sans base", () => {
    const importes = [...code(DEMANDE).matchAll(/from "([^"]+)"/g)].map((m) => m[1]);
    expect(importes.sort()).toEqual([
      "@/lib/security/email-hash",
      "@/server/espace-client/acces/demander",
      "@/server/espace-client/acces/http",
      "@/server/espace-client/routes",
      "next/server",
      "zod",
    ]);
  });

  it("le travail n'est appelé que dans `after`", () => {
    const c = code(DEMANDE);
    expect(c.match(/traiterDemandeDeLien\(/g)).toHaveLength(1);
    expect(c).toContain("after(() => traiterDemandeDeLien(adresse))");
  });
});

describe("cloisonnement des services d'accès", () => {
  const PERMIS = new Set([
    // Le nom du compte qui a fait le geste, pour le journal affiché à la console.
    "adminUser",
    // L'alerte de plafond, sans adresse ni entreprise.
    // La fiche a-t-elle changé d'entreprise depuis la fermeture d'un accès ? Deux traces, en lecture.
    "activityLog",
    "alerteSysteme",
    "client",
    "clientContact",
    "clientContactAdresse",
    // Une fusion a-t-elle déplacé cette personne depuis la fermeture de son accès ? Identifiants seuls.
    "clientFusionElement",
    "clientTestInterne",
    // La seule marque « effacement demandé », par empreinte.
    "emailOpposition",
    "espaceClientJournal",
    "espaceClientLien",
    "espaceClientMembre",
    "espaceClientSession",
    "setting",
  ]);
  const modeles = (source: string) =>
    [...source.matchAll(/\b(?:tx|prisma|db)\s*\.\s*([a-z]\w*)/g)].map((m) => m[1] as string);

  it("ils ne touchent qu'aux accès et à la personne", () => {
    const lus = sous(SERVICES).flatMap((f) => modeles(code(f)));
    expect(lus).toContain("espaceClientLien");
    expect([...new Set(lus)].filter((m) => !PERMIS.has(m))).toEqual([]);
  });

  it("contre-témoin", () => {
    expect(modeles("await tx.factureFormation.findMany()")).toEqual(["factureFormation"]);
  });
});

describe("le journal des accès", () => {
  /** Le premier argument de chaque appel. Un autre client que `tx` écrirait hors de la transaction. */
  const clients = (source: string) =>
    [...source.matchAll(/(?<!function )\btracerAcces\(\s*([\w.]+)/g)].map((m) => m[1]);

  it("chaque trace s'écrit avec le client de la transaction de l'acte", () => {
    const tous = tout.flatMap((f) => clients(code(f)));
    expect(tous.length).toBeGreaterThanOrEqual(10);
    expect(new Set(tous)).toEqual(new Set(["tx"]));
    expect(clients("await tracerAcces(prisma, { action })")).toEqual(["prisma"]);
  });

  it("aucun émetteur pour une pièce ouverte ni un changement d'espace, avant leur lot", () => {
    expect(appelants(/action: "(?:piece_ouverte|changement_espace)"/)).toEqual([]);
  });
});

describe("l'interrupteur", () => {
  it("rien ne l'écrit", () => {
    expect(appelants(/CLE_ESPACE_CLIENT|espace_client\.actif/)).toEqual([
      `${SERVICES}/interrupteur.ts`,
    ]);
    expect(code(`${SERVICES}/interrupteur.ts`)).not.toMatch(/upsert|update|create/);
  });

  const entrees = sous(ROUTES).filter((f) => /(?:page|route)\.tsx?$/.test(f));
  it("toutes les entrées sont connues", () => expect(entrees).toHaveLength(8));

  it.each(entrees)("%s le lit avant toute autre attente", (f) => {
    const corps =
      code(f).split(/export (?:default )?async function (?:GET|POST|\w+Page)\b/)[1] ?? "";
    const attentes = [...corps.matchAll(/await\s+\(*(?:await\s+)?([\w.]+)/g)].map((m) => m[1]);
    expect(attentes.filter((a) => a !== "params")[0]).toBe(
      f.endsWith("page.tsx") ? "exigerEspaceOuvert" : "refuserSiFerme",
    );
  });
});
