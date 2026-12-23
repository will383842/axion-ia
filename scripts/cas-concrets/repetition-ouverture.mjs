/**
 * Répétition générale de l'ouverture d'une vague (plan « ouverture automatique », § 6.1). HORS PRODUCTION.
 *
 * Construit le site avec la base bouchon, le démarre avec un PostgreSQL et un Redis JETABLES de cette machine, ouvre
 * la vague 3 et vérifie que rien ne se referme. Refuse toute base non locale.
 *
 * Usage :
 *   DATABASE_URL=postgresql://u:m@127.0.0.1:5432/repetition REDIS_URL=redis://127.0.0.1:6379 \
 *     node scripts/cas-concrets/repetition-ouverture.mjs
 *
 * ⚠️ Efface `.next` et construit deux fois (13 Go de mémoire libre conseillés).
 * L'étape 9 passe par la règle d'ouverture réelle : à lancer pour qu'elle tombe entre 8 h et 18 h, heure de Paris.
 * Sortie 0 : tout réussi. 1 : une étape a échoué (les suivantes ne sont pas exécutées). 2 : refus de démarrer.
 * 3 : rien n'a échoué, mais une étape n'a pas pu être jouée (hors fenêtre).
 */
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, rmSync } from "node:fs";
import net from "node:net";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const HOTES_LOCAUX = new Set(["127.0.0.1", "localhost", "[::1]"]);
const PORT = Number(process.env.PORT_REPETITION || 3123);
const BASE = `http://127.0.0.1:${PORT}`;
/** Origine écrite dans les canoniques et le plan du site de la construction de répétition. */
const ORIGINE = "https://axion-ia.com";
const ROUTE_INTERNE = "/api/internal/cas-concrets/vagues";
const INTERDITS = ["SA-18", "CV-32", "TR-14", "AO-42", "SP-15"];
const SECRET = randomBytes(24).toString("hex");

const refuser = (motif) => {
  console.error(`REFUS : ${motif}`);
  process.exit(2);
};

/** L'adresse d'une base, seulement si elle vise cette machine. La valeur n'est jamais affichée. */
function locale(nom, protocoles) {
  const valeur = process.env[nom];
  if (!valeur) refuser(`${nom} est absente.`);
  let u;
  try {
    u = new URL(valeur);
  } catch {
    refuser(`${nom} est illisible.`);
  }
  if (!protocoles.includes(u.protocol)) refuser(`${nom} : protocole inattendu.`);
  if (!HOTES_LOCAUX.has(u.hostname)) refuser(`${nom} ne vise pas cette machine.`);
  // `?host=` l'emporte sur le nom d'hôte pour Prisma : interdit.
  if (u.searchParams.has("host")) refuser(`${nom} : le paramètre « host » est interdit.`);
  return u;
}

if (process.platform === "win32") refuser("à lancer sous Linux (cloud), pas sous Windows.");
const base = locale("DATABASE_URL", ["postgresql:", "postgres:"]);
// Avant toute écriture : un tunnel vers une vraie base vise aussi 127.0.0.1. Le nom doit dire qu'elle est jetable.
if (!/repetition/i.test(base.pathname))
  refuser("DATABASE_URL : le nom de la base doit contenir « repetition » (base jetable).");
const redis = locale("REDIS_URL", ["redis:"]);
// Next lit ces fichiers et comblerait les variables absentes (vraies clés Cloudflare, Telegram…).
for (const f of [".env", ".env.local", ".env.production", ".env.production.local"])
  if (existsSync(path.join(RACINE, f))) refuser(`le fichier ${f} est présent : retirez-le.`);

/** Environnement des sous-processus : liste fermée, rien n'est hérité du terminal. */
const commun = {
  PATH: process.env.PATH,
  HOME: process.env.HOME,
  NODE_ENV: "production",
  NEXT_TELEMETRY_DISABLED: "1",
  SKIP_ENV_VALIDATION: "true",
  NEXT_PUBLIC_SITE_URL: ORIGINE,
  CLOUDFLARE_API_TOKEN: "",
  CLOUDFLARE_ZONE_ID: "",
  TELEGRAM_BOT_TOKEN: "",
  TELEGRAM_CHAT_ID: "",
};
const envConstruction = {
  ...commun,
  DATABASE_URL: "postgresql://stub:stub@stub.invalid:5432/stub",
  DIRECT_URL: "postgresql://stub:stub@stub.invalid:5432/stub",
  REDIS_URL: "redis://stub.invalid:6379",
  BULLMQ_DISABLED: "true",
  SKIP_NEXT_TYPECHECK: "true",
  NODE_OPTIONS: "--max-old-space-size=12288",
};

