// @vitest-environment node
/**
 * Espace client (ADR 0086, lot L4), gardes lues dans le code :
 *   1. un seul chemin vers une session et son cookie, limité en débit ; aucune session n'est prolongée ni
 *      passée à un autre membre (pas de changement d'espace en V1) ;
 *   2. la demande de lien n'a, avant sa réponse, aucun moyen de chercher une adresse ;
 *   3. les services d'accès ne lisent aucune pièce, aucun devis, aucun stagiaire ; la lecture et le
 *      téléchargement (L7) ont leur propre liste fermée ;
 *   4. tout POST contrôle l'origine avant d'agir, et ne répond que par `http.ts` (`no-store`) ;
 *   5. l'interrupteur n'a qu'un écrivain, derrière une seule action de la console ; toute page et toute route de l'espace le lit en premier, puis la session.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import ts from "typescript";
import { describe, expect, it } from "vitest";

import { estCleProtegee } from "@/server/qualiopi/formateurs-independants/interrupteurs";

import { CLE_ESPACE_CLIENT } from "../interrupteur";

const SRC = path.join(process.cwd(), "src");
const ROUTES = "app/[locale]/espace-client";
const SERVICES = "server/espace-client";

const lus = new Map<string, string>();
/** Le code sans ses commentaires. Chaque fichier n'est lu qu'une fois. */
function code(f: string): string {
  const deja = lus.get(f);
  if (deja !== undefined) return deja;
  const c = readFileSync(path.join(SRC, f), "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|\s)\/\/.*$/gm, "$1");
  lus.set(f, c);
  return c;
}

const sous = (dossier: string): string[] =>
  readdirSync(path.join(SRC, dossier), { recursive: true, encoding: "utf8" })
    .map((f) => path.posix.join(dossier, f.split(path.sep).join("/")))
    .filter((f) => /\.tsx?$/.test(f) && !/__tests__|\.(?:spec|test)\./.test(f));

const tout = sous(".").map((f) => f.replace(/^\.\//, ""));
const appelants = (motif: RegExp) => tout.filter((f) => motif.test(code(f))).sort();

const arbre = (source: string) =>
  ts.createSourceFile("x.tsx", source, ts.ScriptTarget.Latest, true);
function noeuds<T extends ts.Node>(racine: ts.Node, est: (n: ts.Node) => n is T): T[] {
  const vus: T[] = [];
  const voir = (n: ts.Node): void => {
    if (est(n)) vus.push(n);
    ts.forEachChild(n, voir);
  };
  voir(racine);
  return vus;
}
/** Une expression, ou l'unique constante du fichier qu'elle nomme. */
function objet(e: ts.Expression | undefined, fichier: ts.SourceFile) {
  let x = e;
  if (x && ts.isIdentifier(x)) {
    const nom = x.text;
    const la = noeuds(fichier, ts.isVariableDeclaration).filter((v) => v.name.getText() === nom);
    x = la.length === 1 ? la[0]?.initializer : undefined;
  }
  return x && ts.isObjectLiteralExpression(x) ? x : null;
}

/**
 * Ce qu'un fichier écrit dans la table des sessions : `[méthode, colonnes]`. Un `data` qui ne se lit pas
 * (étalement, clé calculée, valeur venue d'ailleurs) rend `illisible`, donc une faute.
 */
function ecrituresDeSession(source: string): Array<[string, string]> {
  if (!source.includes("espaceClientSession")) return [];
  const f = arbre(source);
  return noeuds(f, ts.isPropertyAccessExpression)
    .filter((n) => /(?:^|\.)espaceClientSession$/.test(n.expression.getText()))
    .filter((n) => !/^(?:find|count|aggregate|groupBy)/.test(n.name.text))
    .map((n) => {
      const appel = n.parent;
      const arg = ts.isCallExpression(appel) ? objet(appel.arguments[0], f) : null;
      const champ = arg?.properties.find((p) => p.name?.getText() === "data");
      const data = champ && ts.isPropertyAssignment(champ) ? objet(champ.initializer, f) : null;
      const noms = data?.properties.map((p) =>
        p.name && ts.isIdentifier(p.name) ? p.name.text : "illisible",
      );
      return [n.name.text, noms?.sort().join() ?? "illisible"];
    });
}
/** Les façons détournées d'écrire une session : par la relation du membre, par un alias, en SQL. */
const DETOURS =
  /\bsessions:\s*\{\s*(?:create|connect|update|upsert|set|delete)|\[\s*["'`]espaceClientSession|\bespaceClientSession\s*[:}]|=\s*[\w.]+\.espaceClientSession\s*[;,\n]|(?:insert\s+into|update)\s+"?espace_client_sessions/i;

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
    const creations = tout.flatMap((f) =>
      ecrituresDeSession(code(f))
        .filter(([m]) => !/^update/.test(m))
        .map(([m]) => `${f} ${m}`),
    );
    expect(creations).toEqual([`${SERVICES}/acces/entrer.ts create`]);
    const c = code(`${SERVICES}/acces/entrer.ts`);
    expect(c.match(/^export .*/gm)).toEqual(["export async function entrerParLien("]);
    expect(appelants(/\bentrerParLien\b/)).toEqual([ENTREE, `${SERVICES}/acces/entrer.ts`]);
  });

  it("une session ne change jamais de membre et ne se prolonge jamais", () => {
    const mises = tout.flatMap((f) =>
      ecrituresDeSession(code(f)).filter(([m]) => /^update/.test(m)),
    );
    expect(mises.length).toBeGreaterThanOrEqual(6);
    expect([...new Set(mises.map(([, colonnes]) => colonnes))].sort()).toEqual([
      "lastUsedAt",
      "revokedAt",
    ]);
    const proches = tout.filter((f) => /espace-?client/i.test(f) || /espaceClient/.test(code(f)));
    expect(proches).toContain("features/dossier-client/couper-acces-espace-client.ts");
    expect(proches.filter((f) => DETOURS.test(code(f)))).toEqual([]);
  });

  it.each([
    ["tx.espaceClientSession.update({ where, data: { membreId } })", "update", "membreId"],
    ["db.espaceClientSession.updateMany({ data: { expiresAt: x } })", "updateMany", "expiresAt"],
    [
      "const v = { data: { revokedAt: n, expiresAt: x } }; tx.espaceClientSession.updateMany(v)",
      "updateMany",
      "expiresAt,revokedAt",
    ],
    ["tx.espaceClientSession.update({ data: { ...tout } })", "update", "illisible"],
    ["tx.espaceClientSession.update({ data: { [cle]: x } })", "update", "illisible"],
    ["tx.espaceClientSession.update({ data })", "update", "illisible"],
    ["tx.espaceClientSession.updateMany(venu)", "updateMany", "illisible"],
    ["const u = tx.espaceClientSession.update;", "update", "illisible"],
    ["tx.espaceClientSession.createMany({ data: [] })", "createMany", "illisible"],
  ])("contre-témoin : %s", (source, methode, colonnes) => {
    expect(ecrituresDeSession(source)).toEqual([[methode, colonnes]]);
  });

  it.each([
    "tx.espaceClientMembre.update({ data: { sessions: { create: {} } } })",
    "tx['espaceClientSession'].create({})",
    "const { espaceClientSession } = tx;",
    "const { espaceClientSession: s } = tx;",
    "const s = tx.espaceClientSession;",
    'tx.$executeRaw`UPDATE "espace_client_sessions" SET expires_at = now()`',
  ])("contre-témoin, détour : %s", (source) => expect(DETOURS.test(source)).toBe(true));

  it("pas de changement d'espace en V1 : ni route, ni service, ni trace", () => {
    expect(sous(ROUTES).filter((f) => /chang/i.test(f))).toEqual([]);
    expect(appelants(/changerDEspace|CHEMIN_CHANGER|espace-client\/(?:compte\/)?changer/i)).toEqual(
      [],
    );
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

describe("les formulaires de l'espace", () => {
  /** Ce que chaque POST fait, une fois l'origine contrôlée. Un POST de plus se déclare ici. */
  const GESTES: Readonly<Record<string, string>> = {
    [`${ROUTES}/acces/valider/route.ts`]: "entrerParLien(",
    [`${ROUTES}/compte/acces/confirmer/route.ts`]: "confirmerListe(",
    [`${ROUTES}/compte/acces/inviter/route.ts`]: "inviterCollegue(",
    [`${ROUTES}/compte/acces/renvoyer/route.ts`]: "renvoyerInvitation(",
    [`${ROUTES}/compte/acces/retirer/route.ts`]: "retirerCollegue(",
    [`${ROUTES}/demander-acces/envoi/route.ts`]: "traiterDemandeDeLien(",
    [`${ROUTES}/quitter/partout/route.ts`]: "fermerSessionsDuMembre(",
    [`${ROUTES}/quitter/route.ts`]: "fermerSession(",
  };
  const enOrdre = (c: string, geste: string) => {
    const rangs = ["refuserSiFerme(", "if (ferme) return ferme;", "if (!vientDuSite(", geste].map(
      (a) => c.indexOf(a),
    );
    return rangs.every((r, i) => r > (rangs[i - 1] ?? 0));
  };
  /** Seul `http.ts` fabrique une réponse : il y pose `no-store`, redirection et 404 comprises. */
  const FABRIQUE = /\b(?:new\s+(?:Next)?Response\b|(?:Next)?Response\s*\.|redirect\(|notFound\()/;

  it("tous les POST sont connus", () => {
    const postes = sous(ROUTES).filter((f) => /\bPOST\b/.test(code(f)));
    expect(postes.sort()).toEqual(Object.keys(GESTES).sort());
  });

  it.each(Object.entries(GESTES))("%s : fermé, origine, puis le geste", (f, geste) => {
    expect(enOrdre(code(f), geste)).toBe(true);
    expect(code(f)).not.toMatch(FABRIQUE);
  });

  it("chaque sortie n'a qu'un appelant, sa route", () => {
    for (const [route, service] of [
      [`${ROUTES}/quitter/partout/route.ts`, "fermerSessionsDuMembre"],
      [`${ROUTES}/quitter/route.ts`, "fermerSession"],
    ] as const) {
      expect(appelants(new RegExp(`\\b${service}\\b`))).toEqual([
        route,
        `${SERVICES}/acces/session.ts`,
      ]);
    }
  });

  it("les gestes du Responsable ne partent que de leur route, qui limite le débit avant de lire", () => {
    const gestes = Object.entries(GESTES).filter(([f]) => f.includes("/compte/acces/"));
    expect(gestes).toHaveLength(4);
    // `_retour.ts` n'en prend que des types.
    expect(appelants(/espace-client\/acces\/responsable["']|from "\.\/responsable"/)).toEqual(
      [`${ROUTES}/compte/acces/_retour.ts`, ...gestes.map(([f]) => f)].sort(),
    );
    for (const [route, geste] of gestes) {
      expect(code(route).split(geste)).toHaveLength(2);
      // Le retrait a son propre compteur : il ferme une porte, une panne ne l'empêche pas.
      const limite = route.includes("/retirer/") ? "limiterRetrait(" : 'limiterParIp("gestion"';
      const rangs = ["vientDuSite(req", limite, "lireFormulaire(req", geste].map((a) =>
        code(route).indexOf(a),
      );
      expect(rangs.every((r, i) => r > (rangs[i - 1] ?? 0))).toBe(true);
    }
    // La suite commune ne fabrique pas de réponse non plus.
    expect(code(`${ROUTES}/compte/acces/_retour.ts`)).not.toMatch(FABRIQUE);
  });

  it("contre-témoins : origine absente ou contrôlée après, réponse fabriquée sur place", () => {
    const [route, geste] = [`${ROUTES}/quitter/partout/route.ts`, "fermerSessionsDuMembre("];
    const c = code(route);
    const origine = /^.*if \(!vientDuSite.*\n/m.exec(c)?.[0] as string;
    const sans = c.replace(origine, "");
    expect(enOrdre(sans, geste)).toBe(false);
    expect(enOrdre(sans.replace("  const reponse", `${origine}  const reponse`), geste)).toBe(
      false,
    );
    expect("return NextResponse.redirect(u)").toMatch(FABRIQUE);
    expect('return new Response("x")').toMatch(FABRIQUE);
  });
});

describe("cloisonnement des services", () => {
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
  const LUS_EN_L7 = [
    // Le passage en entreprise et la bascule inter : deux traces, en lecture.
    "activityLog",
    "auditMission",
    "client",
    "clientFusion",
    "coachingContract",
    "devis",
    "documentGenere",
    // L9 : le compte rendu envoyé ; ses octets, au téléchargement seulement.
    "documentProjet",
    "documentProjetContenu",
    // Y a-t-il un lien de signature encore valable ? Jamais le jeton.
    "documentSignatureToken",
    "enrollment",
    "espaceClientMembre",
    // L8 : deux moyennes figées, d'au moins 5 personnes chacune, sans aucune personne.
    "espaceClientRestitution",
    "factureFormation",
    "projet",
    "projetDevis",
    // L9 : sa date seulement, pour qui y participe.
    "rencontre",
    "trainingSession",
  ];
  const modeles = (source: string) =>
    [...source.matchAll(/\b(?:tx|prisma|db)\s*\.\s*([a-z]\w*)/g)].map((m) => m[1] as string);

  const estLecture = (f: string) => /\/espace-client\/(?:lecture|pieces)\//.test(f);
  const modelesDe = (fichiers: string[]) =>
    [...new Set(fichiers.flatMap((f) => modeles(code(f))))].sort();

  it("les accès ne touchent qu'aux accès et à la personne", () => {
    const lus = modelesDe(sous(SERVICES).filter((f) => !estLecture(f)));
    expect(lus).toContain("espaceClientLien");
    expect(lus.filter((m) => !PERMIS.has(m))).toEqual([]);
  });

  // Une table de plus se déclare ICI : jamais un stagiaire, une évaluation, un émargement, un message ou une note.
  it("la lecture et le téléchargement : leur liste fermée, en égalité exacte", () => {
    expect(modelesDe(sous(SERVICES).filter(estLecture))).toEqual(LUS_EN_L7);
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

  it("une pièce ouverte se trace au téléchargement seulement ; aucun changement d'espace en V1", () => {
    expect(appelants(/action: "piece_ouverte"/)).toEqual([`${SERVICES}/pieces/servir.ts`]);
    expect(appelants(/action: "changement_espace"/)).toEqual([]);
  });
});

describe("l'interrupteur", () => {
  const ECRIVAIN = `${SERVICES}/bascule.ts`;
  const ACTION = "server/actions/qualiopi/interrupteur-espace-client.ts";
  const ECRAN = "app/[locale]/(admin)/[adminPrefix]/qualiopi/interrupteurs/page.tsx";

  it("un seul écrivain, nommé ; le module de lecture n'écrit rien", () => {
    expect(appelants(/CLE_ESPACE_CLIENT|espace_client\.actif/)).toEqual([
      ECRIVAIN,
      `${SERVICES}/interrupteur.ts`,
    ]);
    expect(code(`${SERVICES}/interrupteur.ts`)).not.toMatch(/upsert|update|create|delete/);
    expect(code(ECRIVAIN).match(/\.(?:upsert|update|create|delete)\w*\(/g)).toEqual([".upsert("]);
  });

  it("l'écrivain n'est appelé que par l'action de la console, elle-même par le seul écran", () => {
    expect(appelants(/\bbasculerEspaceClient\b|espace-client\/bascule\b/)).toEqual([
      ACTION,
      ECRIVAIN,
    ]);
    expect(appelants(/\bbasculerEspaceClientAction\b/)).toEqual([ECRAN, ACTION]);
  });

  it("l'éditeur général des réglages refuse la clé", () => {
    expect(estCleProtegee(CLE_ESPACE_CLIENT)).toBe(true);
    expect(estCleProtegee(CLE_ESPACE_CLIENT.toUpperCase())).toBe(true);
  });

  const entrees = sous(ROUTES).filter((f) => /(?:page|route)\.tsx?$/.test(f));
  it("toutes les entrées sont connues", () => {
    expect(entrees.map((f) => f.slice(ROUTES.length + 1)).sort()).toEqual([
      "acces-invalide/page.tsx",
      "acces/[jeton]/route.ts",
      "acces/entrer/page.tsx",
      "acces/valider/route.ts",
      "compte/acces/confirmer/route.ts",
      "compte/acces/inviter/route.ts",
      "compte/acces/renvoyer/route.ts",
      "compte/acces/retirer/route.ts",
      "compte/page.tsx",
      "demander-acces/envoi/route.ts",
      "demander-acces/page.tsx",
      "documents/page.tsx",
      "page.tsx",
      "pieces/[genre]/[id]/route.ts",
      "prestations/[cle]/page.tsx",
      "quitter/partout/route.ts",
      "quitter/route.ts",
    ]);
  });

  it.each(["page.tsx", "documents/page.tsx", "prestations/[cle]/page.tsx", "compte/page.tsx"])(
    "%s : l'espace ouvert, puis la session, puis seulement les lectures",
    (f) => {
      const c = code(`${ROUTES}/${f}`);
      const corps = c.slice(c.indexOf("export default async function"));
      const rangs = [/exigerEspaceOuvertOuPanne\(/, /lireSession\(/, /lire(?:Mes|Ma|Mon)\w+\(/].map(
        (m) => corps.search(m),
      );
      expect(rangs.every((r) => r > 0)).toBe(true);
      expect([...rangs].sort((a, b) => a - b)).toEqual(rangs);
      expect(c).not.toMatch(/@\/lib\/prisma|server\/qualiopi/);
    },
  );

  /** Les pages ouvertes sans session : base en panne, elles restent introuvables. */
  const SANS_SESSION = [
    "acces-invalide/page.tsx",
    "acces/entrer/page.tsx",
    "demander-acces/page.tsx",
  ];
  it.each(entrees)("%s le lit avant toute autre attente", (f) => {
    const corps =
      code(f).split(/export (?:default )?async function (?:GET|POST|\w+Page)\b/)[1] ?? "";
    const attentes = [...corps.matchAll(/await\s+\(*(?:await\s+)?([\w.]+)/g)].map((m) => m[1]);
    expect(attentes.filter((a) => a !== "params")[0]).toBe(
      !f.endsWith("page.tsx")
        ? "refuserSiFerme"
        : SANS_SESSION.includes(f.slice(ROUTES.length + 1))
          ? "exigerEspaceOuvert"
          : "exigerEspaceOuvertOuPanne",
    );
  });
});

describe("une pièce s'ouvre par un lien simple", () => {
  // `next/link` précharge et navigue côté client : il ouvrirait la pièce (et l'écrirait au journal) sans clic.
  const DOSSIERS = [ROUTES, "components/espace-client"];
  const ecrans = tout.filter(
    (f) => f.endsWith(".tsx") && DOSSIERS.some((d) => f.startsWith(`${d}/`)),
  );

  /** Les `href` donnés à un composant importé de `next/link` ou de `@/i18n/navigation`, sous n'importe quel nom. */
  function liensClient(source: string): string[] {
    const f = arbre(source);
    const noms = noeuds(f, ts.isImportDeclaration)
      .filter((i) =>
        /["'](?:next\/link|@\/i18n\/(?:navigation|routing))["']/.test(i.moduleSpecifier.getText()),
      )
      .flatMap((i) => [
        i.importClause?.name?.text,
        ...noeuds(i, ts.isImportSpecifier).map((s) => s.name.text),
      ]);
    return noeuds(
      f,
      (n): n is ts.JsxOpeningElement | ts.JsxSelfClosingElement =>
        ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n),
    )
      .filter((n) => noms.includes(n.tagName.getText()))
      .map((n) => {
        if (n.attributes.properties.some(ts.isJsxSpreadAttribute)) return "illisible";
        const href = n.attributes.properties.find((p) => p.name?.getText() === "href");
        return href && ts.isJsxAttribute(href) ? (href.initializer?.getText() ?? "") : "illisible";
      });
  }
  /** Liste FERMÉE : tout autre lien client de l'espace se déclare ici, et jamais vers une pièce. */
  const PERMIS = ["{CHEMIN_DEMANDER}"];

  it("aucun lien client vers une pièce, ni vers une adresse non déclarée", () => {
    expect(ecrans).toContain("components/espace-client/v2027/LigneDocument.tsx");
    const vus = ecrans.flatMap((f) => liensClient(code(f)).map((h) => `${f} ${h}`));
    expect(vus.filter((v) => !PERMIS.some((p) => v.endsWith(` ${p}`)))).toEqual([]);
  });

  it("l'adresse d'une pièce ne se construit qu'au contrat, et n'est lue que par une balise `a`", () => {
    expect(appelants(/\bcheminPiece\b/)).toEqual([
      `${SERVICES}/lecture/presentation.ts`,
      `${SERVICES}/lecture/types.ts`,
    ]);
    const balises = ecrans.flatMap((f) =>
      noeuds(arbre(code(f)), ts.isJsxAttribute)
        .filter((a) => /\bhref(?:Lecture|Telechargement)\b/.test(a.initializer?.getText() ?? ""))
        .filter((a) => a.name.getText() === "href")
        .map((a) => a.parent.parent.tagName.getText()),
    );
    expect(balises.length).toBeGreaterThanOrEqual(2);
    expect([...new Set(balises)]).toEqual(["a"]);
  });

  it.each([
    [
      'import Link from "next/link"; <Link href={d.hrefTelechargement}>x</Link>',
      "{d.hrefTelechargement}",
    ],
    [
      'import L from "next/link"; <L href={`/fr/espace-client/pieces/${x}`} />',
      "{`/fr/espace-client/pieces/${x}`}",
    ],
    ['import { Link as L } from "@/i18n/navigation"; <L {...p} />', "illisible"],
  ])("le détecteur voit : %s", (source, href) => expect(liensClient(source)).toEqual([href]));

  it("le détecteur laisse la balise `a`", () => {
    expect(liensClient('import Link from "next/link"; <a href={d.hrefLecture}>x</a>')).toEqual([]);
  });
});