// --- Relais vers PostgreSQL : le couper = « base indisponible » pour le site, sans toucher au serveur. ---
let coupe = false;
const connexions = new Set();
const relais = net.createServer((entrant) => {
  if (coupe) return entrant.destroy();
  const sortant = net.connect(Number(base.port || 5432), base.hostname.replace(/^\[|\]$/g, ""));
  for (const [a, b] of [
    [entrant, sortant],
    [sortant, entrant],
  ]) {
    connexions.add(a);
    a.on("error", () => b.destroy());
    a.on("close", () => {
      connexions.delete(a);
      b.destroy();
    });
    a.pipe(b);
  }
});
const couper = () => {
  coupe = true;
  for (const c of connexions) c.destroy();
};

/** Une étape que la règle d'ouverture interdit de jouer maintenant : ni réussie, ni échouée. */
class NonExecutee extends Error {}

const attendre = (ms) => new Promise((r) => setTimeout(r, ms));

function executer(args, env) {
  return new Promise((ok, ko) => {
    let journal = "";
    const p = spawn("npx", ["--no-install", ...args], { cwd: RACINE, env });
    for (const flux of [p.stdout, p.stderr])
      flux.on("data", (d) => (journal = (journal + d).slice(-4000)));
    p.on("error", ko);
    p.on("close", (code) =>
      code === 0 ? ok() : ko(new Error(`${args.join(" ")} : code ${code}\n${journal}`)),
    );
  });
}

let serveur = null;

function arreter() {
  if (!serveur) return Promise.resolve();
  const p = serveur;
  serveur = null;
  if (p.exitCode !== null || p.signalCode !== null) return Promise.resolve();
  return new Promise((ok) => {
    p.once("close", ok);
    // Groupe de processus entier (npx puis next), seulement celui que ce script a lancé.
    process.kill(-p.pid, "SIGTERM");
  });
}

async function demarrer() {
  const port = relais.address().port;
  const adresseBase = new URL(base.href);
  adresseBase.hostname = "127.0.0.1";
  adresseBase.port = String(port);
  let journal = "";
  serveur = spawn("npx", ["--no-install", "next", "start", "-H", "127.0.0.1", "-p", String(PORT)], {
    cwd: RACINE,
    detached: true,
    env: {
      ...commun,
      PORT: String(PORT),
      DATABASE_URL: adresseBase.href,
      DIRECT_URL: adresseBase.href,
      REDIS_URL: redis.href,
      REVALIDATE_SECRET: SECRET,
    },
  });
  for (const flux of [serveur.stdout, serveur.stderr])
    flux.on("data", (d) => (journal = (journal + d).slice(-4000)));
  for (let i = 0; i < 120; i++) {
    if (serveur.exitCode !== null) break;
    try {
      await fetch(`${BASE}/sitemap-cas-concrets.xml`, { signal: AbortSignal.timeout(5000) });
      return;
    } catch {
      await attendre(500);
    }
  }
  throw new Error(`le site ne démarre pas\n${journal}`);
}

async function construire() {
  await arreter();
  rmSync(path.join(RACINE, ".next"), { recursive: true, force: true });
  // `next build` seul, sans `pnpm build` : le `postbuild` enverrait un ping IndexNow.
  await executer(["next", "build", "--webpack"], envConstruction);
}

const statut = async (u) => {
  const r = await fetch(BASE + u, { redirect: "manual", signal: AbortSignal.timeout(30_000) });
  await r.body?.cancel();
  return r.status;
};

async function exiger(urls, attendu, quoi) {
  const faux = [];
  for (let i = 0; i < urls.length; i += 4)
    await Promise.all(
      urls.slice(i, i + 4).map(async (u) => {
        const code = await statut(u);
        if (!attendu(code)) faux.push(`${u} répond ${code}`);
      }),
    );
  if (faux.length)
    throw new Error(`${quoi} : ${faux.length} page(s)\n${faux.slice(0, 5).join("\n")}`);
}

function adresses() {
  const lire = (f) => readFileSync(path.join(RACINE, f), "utf8");
  const config = lire("src/lib/cas-concrets/vagues-config.ts");
  const slug = new Map(
    JSON.parse(lire("src/content/cas-concrets/catalogue-cas-concrets.json")).map((c) => [
      c.id,
      c.slug,
    ]),
  );
  const vague = (nom) => {
    const debut = config.indexOf(`nom: "${nom}"`, config.indexOf("export const VAGUES"));
    const bloc = /cas:\s*\[([\s\S]*?)\]/.exec(config.slice(debut))?.[1] ?? "";
    const ids = [...bloc.matchAll(/"([A-Z]+-\d+)"/g)].map((m) => m[1]);
    if (debut < 0 || ids.length === 0 || ids.some((i) => !slug.get(i)))
      throw new Error(`lecture de la ${nom} impossible`);
    return ids.map((i) => `/fr/cas-concrets/${slug.get(i)}`);
  };
  return {
    v1: vague("vague-1"),
    v2: vague("vague-2"),
    v3: vague("vague-3"),
    v4: vague("vague-4"),
    v5: vague("vague-5"),
    interdits: INTERDITS.filter((i) => slug.get(i)).map((i) => `/fr/cas-concrets/${slug.get(i)}`),
  };
}

const interne = (action) =>
  fetch(BASE + ROUTE_INTERNE, {
    method: "POST",
    headers: { "content-type": "application/json", "x-revalidate-secret": SECRET },
    body: JSON.stringify({ action }),
    signal: AbortSignal.timeout(60_000),
  });

async function main() {
  const { register } = await import("tsx/esm/api");
  register();
  const { controlerEnLigne } = await import(
    pathToFileURL(path.join(RACINE, "src/server/cas-concrets/controle-en-ligne.ts")).href
  );
  const { CLE_CONTROLE, CLE_OUVERTURE_AUTO, HEURE_DEBUT, HEURE_FIN, aParis, cleVague } =
    await import(pathToFileURL(path.join(RACINE, "src/lib/cas-concrets/ouverture-etat.ts")).href);
  // Sortie propre au dépôt (`prisma/schema.prisma`, `output`) : `pnpm prisma:generate` avant.
  const { PrismaClient } = await import(
    pathToFileURL(path.join(RACINE, "prisma/generated/client/index.js")).href
  );
  const prisma = new PrismaClient({ datasourceUrl: base.href });
  const { v1, v2, v3, v4, v5, interdits } = adresses();
  const ouvertes = [v1, v2, v3].flatMap((urls, i) =>
    urls.map((url) => ({ url, vague: `vague-${i + 1}`, type: "cas" })),
  );

  /** 200 partout, présentes au plan et liées depuis le hub ; la suite reste fermée. */
  async function toutOuvert(attendues = ouvertes, fermees = [...v4, ...interdits]) {
    const r = await controlerEnLigne({
      base: BASE,
      baseCanonique: ORIGINE,
      ouvertes: attendues,
      fermees,
      fetch,
      maintenant: () => new Date(),
    });
    if (!r.vert)
      throw new Error(
        `${r.defauts.length} défaut(s), ${r.pages}/${attendues.length} pages lues\n` +
          r.defauts
            .slice(0, 5)
            .map((d) => `${d.url} : ${d.motif}`)
            .join("\n"),
      );
    return r;
  }

  const ecrire = (key, value) =>
    prisma.setting.upsert({ where: { key }, create: { key, value }, update: { value } });

  /** Demande l'ouverture à la vraie route et rend sa réponse. */
  async function demanderOuverture() {
    const r = await interne("ouvrir");
    if (r.status !== 200) throw new Error(`ouverture : ${r.status}`);
    return r.json();
  }
  /** La route doit refuser pour CE motif, sans rien écrire. */
  async function exigerRefus(motif, vague) {
    const r = await demanderOuverture();
    if (!motif.test(r.attendre ?? ""))
      throw new Error(`refus attendu (${motif}), reçu ${JSON.stringify(r)}`);
    if (await prisma.setting.count({ where: { key: cleVague(vague) } }))
      throw new Error(`${vague} écrite en base malgré le refus`);
  }

  /** La vague 4 par la vraie route : règle, contrôle, écriture, invalidation, purge. La règle n'est jamais contournée. */
  async function ouvrirParLaRoute() {
    const { heure } = aParis(new Date());
    if (heure < HEURE_DEBUT || heure >= HEURE_FIN)
      throw new NonExecutee(
        `hors fenêtre (${heure} h à Paris, ouverture de ${HEURE_DEBUT} h à ${HEURE_FIN} h)`,
      );
    await ecrire(CLE_OUVERTURE_AUTO, { mode: "marche" });
    await exigerRefus(/déjà été ouverte aujourd'hui/, "vague-4");

    // « Le lendemain » : dans la base jetable, les vagues déjà ouvertes le sont depuis la veille. L'horloge et la règle
    // du site restent les vraies.
    const hier = new Date(Date.now() - 24 * 60 * 60 * 1000);
    for (const nom of ["vague-1", "vague-2", "vague-3"])
      await ecrire(cleVague(nom), { date: aParis(hier).jour, ouverteLe: hier.toISOString() });
    await exigerRefus(/aucun contrôle/, "vague-4");

    // Un contrôle vert réel, celui que le worker écrirait.
    await ecrire(CLE_CONTROLE, await toutOuvert());
    const r = await demanderOuverture();
    if (/hors des heures|est prévue le/.test(r.attendre ?? ""))
      throw new NonExecutee(`hors fenêtre : ${r.attendre}`);
    if (r.ouverte !== "vague-4" || !(r.reconciliation?.adresses > 0))
      throw new Error(`vague 4 non ouverte : ${JSON.stringify(r)}`);
    const purge = await interne("purger");
    if (purge.status !== 200) throw new Error(`purge sans secrets Cloudflare : ${purge.status}`);

    // Les adresses que le site annonce lui-même : cas ET situations.
    const etat = await fetch(BASE + ROUTE_INTERNE, {
      headers: { "x-revalidate-secret": SECRET },
      signal: AbortSignal.timeout(60_000),
    });
    if (etat.status !== 200) throw new Error(`lecture de l'état : ${etat.status}`);
    const annoncees = (await etat.json()).ouvertes;
    const chemins = new Set(annoncees.map((p) => new URL(p.url, BASE).pathname));
    const absentes = [...v1, ...v2, ...v3, ...v4].filter((u) => !chemins.has(u));
    if (absentes.length) throw new Error(`absentes de l'état : ${absentes.join(", ")}`);
    await reessayer(() => toutOuvert(annoncees, [...v5, ...interdits]));
    await exigerRefus(/déjà été ouverte aujourd'hui/, "vague-5");
  }
  const reessayer = async (faire) => {
    for (let i = 0; ; i++) {
      try {
        return await faire();
      } catch (e) {
        if (i >= 11) throw e;
        await attendre(5000);
      }
    }
  };

  const etapes = [
    [
      "base jetable : migrations posées, aucune ouverture déjà écrite",
      async () => {
        await executer(["prisma", "migrate", "deploy"], {
          ...commun,
          DATABASE_URL: base.href,
          DIRECT_URL: base.href,
        });
        const n = await prisma.setting.count({ where: { key: { startsWith: "cas_concrets." } } });
        if (n) throw new Error(`${n} réglage(s) cas_concrets déjà présents : base jetable requise`);
      },
    ],
    ["construction avec la base bouchon", construire],
    ["démarrage avec la vraie base locale", demarrer],
    ["vague 3 fermée : 404", () => exiger(v3, (c) => c === 404, "vague 3 non fermée")],
    [
      "ouverture de la vague 3, puis 200 partout et hub complet",
      async () => {
        if (!existsSync(path.join(RACINE, "src/app", ROUTE_INTERNE, "route.ts")))
          throw new Error(
            `la route ${ROUTE_INTERNE} n'existe pas dans cette branche (PR 1 et 2 absentes)`,
          );
        const jour = new Date().toISOString();
        await prisma.setting.create({
          data: {
            key: "cas_concrets.vague.vague-3",
            value: { date: jour.slice(0, 10), ouverteLe: jour },
          },
        });
        const r = await interne("reconcilier");
        if (r.status !== 200) throw new Error(`réconciliation : ${r.status}`);
        await reessayer(toutOuvert);
      },
    ],
    [
      "construction neuve et redémarrage : toujours 200 et hub complet",
      async () => {
        await construire();
        await demarrer();
        // La réconciliation de démarrage (instrumentation) doit suffire : aucun appel ici.
        await reessayer(toutOuvert);
      },
    ],
    [
      "base coupée : aucun 404 sur une page ouverte, réconciliation refusée",
      async () => {
        couper();
        await exiger([...v1, ...v2, ...v3], (c) => c !== 404, "404 sur une page ouverte");
        const r = await interne("reconcilier");
        if (r.status !== 503)
          throw new Error(`réconciliation sans base : ${r.status}, 503 attendu`);
        await exiger([...v1, ...v2, ...v3], (c) => c !== 404, "404 après le refus");
        coupe = false;
      },
    ],
    ["vague 4 : toujours 404", () => exiger(v4, (c) => c === 404, "vague 4 non fermée")],
    ["ouverture de la vague 4 par la vraie route, puis purge et contrôle", ouvrirParLaRoute],
  ];

  await new Promise((ok) => relais.listen(0, "127.0.0.1", ok));
  let code = 0;
  for (const [i, [nom, faire]] of etapes.entries()) {
    try {
      await faire();
      console.log(`réussi  ${i + 1}. ${nom}`);
    } catch (e) {
      if (e instanceof NonExecutee) {
        console.log(`non exécuté  ${i + 1}. ${nom} : ${e.message}`);
        code = 3;
        continue;
      }
      console.log(`échoué  ${i + 1}. ${nom}\n${e.message}`);
      for (const [j, [suivante]] of etapes.entries())
        if (j > i) console.log(`non exécuté  ${j + 1}. ${suivante}`);
      code = 1;
      break;
    }
  }
  await arreter();
  couper();
  relais.close();
  await prisma.$disconnect();
  process.exit(code);
}

for (const signal of ["SIGINT", "SIGTERM"])
  process.once(signal, () => void arreter().then(() => process.exit(1)));

main().catch(async (e) => {
  console.error(`échoué : ${e.message}`);
  await arreter();
  process.exit(1);
});
