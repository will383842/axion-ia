// Contrôle en lecture : on joue le vrai script du serveur, contre un faux `docker` qui exécute pour de vrai les
// commandes « dans le conteneur » et contre un faux antivirus. Dépôt PUBLIC : rien d'autre que les réponses prévues.
import { execFile, execFileSync } from "node:child_process";
import { createHash, createHmac, randomBytes } from "node:crypto";
import {
  chmodSync,
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { createServer as serveurHttp, type IncomingMessage, type Server as Http } from "node:http";
import { createServer, type Server } from "node:net";
import { createServer as serveurTls, type Server as Tls } from "node:tls";
import type { AddressInfo } from "node:net";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { codeYaml } from "./lire-un-workflow";

const SCRIPTS = [
  "scripts/vps/traefik-lecture.sh",
  "scripts/vps/r2-lecture.sh",
  "scripts/vps/controle-production-lecture.sh",
];
const RUNNER = "scripts/ci/espaces-copie-lecture.sh";
const COPIE = "scripts/ci/copie-verrouillee-lecture.mjs";
// Les scripts que le workflow compare : les lanceurs et le contrôle du miroir.
const DU_SERVEUR = readdirSync("scripts/vps")
  .filter((f) => /^run-.*\.sh$/.test(f) || f === "verifier-miroir-storagebox.sh")
  .sort();
const empreinte = (t: Buffer) => createHash("sha256").update(t).digest("hex");
const ATTENDUS = DU_SERVEUR.map((f) => `${f}:${empreinte(readFileSync(`scripts/vps/${f}`))}`);
const BASE = "axion-ia-backups-base-immutable";
const PIECES = "axion-ia-backups-immutable";
const NOTE =
  "Espaces de copie : « lisible » ne prouve que la lecture, pas l'écriture. Aucun objet d'essai n'est déposé.";
const LISTE = "<ListBucketResult><Contents><Key>SENTINELLE.enc</Key></Contents></ListBucketResult>";
const WORKFLOW = ".github/workflows/controle-production-lecture.yml";
const INTERRUPTEUR = "CANDIDATS_REPONSES_RECUES_ENABLED";

let racine = "";
let antivirus: Server;
let recu = "";
let reponse = "PONG\0";
// Faux espace de copie : note ce qu'il reçoit, rend ce que le test demande.
let espace: Http;
let demandes: Pick<IncomingMessage, "method" | "url" | "headers">[] = [];
let rendu: { statut: number; corps: string | ((url: string) => string) };
const cles = () => ({
  R2_ENDPOINT: `http://127.0.0.1:${(espace.address() as AddressInfo).port}`,
  R2_ACCESS_KEY_ID: "SENTINELLEID",
  R2_SECRET_ACCESS_KEY: "SENTINELLESECRET",
});

// Trois certificats jetables : celui du panneau, un autre nom, et un que personne n'a délivré.
let origine: Tls;
let certs: Record<"panneau" | "autre" | "inconnu", { cert: string; key: string }>;
function certificat(nom: string, jours: number) {
  const dossier = mkdtempSync(join(tmpdir(), "cert-"));
  execFileSync(
    "openssl",
    [
      ..."req -x509 -newkey rsa:2048 -nodes".split(" "),
      ...["-keyout", join(dossier, "k"), "-out", join(dossier, "c"), "-days", String(jours)],
      ...["-subj", `/CN=${nom}`, "-addext", `subjectAltName=DNS:${nom}`],
    ],
    { stdio: "ignore" },
  );
  const rendu = {
    cert: readFileSync(join(dossier, "c"), "utf8"),
    key: readFileSync(join(dossier, "k"), "utf8"),
  };
  rmSync(dossier, { recursive: true });
  return rendu;
}
// Le fichier des certificats du proxy, tel que Traefik l'écrit.
const acme = (contenus: Record<string, string>) =>
  writeFileSync(
    join(racine, "acme.json"),
    JSON.stringify(
      Object.fromEntries(
        Object.entries(contenus).map(([resolveur, pem]) => [
          resolveur,
          {
            Account: { PrivateKey: "SENTINELLE" },
            Certificates: [{ certificate: Buffer.from(pem).toString("base64"), key: "SENTINELLE" }],
          },
        ]),
      ),
    ),
  );
const RESOLVEUR = "--certificatesresolvers.letsencrypt.acme.";

const ARGS = [
  `${RESOLVEUR}storage=/traefik/acme.json`,
  `${RESOLVEUR}httpchallenge=true`,
  `${RESOLVEUR}httpchallenge.entrypoint=http`,
  "--ping=true",
  "--entrypoints.http.address=:80",
  "--entrypoints.https.address=:443",
  "--entrypoints.https.http3",
  "--providers.file.directory=/traefik/dynamic/",
  "--providers.file.watch=true",
];

beforeAll(async () => {
  racine = mkdtempSync(join(tmpdir(), "controle-prod-"));
  mkdirSync(join(racine, "bin"));
  mkdirSync(join(racine, "var/log"), { recursive: true });
  writeFileSync(
    join(racine, "bin/docker"),
    `#!/usr/bin/env bash
echo "$1" >> "$BAC/verbes"
case "$1" in
  ps) for a in "$@"; do case "$a" in name=^*) n="\${a#name=^}"; [ "$n" = "$ABSENT-" ] || echo "\${n}SENTINELLE" ;; esac; done ;;
  inspect) case "$*" in *Mounts*) echo "/data/coolify/proxy|/traefik" ;; *) cat "$BAC/args" ;; esac ;;
  exec) shift; c="$1"; shift
    if [ "$c" = coolify-proxy ] && [ "$1" = cat ]; then [ "$2" = /traefik/acme.json ] && exec cat "$BAC/acme.json"; exit 1; fi
    if [ "$c" = coolify-proxy ]; then printf 'Version:      %s\\nGo version:   go1\\n' "$VERSION"; exit 0; fi
    [ "$c" = "$MUET-SENTINELLE" ] && { echo "SENTINELLE erreur" >&2; exit 1; }
    [ "$c" = "$SANS_CLES-SENTINELLE" ] && unset R2_SECRET_ACCESS_KEY
    exec env -i PATH="$PATH" CLAMAV_HOST=127.0.0.1 CLAMAV_PORT="$PORT" BAC="$BAC" BASE_MUETTE="$BASE_MUETTE" REDIS_URL="$REDIS_URL" ETAT="$ETAT" REDIS_PANNE="$REDIS_PANNE" SIRENS="$SIRENS" CRM_SYNC_ENABLED="$CRM_SYNC_ENABLED" CRM_SYNC_RESEAU_APPORTEURS_EXCLUS_ENABLED="$EXCLUS" CRM_SYNC_RESEAU_ENABLED="$RESEAU" CRM_SYNC_RESEAU_ABSTENTION_ENABLED="$ABSTENTION" SUIVANTE="$SUIVANTE" ENCAISSEMENT="$ENCAISSEMENT" SANS_CONTRAT="$SANS_CONTRAT" ATTENTE="$ATTENTE" A_VIRER="$A_VIRER" ANNONCE="$ANNONCE" PRIME="$PRIME" \\
      R2_ENDPOINT="$R2_ENDPOINT" R2_ACCESS_KEY_ID="$R2_ACCESS_KEY_ID" R2_SECRET_ACCESS_KEY="$R2_SECRET_ACCESS_KEY" \\
      \${VALEUR+${INTERRUPTEUR}="$VALEUR"} "\${@//\\/app\\//$BAC/}" ;;
esac
`,
    { mode: 0o755 },
  );
  // Faux client Prisma : note chaque ordre reçu dans la transaction, rend les deux nombres et les sept oui ou non.
  mkdirSync(join(racine, "prisma/generated/client"), { recursive: true });
  writeFileSync(
    join(racine, "prisma/generated/client/index.js"),
    `const { appendFileSync } = require("node:fs");
// Les ordres de la sonde de la liste CRM vont dans un journal à part.
const journal = process.execArgv.some((a) => a.includes("crm-sync:reseau-abstention")) ? "/sql-liste" : "/sql";
const note = (q) => appendFileSync(process.env.BAC + journal, q + "\\n");
exports.PrismaClient = class {
  async $transaction(f, o) {
    note("DEBUT " + JSON.stringify(o));
    if (process.env.BASE_MUETTE) throw new Error("SENTINELLE postgresql://u:p@hote/base");
    return f({
      $executeRawUnsafe: async (q) => note(q),
      apporteurReseau: {
        findMany: async (a) => {
          note("findMany " + JSON.stringify(a));
          return JSON.parse(process.env.SIRENS || "[]").map((siren, i) => ({
            id: "a" + i, siren, nom: "SENTINELLE", email: "SENTINELLE", noteInterne: null, effaceLe: null,
          }));
        },
      },
      $queryRawUnsafe: async (q) => (note(q), [{ sessions: 4, inscriptions: 0, suivante: JSON.parse(process.env.SUIVANTE || "false"), encaissement: JSON.parse(process.env.ENCAISSEMENT || "false"), sans_contrat: JSON.parse(process.env.SANS_CONTRAT || "false"), attente: JSON.parse(process.env.ATTENTE || "false"), a_virer: JSON.parse(process.env.A_VIRER || "false"), annonce: JSON.parse(process.env.ANNONCE || "false"), prime: JSON.parse(process.env.PRIME || "false") }]),
    });
  }
};
`,
  );
  mkdirSync(join(racine, "node_modules/ioredis"), { recursive: true });
  writeFileSync(
    join(racine, "node_modules/ioredis/index.js"),
    `const { appendFileSync } = require("node:fs");
const note = (q) => appendFileSync(process.env.BAC + "/redis", q + "\\n");
module.exports = class {
  on() {}
  async get(cle) {
    note("GET " + cle);
    if (process.env.REDIS_PANNE) throw new Error("SENTINELLE redis://u:p@hote");
    return process.env.ETAT || null;
  }
  disconnect() {}
};
`,
  );
  espace = serveurHttp((q, s) => {
    demandes.push({ method: q.method, url: q.url, headers: q.headers });
    s.statusCode = rendu.statut;
    s.end(typeof rendu.corps === "string" ? rendu.corps : rendu.corps(q.url!));
  });
  await new Promise<void>((r) => espace.listen(0, "127.0.0.1", r));
  antivirus = createServer((s) => {
    s.on("error", () => {});
    s.on("data", (d) => {
      recu += d.toString("utf8");
      s.end(reponse);
    });
  });
  await new Promise<void>((r) => antivirus.listen(0, "127.0.0.1", r));
  certs = {
    panneau: certificat("coolify.axion-ia.com", 27),
    autre: certificat("sentinelle.invalid", 27),
    inconnu: certificat("coolify.axion-ia.com", 80),
  };
  origine = serveurTls(certs.panneau, (s) => s.end());
  origine.on("tlsClientError", () => {});
  await new Promise<void>((r) => origine.listen(0, "127.0.0.1", r));
  mkdirSync(join(racine, "opt/axion-ia"), { recursive: true });
});
afterAll(() => {
  antivirus.close();
  espace.close();
  origine.close();
  rmSync(racine, { recursive: true, force: true });
});
beforeEach(() => {
  recu = "";
  reponse = "PONG\0";
  demandes = [];
  rendu = { statut: 200, corps: LISTE };
  writeFileSync(join(racine, "sql"), "");
  writeFileSync(join(racine, "sql-liste"), "");
  writeFileSync(join(racine, "redis"), "");
  writeFileSync(join(racine, "args"), ARGS.join("\n"));
  writeFileSync(join(racine, "verbes"), "");
  origine.setSecureContext(certs.panneau);
  acme({ letsencrypt: certs.panneau.cert });
  for (const f of DU_SERVEUR) copyFileSync(`scripts/vps/${f}`, join(racine, "opt/axion-ia", f));
  const journal = join(racine, "var/log/documents-mirror.log");
  writeFileSync(journal, "SENTINELLE piece.pdf\n");
  const quand = new Date("2026-12-27T05:17:03Z");
  utimesSync(journal, quand, quand);
});

function jouer(
  env: Record<string, string> = {},
  scripts = SCRIPTS,
  attendus = ATTENDUS,
): Promise<{ code: number; sortie: string }> {
  const code = scripts.map((f) => readFileSync(f, "utf8")).join("\n");
  return new Promise((resolve) => {
    const p = execFile(
      "bash",
      ["-s", "--", "site", "worker", ...attendus],
      {
        env: {
          PATH: `${racine}/bin:${process.env["PATH"]}`,
          BAC: racine,
          RACINE_ESSAI: racine,
          PORT: String((antivirus.address() as AddressInfo).port),
          VERSION: "3.6.1",
          ORIGINE_ESSAI: `127.0.0.1:${(origine.address() as AddressInfo).port}`,
          REDIS_URL: "redis://u:SENTINELLE@hote:6379",
          ...cles(),
          ...env,
        } as never,
      },
      (err, stdout, stderr) =>
        // Le certificat naît à la seconde du test : « 27 » ou « 26 » jours selon l'instant.
        resolve({
          code: err ? Number(err.code ?? 1) : 0,
          sortie: (stdout + stderr).replace(
            /(jours restants : )(27|80)$/m,
            (_t, debut, n) => debut + String(Number(n) - 1),
          ),
        }),
    );
    p.stdin!.end(code);
  });
}

describe("ce que le contrôle affiche", () => {
  it("tout répond : les lignes prévues et une note, rien d'autre", async () => {
    const r = await jouer({ VALEUR: "true" });
    expect(r.sortie.trim().split("\n")).toEqual([
      "Antivirus, depuis le site : oui",
      "Antivirus, depuis le worker : oui",
      `${INTERRUPTEUR} (worker) : allumé`,
      "Traefik, version : 3.x",
      "Traefik, dossier dynamique surveillé : oui",
      "Traefik, points d'entrée : http https",
      "Miroir des documents, dernier passage : 2026-12-27T05:17Z",
      `Espace ${BASE}, depuis le serveur (clés de la sauvegarde quotidienne) : lisible`,
      "Sessions de test interne : 4",
      "Inscriptions de test interne dont la session ne l'est pas : 0",
      "Contrat apporteur, version suivante déjà signée ou proposée : aucune",
      "Commission à verser dont la facture payée n'a pas ses encaissements : aucune",
      "Apporteur signé sans fichier de contrat : aucun",
      ...DU_SERVEUR.map((f) => `Script du serveur ${f}, identique à celui de main : oui`),
      "Certificat de l'origine pour coolify, jours restants : 26",
      "Certificat de l'origine pour coolify, renouvellement prévu : http",
      "Reprise ou avoir partiel de client en attente sur une commission facturée et non virée : aucun",
      "Facture d'apporteur émise et non virée : aucune",
      "Challenge portant une décision d'annonce : aucun",
      "Prime en attente de validation : aucune",
      "Apporteurs à ne pas démarcher, liste du CRM : réglage éteint",
      "Apporteur sans SIREN, hors de cette liste : aucun",
      NOTE,
    ]);
    expect(r.code).toBe(0);
    expect(recu).toBe("zPING\0zPING\0");
  });

  it.each(["false", "True", "true ", "SENTINELLE", ""])(
    "🔴 interrupteur à « %s » : éteint (règle du code), et la valeur n'est jamais montrée",
    async (VALEUR) => {
      const r = await jouer({ VALEUR });
      expect(r.sortie).toContain(`${INTERRUPTEUR} (worker) : éteint`);
      expect(r.sortie).not.toContain("SENTINELLE");
    },
  );
  it("interrupteur absent : éteint", async () => {
    expect((await jouer()).sortie).toContain("(worker) : éteint");
  });

  it.each([
    ["conteneur introuvable", { ABSENT: "worker" }],
    ["conteneur qui ne répond pas", { MUET: "worker" }],
  ])("🔴 %s : « illisible », jamais « éteint » ni « non », et le run rougit", async (_n, env) => {
    const r = await jouer(env);
    expect(r.code).not.toBe(0);
    expect(r.sortie).toContain("Antivirus, depuis le site : oui");
    expect(r.sortie).toContain("Antivirus, depuis le worker : illisible");
    expect(r.sortie).toContain("(worker) : illisible");
    expect(r.sortie).not.toContain("SENTINELLE");
  });

  it("antivirus muet, ou qui répond autre chose : « non », sans rougir", async () => {
    expect((await jouer({ PORT: "1" })).sortie).toContain("depuis le site : non");
    reponse = "SENTINELLE\0";
    const r = await jouer();
    expect([r.code, r.sortie.includes("depuis le worker : non")]).toEqual([0, true]);
    expect(r.sortie).not.toContain("SENTINELLE");
  });

  it("dossier non surveillé : « non » ; aucun dossier déclaré : « illisible »", async () => {
    writeFileSync(join(racine, "args"), ARGS.join("\n").replace("watch=true", "watch=false"));
    expect((await jouer()).sortie).toContain("surveillé : non");
    writeFileSync(join(racine, "args"), "--ping=true");
    const r = await jouer();
    expect(r.sortie).toContain("surveillé : illisible");
    expect(r.sortie).toContain("points d'entrée : illisible");
    expect(r.code).not.toBe(0);
  });

  it("version inattendue ou journal vide : « illisible », contenu non montré", async () => {
    writeFileSync(join(racine, "var/log/documents-mirror.log"), "");
    const r = await jouer({ VERSION: "SENTINELLE" });
    expect(r.sortie).toContain("version : illisible");
    expect(r.sortie).toContain("dernier passage : illisible");
    expect(r.sortie).not.toContain("SENTINELLE");
  });

  it("🔴 docker n'est appelé qu'en lecture", async () => {
    await jouer();
    const verbes = new Set(readFileSync(join(racine, "verbes"), "utf8").trim().split("\n"));
    expect([...verbes].sort()).toEqual(["exec", "inspect", "ps"]);
  });

  const ALLUME = { CRM_SYNC_ENABLED: "true", EXCLUS: "true" };
  const SIRENS = ["973100002", "973100001", "973100001"];
  const liste = createHash("sha256")
    .update(JSON.stringify([{ siren: "973100001" }, { siren: "973100002" }]))
    .digest("hex");
  const etat = (champs: Record<string, unknown> = {}, heures = 47) =>
    JSON.stringify({
      empreinte: liste,
      envoyeLe: Date.now() - heures * 3_600_000,
      refuses: [],
      echecDepuis: null,
      dernierEchecLe: null,
      ...champs,
    });
  const deuxLignes = async (env: Record<string, string>) => {
    const r = await jouer({ ...ALLUME, SIRENS: JSON.stringify(SIRENS), ...env });
    // Ni SIREN, ni empreinte, ni date, ni adresse.
    const lignes = r.sortie.split("\n").filter((l) => /liste du CRM|de cette liste/.test(l));
    expect(lignes).toHaveLength(2);
    expect(lignes.join()).not.toMatch(/\d|SENTINELLE|redis|postgresql/i);
    expect(r.sortie).not.toMatch(/SENTINELLE|973100/);
    expect(r.sortie).not.toContain(liste);
    return {
      code: r.code,
      liste: /liste du CRM : (.*)$/m.exec(r.sortie)![1],
      sans: /de cette liste : (.*)$/m.exec(r.sortie)![1],
    };
  };

  it.each([
    ["reçue en entier", { ETAT: () => etat() }],
    ["aucun apporteur à transmettre", { SIRENS: () => "[]" }],
    ["aucun apporteur à transmettre", { SIRENS: () => '[null,""]', ETAT: () => etat() }],
    ["liste changée depuis le dernier envoi", { ETAT: () => etat({ empreinte: "a".repeat(64) }) }],
    ["refusée en partie", { ETAT: () => etat({ refuses: [{ marque: "x", le: 1 }] }) }],
    ["envoi trop ancien", { ETAT: () => etat({}, 48) }],
    ["aucun envoi", {}],
    ["aucun envoi", { ETAT: () => etat({ empreinte: null, envoyeLe: 0 }) }],
    ["réglage éteint", { CRM_SYNC_ENABLED: () => "false", ETAT: () => etat() }],
    ["réglage éteint", { EXCLUS: () => "True", ETAT: () => etat() }],
    ["non comparable", { RESEAU: () => "true", ABSTENTION: () => "true", ETAT: () => etat() }],
    ["reçue en entier", { RESEAU: () => "true", ETAT: () => etat() }],
    ["reçue en entier", { ABSTENTION: () => "true", ETAT: () => etat() }],
  ] as [string, Record<string, () => string>][])(
    "🔴 liste des apporteurs au CRM : « %s » (cas %#)",
    async (verdict, cas) => {
      const env = Object.fromEntries(Object.entries(cas).map(([k, v]) => [k, v()]));
      const r = await deuxLignes(env);
      expect([r.liste, r.code]).toEqual([verdict, 0]);
    },
  );

  it.each([
    [["973100001"], "aucun"],
    [["973100001", null], "au moins un"],
    [["973100001", ""], "au moins un"],
    [["12 345678"], "au moins un"],
  ])("🔴 sans SIREN %j : « %s », même sans aucun envoi", async (sirens, attendu) => {
    expect((await deuxLignes({ SIRENS: JSON.stringify(sirens) })).sans).toBe(attendu);
  });

  it.each([
    ["Redis illisible", { REDIS_PANNE: "1" }],
    ["état qui n'est pas du JSON", { ETAT: "SENTINELLE" }],
    ["état « null »", { ETAT: "null" }],
    ["état sans empreinte", { ETAT: '{"envoyeLe":1,"refuses":[]}' }],
    ["état sans heure d'envoi", { ETAT: '{"empreinte":null,"refuses":[]}' }],
    ["état sans les refus", { ETAT: '{"empreinte":null,"envoyeLe":1}' }],
    ["adresse de Redis absente", { REDIS_URL: "" }],
  ])("🔴 %s : « illisible », le run rougit, l'autre ligne sort", async (_n, env) => {
    const r = await deuxLignes(env);
    expect([r.liste, r.sans]).toEqual(["illisible", "aucun"]);
    expect(r.code).not.toBe(0);
  });

  it.each([
    ["base illisible", { BASE_MUETTE: "1" }],
    ["conteneur muet", { MUET: "worker" }],
    ["conteneur absent", { ABSENT: "worker" }],
  ])("🔴 %s : les deux lignes « illisible », même réglage éteint", async (_n, env) => {
    for (const allume of [ALLUME, { CRM_SYNC_ENABLED: "false" }]) {
      const r = await deuxLignes({ ...allume, ...env });
      expect([r.liste, r.sans]).toEqual(["illisible", "illisible"]);
      expect(r.code).not.toBe(0);
    }
  });

  it("🔴 en lecture seule : un GET, une transaction, une lecture", async () => {
    await deuxLignes({ ETAT: etat() });
    const { CLE_ETAT_ABSTENTION } = await import("@/server/crm-sync/reseau-abstention");
    expect(readFileSync(join(racine, "redis"), "utf8")).toBe(`GET ${CLE_ETAT_ABSTENTION}\n`);
    const ordres = readFileSync(join(racine, "sql-liste"), "utf8").trim().split("\n");
    expect(ordres.slice(0, 3)).toEqual([
      'DEBUT {"maxWait":5000,"timeout":15000}',
      "SET TRANSACTION READ ONLY",
      "SET LOCAL statement_timeout = 5000",
    ]);
    expect(ordres).toHaveLength(4);
    expect(ordres[3]).toMatch(/^findMany \{"select":/);
    const sonde = /^SONDE_LISTE='([^']*)'$/m.exec(readFileSync(SCRIPTS[2]!, "utf8"))![1]!;
    // Tous les appels au client Redis et à la transaction, en entier.
    const appels = (re: RegExp) => [...new Set([...sonde.matchAll(re)].map((m) => m[1]))].sort();
    expect(appels(/\br\.(\w+)\(/g)).toEqual(["disconnect", "get", "on"]);
    expect(appels(/\bt\.([$\w.]+)\(/g)).toEqual(["$executeRawUnsafe", "apporteurReseau.findMany"]);
  });
});

/** Signature refaite par la bibliothèque d'AWS, indépendante de celle du script. */
async function signatureAttendue(q: (typeof demandes)[number]): Promise<string> {
  const depuis = createRequire(createRequire(import.meta.url).resolve("@aws-sdk/client-s3"));
  const { SignatureV4 } = createRequire(depuis.resolve("@aws-sdk/signature-v4-multi-region"))(
    "@smithy/signature-v4",
  );
  class Sha256 {
    private h;
    constructor(cle?: Uint8Array | string) {
      this.h = cle === undefined ? createHash("sha256") : createHmac("sha256", cle);
    }
    update(d: Uint8Array | string) {
      this.h.update(d);
    }
    async digest() {
      return new Uint8Array(this.h.digest());
    }
  }
  const url = new URL(q.url!, "http://x");
  const date = String(q.headers["x-amz-date"]);
  const signe = await new SignatureV4({
    service: "s3",
    region: "auto",
    uriEscapePath: false,
    sha256: Sha256,
    credentials: {
      accessKeyId: cles().R2_ACCESS_KEY_ID,
      secretAccessKey: cles().R2_SECRET_ACCESS_KEY,
    },
  }).sign(
    {
      method: q.method,
      protocol: "http:",
      hostname: "127.0.0.1",
      path: url.pathname,
      query: Object.fromEntries(url.searchParams),
      headers: {
        host: q.headers.host,
        "x-amz-content-sha256": q.headers["x-amz-content-sha256"],
      },
    },
    {
      signingDate: new Date(date.replace(/^(....)(..)(..)T(..)(..)(..)Z$/, "$1-$2-$3T$4:$5:$6Z")),
    },
  );
  return signe.headers.authorization;
}

describe("espaces de copie", () => {
  const depuisServeur = async (env = {}) => {
    const r = await jouer(env);
    expect(r.sortie).not.toContain("SENTINELLE");
    return { ...r, reponse: /depuis le serveur [^:]*: (.*)/.exec(r.sortie)?.[1] };
  };

  it("🔴 une seule demande : lister au plus un objet, avec une signature juste", async () => {
    await jouer();
    expect(demandes.map((d) => `${d.method} ${d.url}`)).toEqual([
      `GET /${BASE}?list-type=2&max-keys=1`,
    ]);
    expect(demandes[0]!.headers.authorization).toBe(await signatureAttendue(demandes[0]!));
  });

  it.each([
    [200, LISTE, "lisible", 0],
    [200, "<html>SENTINELLE</html>", "inconnu", 1],
    [403, "<Error><Code>AccessDenied</Code>SENTINELLE</Error>", "refusé", 0],
    [401, "<Error><Code>Unauthorized</Code></Error>", "refusé", 0],
    [403, "<html>SENTINELLE</html>", "inconnu", 1],
    [400, "<Error><Code>InvalidArgument</Code></Error>", "inconnu", 1],
    [302, "", "inconnu", 1],
    [404, "<Error><Code>NoSuchBucket</Code></Error>", "injoignable", 0],
    [503, "", "injoignable", 0],
  ])("réponse %i « %s » : « %s »", async (statut, corps, attendu, code) => {
    rendu = { statut, corps };
    const r = await depuisServeur();
    expect([r.reponse, r.code]).toEqual([attendu, code]);
  });

  it("adresse qui ne répond pas : « injoignable »", async () => {
    expect((await depuisServeur({ R2_ENDPOINT: "http://127.0.0.1:1" })).reponse).toBe(
      "injoignable",
    );
  });

  it.each([
    ["clé absente", { SANS_CLES: "site" }],
    ["clé illisible", { R2_ACCESS_KEY_ID: "SENTI\nNELLE" }],
    ["adresse mal formée", { R2_ENDPOINT: "SENTINELLE" }],
    ["conteneur du site absent", { ABSENT: "site" }],
  ])("🔴 %s : « inconnu », sans rien demander, et les autres lignes sortent", async (_n, env) => {
    const r = await depuisServeur(env);
    expect([r.reponse, r.code, demandes.length]).toEqual(["inconnu", 1, 0]);
    expect(r.sortie).toContain("Traefik, version : 3.x");
    expect(r.sortie).toContain(NOTE);
  });

  it("les clés lues sont celles du script de sauvegarde quotidien", () => {
    const sauvegarde = readFileSync("scripts/vps/run-r2-backup.sh", "utf8");
    for (const nom of Object.keys(cles()))
      expect(sauvegarde).toContain(`-e ${nom}="$(docker exec $APP_CT printenv ${nom})"`);
  });

  it("depuis le runner : les deux espaces, sans docker", async () => {
    const r = await jouer({}, ["scripts/vps/r2-lecture.sh", RUNNER]);
    expect(r.sortie.trim().split("\n")).toEqual([
      `Espace ${BASE}, depuis le runner (secrets de la CI) : lisible`,
      `Espace ${PIECES}, depuis le runner (secrets de la CI) : lisible`,
      NOTE,
    ]);
    expect(r.code).toBe(0);
    expect(demandes.map((d) => `${d.method} ${d.url}`)).toEqual(
      [BASE, PIECES].map((e) => `GET /${e}?list-type=2&max-keys=1`),
    );
    expect(readFileSync(join(racine, "verbes"), "utf8")).toBe("");
  });

  it("depuis le runner, secrets absents : deux « inconnu », rouge", async () => {
    const r = await jouer({ R2_SECRET_ACCESS_KEY: "" }, ["scripts/vps/r2-lecture.sh", RUNNER]);
    expect(r.sortie.match(/ : inconnu$/gm)).toHaveLength(2);
    expect([r.code, demandes.length]).toEqual([1, 0]);
    expect(r.sortie).not.toContain("SENTINELLE");
  });
});

describe("ce qui est lu dans la base", () => {
  it("🔴 une transaction en lecture seule, délai court, une seule lecture", async () => {
    await jouer();
    const [debut, ...ordres] = readFileSync(join(racine, "sql"), "utf8").trim().split("\n");
    expect(debut).toBe('DEBUT {"maxWait":5000,"timeout":15000}');
    expect(ordres.slice(0, 2)).toEqual([
      "SET TRANSACTION READ ONLY",
      "SET LOCAL statement_timeout = 5000",
    ]);
    expect(ordres).toHaveLength(3);
    expect(ordres[2]).toMatch(/^SELECT /);
    expect(ordres[2]).not.toMatch(/\b(insert|update|delete|truncate|alter|drop|create|for)\b|;/i);
  });

  it("🔴 tables et colonnes : celles du schéma", async () => {
    await jouer();
    const sql = readFileSync(join(racine, "sql"), "utf8");
    const schema = readFileSync("prisma/schema.prisma", "utf8");
    const modele = (nom: string) =>
      new RegExp(`^model ${nom} \\{\\n[\\s\\S]*?^\\}`, "m").exec(schema)![0];
    for (const [nom, table] of [
      ["TrainingSession", "training_sessions"],
      ["Enrollment", "enrollments"],
    ] as const) {
      expect(modele(nom)).toContain(`@@map("${table}")`);
      expect(modele(nom)).toMatch(/estTestInterne\s+Boolean\s.*@map\("est_test_interne"\)/);
      expect(sql).toContain(`FROM ${table} `);
    }
    expect(modele("Enrollment")).toMatch(/sessionId\s+String\s.*@map\("session_id"\)/);
    expect(sql).toContain("ON s.id = i.session_id");
    // Version suivante du contrat apporteur : toutes les colonnes qui gardent une version.
    for (const [nom, table, champ, colonne] of [
      ["ApporteurAvenant", "apporteur_avenants", "versionCible", "version_cible"],
      ["ApporteurAvenant", "apporteur_avenants", "versionDepart", "version_depart"],
      ["ApporteurReseau", "apporteurs_reseau", "signatureApporteur", "signature_apporteur"],
      ["CommissionApporteur", "commissions_apporteur", "versionContrat", "version_contrat"],
    ] as const) {
      expect(modele(nom)).toContain(`@@map("${table}")`);
      expect(modele(nom)).toMatch(new RegExp(`${champ}\\s.*@map\\("${colonne}"\\)`));
      expect(sql).toMatch(new RegExp(`(FROM ${table} WHERE|OR) ${colonne}(::text)? ~`));
    }
    // Aucun filtre de statut : un avenant décliné ou retiré est une trace aussi.
    const version = sql.slice(sql.indexOf("(EXISTS"), sql.indexOf("AS suivante"));
    expect(version).not.toMatch(/statut/);
  });

  it("🔴 encaissements et contrats : tables, colonnes et valeurs du schéma", async () => {
    await jouer();
    const sql = readFileSync(join(racine, "sql"), "utf8");
    const schema = readFileSync("prisma/schema.prisma", "utf8");
    const bloc = (sorte: "model" | "enum", nom: string) =>
      new RegExp(`^${sorte} ${nom} \\{\\n[\\s\\S]*?^\\}`, "m").exec(schema)![0];
    for (const [nom, table, colonnes] of [
      [
        "CommissionApporteur",
        "commissions_apporteur",
        { factureId: "facture_id", palier: "", statut: "", id: "" },
      ],
      [
        "FactureFormation",
        "factures_formation",
        {
          devisId: "devis_id",
          avoirDeId: "avoir_de_id",
          statut: "",
          montantHtCents: "montant_ht_cents",
          montantTvaCents: "montant_tva_cents",
          montantTtcCents: "montant_ttc_cents",
        },
      ],
      [
        "Payment",
        "payments",
        { factureFormationId: "facture_formation_id", amountCents: "amount_cents", status: "" },
      ],
      [
        "ApporteurReseau",
        "apporteurs_reseau",
        { statut: "", effaceLe: "efface_le", contratSigneCle: "contrat_signe_cle" },
      ],
    ] as const) {
      const modele = bloc("model", nom);
      expect(modele).toContain(`@@map("${table}")`);
      expect(sql).toContain(`${table} `);
      for (const [champ, colonne] of Object.entries(colonnes)) {
        const ligne = new RegExp(`^ +${champ} .*$`, "m").exec(modele)?.[0];
        expect(ligne, `${nom}.${champ}`).toBeDefined();
        if (colonne) expect(ligne).toContain(`@map("${colonne}")`);
        else expect(ligne).not.toContain("@map(");
        expect(sql).toContain(colonne || champ);
      }
    }
    for (const [nom, valeurs] of [
      ["StatutCommissionApporteur", ["a_qualifier", "due", "en_attente_vigilance"]],
      ["FactureFormationStatut", ["brouillon", "annulee", "payee"]],
      ["PaymentStatus", ["succeeded", "failed"]],
      ["ApporteurReseauStatut", ["signe"]],
    ] as const)
      for (const v of valeurs) {
        expect(bloc("enum", nom)).toMatch(new RegExp(`^ +${v}$`, "m"));
        expect(sql).toContain(`$$${v}$$`);
      }
  });

  it("🔴 compléments et lignes à verser : ceux du code", async () => {
    await jouer();
    const sql = readFileSync(join(racine, "sql"), "utf8");
    const { PREFIXE_PALIER_COMPLEMENT } = await import("@/features/apporteurs-reseau/commandes");
    expect(sql).toContain(`starts_with(l.palier, $$${PREFIXE_PALIER_COMPLEMENT}$$)`);
    // Les lignes non versées qu'un rejet suspend : jamais moins que les seules « due » du virement.
    const code = readFileSync("src/features/apporteurs-reseau/facturation.ts", "utf8");
    const liste = /SUSPENDABLES_APRES_REJET = \[([^\]]*)\]/.exec(code)![1]!;
    expect(sql).toContain(`statut IN (${liste.replace(/"(\w+)"/g, "$$$$$1$$$$")})`);
  });

  it("🔴 versement mensuel : tables, colonnes et valeurs du schéma et du code", async () => {
    await jouer();
    const sql = readFileSync(join(racine, "sql"), "utf8");
    const schema = readFileSync("prisma/schema.prisma", "utf8");
    const bloc = (nom: string) =>
      new RegExp(`^(model|enum) ${nom} \\{\\n[\\s\\S]*?^\\}`, "m").exec(schema)![0];
    for (const [nom, table, colonnes] of [
      [
        "CommissionApporteur",
        "commissions_apporteur",
        {
          apporteurId: "apporteur_id",
          verseeAt: "versee_at",
          releveMois: "releve_mois",
          autofactureNumero: "autofacture_numero",
          montantCents: "montant_cents",
          litigeDepuis: "litige_depuis",
          creeAt: "cree_at",
          activite: "",
        },
      ],
      [
        "FactureFormation",
        "factures_formation",
        { gesteCommercial: "geste_commercial", emiseAt: "emise_at", createdAt: "created_at" },
      ],
      ["PieceAutofactureApporteur", "pieces_autofacture_apporteur", { numero: "", origine: "" }],
      ["ChallengeApporteur", "challenges_apporteur", { annonceDecision: "annonce_decision" }],
      ["ChallengePrime", "challenges_primes", { statut: "" }],
      ["ChallengePrimeVersement", "challenges_primes_versements", { primeId: "prime_id" }],
    ] as const) {
      expect(bloc(nom)).toContain(`@@map("${table}")`);
      expect(sql).toContain(`${table} `);
      for (const [champ, colonne] of Object.entries(colonnes)) {
        const ligne = new RegExp(`^ +${champ} .*$`, "m").exec(bloc(nom))?.[0];
        expect(ligne, `${nom}.${champ}`).toBeDefined();
        if (colonne) expect(ligne).toContain(`@map("${colonne}")`);
        else expect(ligne).not.toContain("@map(");
        expect(sql).toContain(colonne || champ);
      }
    }
    expect(bloc("StatutCommissionApporteur")).toMatch(/^ +reprise$/m);
    const { PREFIXE_FACTURE_RECUE } =
      await import("@/features/apporteurs-reseau/facture-recue-regles");
    const { ACTIVITE_PRIME_CHALLENGE } =
      await import("@/features/apporteurs-reseau/prime-challenge");
    for (const alias of ["d", "c"])
      expect(sql).toContain(
        `starts_with(${alias}.autofacture_numero, $$${PREFIXE_FACTURE_RECUE}$$)`,
      );
    expect(sql).toContain(`c.activite <> $$${ACTIVITE_PRIME_CHALLENGE}$$`);
    expect(
      readFileSync("src/features/apporteurs-reseau/accord-facture-prime.ts", "utf8"),
    ).toContain('ORIGINE_ACCORD_PRIME = "accord_prime"');
    expect(sql).toContain("p.origine = $$accord_prime$$");
    // La reprise libre : les mêmes conditions que REPRISE_LIBRE.
    const code = readFileSync("src/features/apporteurs-reseau/facturation.ts", "utf8");
    const libre = /const REPRISE_LIBRE = \{([\s\S]*?)\} as const;/.exec(code)![1]!;
    expect(libre.replace(/\s/g, "")).toBe(
      'statut:"reprise",verseeAt:null,releveMois:null,autofactureNumero:null,montantCents:{not:null},',
    );
    expect(sql).toContain(
      "r.statut = $$reprise$$ AND r.versee_at IS NULL AND r.releve_mois IS NULL AND r.autofacture_numero IS NULL AND r.montant_cents IS NOT NULL",
    );
  });

  it("🔴 la version cherchée est celle du contrat suivant", async () => {
    await jouer();
    const { CONTRAT_VERSION_2_13 } = await import("@/features/apporteurs-reseau/contrat-v2-13");
    const sql = readFileSync(join(racine, "sql"), "utf8");
    expect(sql.split(CONTRAT_VERSION_2_13.replace(".", "[.]"))).toHaveLength(5);
  });

  it.each([
    ["false", "aucune", 0],
    ["true", "au moins une", 0],
    ["null", "inconnu", 1],
    ["7", "inconnu", 1],
  ])("🔴 version suivante, la base rend « %s » : « %s »", async (SUIVANTE, attendu, code) => {
    const r = await jouer({ SUIVANTE });
    expect(r.sortie).toContain(
      `Contrat apporteur, version suivante déjà signée ou proposée : ${attendu}\n`,
    );
    expect(r.code).toBe(code);
  });

  it.each([
    ["ENCAISSEMENT", "false", "n'a pas ses encaissements : aucune", 0],
    ["ENCAISSEMENT", "true", "n'a pas ses encaissements : au moins une", 0],
    ["ENCAISSEMENT", "null", "n'a pas ses encaissements : inconnu", 1],
    ["SANS_CONTRAT", "false", "sans fichier de contrat : aucun", 0],
    ["SANS_CONTRAT", "true", "sans fichier de contrat : au moins un", 0],
    ["SANS_CONTRAT", "7", "sans fichier de contrat : inconnu", 1],
    ["ATTENTE", "false", "facturée et non virée : aucun", 0],
    ["ATTENTE", "true", "facturée et non virée : au moins un", 0],
    ["ATTENTE", "null", "facturée et non virée : inconnu", 1],
    ["A_VIRER", "false", "émise et non virée : aucune", 0],
    ["A_VIRER", "true", "émise et non virée : au moins une", 0],
    ["A_VIRER", "7", "émise et non virée : inconnu", 1],
    ["ANNONCE", "false", "décision d'annonce : aucun", 0],
    ["ANNONCE", "true", "décision d'annonce : au moins un", 0],
    ["ANNONCE", "null", "décision d'annonce : inconnu", 1],
    ["PRIME", "false", "en attente de validation : aucune", 0],
    ["PRIME", "true", "en attente de validation : au moins une", 0],
    ["PRIME", "7", "en attente de validation : inconnu", 1],
  ])("🔴 %s, la base rend « %s » : « %s »", async (nom, valeur, attendu, code) => {
    const r = await jouer({ [nom]: valeur });
    expect(r.sortie).toContain(`${attendu}\n`);
    expect(r.code).toBe(code);
  });

  it("🔴 base muette : « inconnu », jamais 0 ni l'adresse, et les autres lignes sortent", async () => {
    const r = await jouer({ BASE_MUETTE: "1" });
    expect(r.code).toBe(1);
    expect(r.sortie).toContain("Sessions de test interne : inconnu");
    expect(r.sortie).toContain("dont la session ne l'est pas : inconnu");
    expect(r.sortie).toContain("version suivante déjà signée ou proposée : inconnu");
    expect(r.sortie).toContain("n'a pas ses encaissements : inconnu");
    expect(r.sortie).toContain("sans fichier de contrat : inconnu");
    expect(r.sortie).toContain("facturée et non virée : inconnu");
    expect(r.sortie).toContain("émise et non virée : inconnu");
    expect(r.sortie).toContain("décision d'annonce : inconnu");
    expect(r.sortie).toContain("en attente de validation : inconnu");
    expect(r.sortie).not.toMatch(/ : (aucune?|au moins une?)$/m);
    expect(r.sortie).toContain("(clés de la sauvegarde quotidienne) : lisible");
    expect(r.sortie).not.toMatch(/SENTINELLE|postgresql/);
  });
});

describe("scripts de sauvegarde du serveur", () => {
  const ligne = (sortie: string, f: string) =>
    new RegExp(`^Script du serveur ${f}, identique à celui de main : (.*)$`, "m").exec(sortie)?.[1];
  const sur = (f: string) => join(racine, "opt/axion-ia", f);

  it("les dix scripts du rapport : neuf lanceurs et le contrôle du miroir", () => {
    expect(DU_SERVEUR).toHaveLength(10);
  });

  it("modifié : « non » ; disparu : « absent » ; le run reste vert", async () => {
    writeFileSync(sur("run-r2-backup.sh"), "SENTINELLE\n");
    rmSync(sur("run-files-backup.sh"));
    const r = await jouer();
    expect(ligne(r.sortie, "run-r2-backup.sh")).toBe("non");
    expect(ligne(r.sortie, "run-files-backup.sh")).toBe("absent");
    expect(ligne(r.sortie, "run-backup-digest.sh")).toBe("oui");
    expect(r.code).toBe(0);
    expect(r.sortie).not.toContain("SENTINELLE");
  });

  it("🔴 ce qui n'est pas un fichier lisible : « illisible », jamais « oui » ni « non »", async () => {
    rmSync(sur("run-r2-backup.sh"));
    mkdirSync(sur("run-r2-backup.sh"));
    const r = await jouer();
    rmSync(sur("run-r2-backup.sh"), { recursive: true });
    expect([ligne(r.sortie, "run-r2-backup.sh"), r.code]).toEqual(["illisible", 1]);
  });

  it("🔴 dossier introuvable : « illisible », jamais « absent »", async () => {
    const r = await jouer({ RACINE_ESSAI: join(racine, "nulle-part") });
    expect(r.sortie.match(/identique à celui de main : illisible$/gm)).toHaveLength(10);
    expect(r.code).not.toBe(0);
  });

  it.each([[[]], [["SENTINELLE;x:abc"]]])(
    "🔴 aucune empreinte reçue, ou mal formée (%j) : rouge, rien n'est recopié",
    async (attendus) => {
      const r = await jouer({}, SCRIPTS, attendus);
      expect(r.sortie).toContain("Scripts de sauvegarde du serveur : illisible");
      expect(r.code).not.toBe(0);
      expect(r.sortie).not.toContain("SENTINELLE");
    },
  );

  it("les fichiers du serveur ne sont pas modifiés", async () => {
    chmodSync(sur("run-r2-backup.sh"), 0o644);
    const avant = readFileSync(sur("run-r2-backup.sh"));
    await jouer();
    expect(readFileSync(sur("run-r2-backup.sh"))).toEqual(avant);
  });
});

describe("certificat de l'origine", () => {
  const jours = (s: string) => /jours restants : (.*)$/m.exec(s)?.[1];
  const moyen = (s: string) => /renouvellement prévu : (.*)$/m.exec(s)?.[1];
  const lire = async (env: Record<string, string> = {}) => {
    const r = await jouer(env);
    expect(r.sortie).not.toMatch(/SENTINELLE|PRIVATE|BEGIN|acme/);
    return { jours: jours(r.sortie), moyen: moyen(r.sortie), code: r.code };
  };
  const reglages = (...lignes: string[]) =>
    writeFileSync(
      join(racine, "args"),
      [...ARGS.filter((a) => !a.includes("challenge")), ...lignes].join("\n"),
    );

  it.each([
    ["dnschallenge.provider=SENTINELLE", "dns", 0],
    ["tlschallenge=true", "tls", 0],
    ["httpchallenge=false", "illisible", 1],
  ])("défi « %s » : « %s »", async (reglage, attendu, code) => {
    reglages(RESOLVEUR + reglage);
    expect(await lire()).toEqual({ jours: "26", moyen: attendu, code });
  });

  it("🔴 deux défis pour le même émetteur : « illisible »", async () => {
    reglages(`${RESOLVEUR}httpchallenge=true`, `${RESOLVEUR}dnschallenge=true`);
    expect((await lire()).moyen).toBe("illisible");
  });

  it("l'émetteur est celui qui a délivré le certificat SERVI, pas un autre", async () => {
    writeFileSync(
      join(racine, "args"),
      [
        ...ARGS,
        "--certificatesresolvers.autre.acme.storage=/traefik/acme.json",
        "--certificatesresolvers.autre.acme.dnschallenge=true",
      ].join("\n"),
    );
    acme({ letsencrypt: certs.inconnu.cert, autre: certs.panneau.cert });
    expect((await lire()).moyen).toBe("dns");
  });

  it("🔴 certificat servi qu'aucun émetteur ne garde : jours lus, moyen « illisible »", async () => {
    origine.setSecureContext(certs.inconnu);
    expect(await lire()).toEqual({ jours: "79", moyen: "illisible", code: 1 });
  });

  it("🔴 certificat d'un autre nom (celui par défaut du proxy) : deux « illisible »", async () => {
    origine.setSecureContext(certs.autre);
    acme({ letsencrypt: certs.autre.cert });
    expect(await lire()).toEqual({ jours: "illisible", moyen: "illisible", code: 1 });
  });

  it("origine muette : deux « illisible »", async () => {
    expect(await lire({ ORIGINE_ESSAI: "127.0.0.1:1" })).toEqual({
      jours: "illisible",
      moyen: "illisible",
      code: 1,
    });
  });

  it("fichier des certificats abîmé : moyen « illisible », rien n'en sort", async () => {
    writeFileSync(join(racine, "acme.json"), `SENTINELLE ${randomBytes(8).toString("hex")}`);
    expect(await lire()).toEqual({ jours: "26", moyen: "illisible", code: 1 });
  });
});

describe("copie verrouillée de la base", () => {
  const JETON = "SENTINELLEJETON";
  const COMPTE = "0123456789abcdef0123456789abcdef";
  const HEURE = 3_600_000;
  type Objet = [agee: number, taille: number];
  let api: Http;
  let pages: Objet[][] = [];
  let verrou: { statut: number; corps: unknown };
  let demandesApi: Pick<IncomingMessage, "method" | "url" | "headers">[] = [];
  const regle = (surcharge = {}) => ({
    id: "SENTINELLE",
    enabled: true,
    prefix: "",
    condition: { type: "Age", maxAgeSeconds: 3_024_000 },
    ...surcharge,
  });
  const liste = (i: number) =>
    `<ListBucketResult><IsTruncated>${i + 1 < pages.length}</IsTruncated>` +
    (pages[i] ?? [])
      .map(
        ([agee, taille]) =>
          `<Contents><Key>SENTINELLE.enc</Key><LastModified>${new Date(Date.now() - agee * HEURE - 60_000).toISOString()}</LastModified><Size>${taille}</Size></Contents>`,
      )
      .join("") +
    (i + 1 < pages.length ? `<NextContinuationToken>suite+${i + 1}=</NextContinuationToken>` : "") +
    "</ListBucketResult>";

  beforeAll(async () => {
    api = serveurHttp((q, s) => {
      demandesApi.push({ method: q.method, url: q.url, headers: q.headers });
      s.statusCode = verrou.statut;
      s.end(JSON.stringify(verrou.corps));
    });
    await new Promise<void>((r) => api.listen(0, "127.0.0.1", r));
  });
  afterAll(() => {
    api.close();
  });
  beforeEach(() => {
    demandesApi = [];
    pages = [[[38, 60e6]], [[14, 64e6]]];
    verrou = { statut: 200, corps: { success: true, result: { rules: [regle()] } } };
  });

  // Le faux espace commun rend `rendu` : ici, une page par jeton de suite.
  const jouerCopie = (env: Record<string, string> = {}) =>
    new Promise<{ code: number; lignes: string[]; sortie: string }>((resolve) => {
      rendu = {
        statut: 200,
        corps: (url: string) => liste(Number(/suite%2B(\d)/.exec(url)?.[1] ?? 0)),
      };
      Object.assign(rendu, env["STATUT_R2"] ? { statut: Number(env["STATUT_R2"]) } : {});
      execFile(
        process.execPath,
        [COPIE],
        {
          env: {
            ...cles(),
            CLOUDFLARE_R2_LECTURE_TOKEN: JETON,
            CLOUDFLARE_COMPTE: COMPTE,
            CLOUDFLARE_API_ESSAI: `http://127.0.0.1:${(api.address() as AddressInfo).port}`,
            ...env,
          } as never,
        },
        (err, stdout, stderr) => {
          const sortie = stdout + stderr;
          expect(sortie).not.toMatch(/SENTINELLE|127\.0\.0\.1|0123456789abcdef/);
          resolve({
            code: err ? Number(err.code ?? 1) : 0,
            sortie,
            lignes: stdout
              .trim()
              .split("\n")
              .map((l) => l.replace(/^Copie verrouillée de la base, /, "")),
          });
        },
      );
    });

  it("à jour : quatre réponses, sur toutes les pages, sans nom d'objet", async () => {
    const r = await jouerCopie();
    expect(r.lignes).toEqual([
      "objet le plus récent, âge en heures : 14",
      "objets de moins de 48 h : 2",
      "taille plausible : oui",
      "verrou présent : oui",
    ]);
    expect(r.code).toBe(0);
    expect(demandes.map((d) => `${d.method} ${d.url}`)).toEqual([
      `GET /${BASE}?list-type=2&max-keys=1000`,
      `GET /${BASE}?continuation-token=suite%2B1%3D&list-type=2&max-keys=1000`,
    ]);
    for (const d of demandes) expect(d.headers.authorization).toBe(await signatureAttendue(d));
    expect(demandesApi.map((d) => [d.method, d.url, d.headers.authorization])).toEqual([
      ["GET", `/client/v4/accounts/${COMPTE}/r2/buckets/${BASE}/lock`, `Bearer ${JETON}`],
    ]);
  });

  it.each([
    [
      "ancienne",
      [
        [
          [60, 64e6],
          [84, 63e6],
        ],
      ],
      ["60", "0", "oui"],
    ],
    [
      "tronquée",
      [
        [
          [3, 2e6],
          [27, 64e6],
        ],
      ],
      ["3", "2", "non"],
    ],
    ["vide de contenu", [[[3, 200]]], ["3", "1", "non"]],
    ["sans objet", [[]], ["aucun objet", "0", "non"]],
  ] as [string, Objet[][], string[]][])("copie %s", async (_n, p, attendu) => {
    pages = p;
    const r = await jouerCopie();
    expect(r.lignes.slice(0, 3).map((l) => l.split(" : ")[1])).toEqual(attendu);
    expect(r.code).toBe(0);
  });

  it.each([
    ["aucune règle", [], "non"],
    ["règle éteinte", [regle({ enabled: false })], "non"],
    ["règle d'un autre préfixe", [regle({ prefix: "autre/" })], "non"],
    ["règle sur le préfixe de la base", [regle({ prefix: "postgres/" })], "oui"],
    ["règle sans fin", [regle({ condition: { type: "Indefinite" } })], "oui"],
    ["date passée", [regle({ condition: { type: "Date", date: "2020-01-01T00:00:00Z" } })], "non"],
  ])("🔴 verrou, %s : « %s »", async (_n, rules, attendu) => {
    verrou = { statut: 200, corps: { success: true, result: { rules } } };
    const r = await jouerCopie();
    expect(r.lignes[3]).toBe(`verrou présent : ${attendu}`);
    expect(r.code).toBe(0);
  });

  it.each([
    ["jeton refusé", { statut: 403, corps: { success: false } }, {}],
    ["réponse d'une autre forme", { statut: 200, corps: { success: true } }, {}],
    ["compte mal formé", null, { CLOUDFLARE_COMPTE: "SENTINELLE" }],
  ])("🔴 %s : verrou « illisible », jamais « oui », et rouge", async (_n, reponse, env) => {
    if (reponse) verrou = reponse;
    const r = await jouerCopie(env);
    expect(r.lignes[3]).toBe("verrou présent : illisible");
    expect(r.lignes[2]).toBe("taille plausible : oui");
    expect(r.code).toBe(1);
  });

  it("sans jeton de lecture : « non contrôlé », jamais « oui », et le run reste vert", async () => {
    const r = await jouerCopie({ CLOUDFLARE_R2_LECTURE_TOKEN: "" });
    expect(r.lignes[3]).toBe("verrou : non contrôlé (jeton absent)");
    expect(r.code).toBe(0);
  });

  it.each([
    ["espace refusé", { STATUT_R2: "403" }],
    ["adresse qui ne répond pas", { R2_ENDPOINT: "http://127.0.0.1:1" }],
    ["clés absentes", { R2_SECRET_ACCESS_KEY: "" }],
  ])("🔴 %s : les trois lectures « illisible »", async (_n, env) => {
    const r = await jouerCopie(env);
    expect(r.lignes.slice(0, 3).map((l) => l.split(" : ")[1])).toEqual(Array(3).fill("illisible"));
    expect(r.code).toBe(1);
  });

  it("🔴 aucune autre demande que des lectures", () => {
    const code = readFileSync(COPIE, "utf8");
    expect(code).not.toMatch(/"(PUT|POST|DELETE|PATCH)"|node:fs|child_process/);
  });
});

describe("workflow", () => {
  it("compare les dix scripts par leur empreinte, calculée sur main", () => {
    const yaml = codeYaml(WORKFLOW);
    expect(yaml).toContain(
      "for f in scripts/vps/run-*.sh scripts/vps/verifier-miroir-storagebox.sh; do",
    );
    expect(yaml).toContain("sha256sum");
    expect(yaml).toContain("${attendus[*]}");
  });
  it("le jeton de lecture du verrou n'est donné qu'à son étape, sans repli", () => {
    const yaml = codeYaml(WORKFLOW);
    expect(yaml.match(/secrets\.CLOUDFLARE_[A-Z0-9_]*/g)).toEqual([
      "secrets.CLOUDFLARE_R2_LECTURE_TOKEN",
    ]);
    const etape = yaml.slice(yaml.indexOf("- name: Lire la copie verrouillée de la base"));
    expect(etape).toMatch(/^.*\n\s+if: \$\{\{ !cancelled\(\) \}\}/);
    expect(etape).toContain("secrets.CLOUDFLARE_R2_LECTURE_TOKEN");
    expect(etape).toContain(COPIE);
  });

  const yaml = codeYaml(WORKFLOW);
  it("manuel, réservé au propriétaire, sur main", () => {
    expect(yaml).toMatch(/^on:\n {2}workflow_dispatch:\n\n?[a-z]/m);
    expect(yaml).toContain(
      "if: github.ref == 'refs/heads/main' && github.actor == github.repository_owner && github.triggering_actor == github.repository_owner",
    );
  });
  it("aucune adresse IP en clair, clé retirée à la fin", () => {
    expect(yaml).not.toMatch(/\b\d{1,3}(\.\d{1,3}){3}\b/);
    expect(yaml).toMatch(/if: always\(\)\n\s+run: rm -f ~\/\.ssh\/id_rsa/);
  });
  it("🔴 le contrôle depuis le runner a lieu même si le serveur ne répond pas", () => {
    const etape = yaml.slice(yaml.indexOf("- name: Lire les espaces de copie depuis le runner"));
    expect(etape).toMatch(/^.*\n\s+if: \$\{\{ !cancelled\(\) \}\}/);
    for (const nom of Object.keys(cles()))
      expect(etape).toContain(`${nom}: \${{ secrets.${nom} }}`);
    // Les secrets de l'espace ne sont donnés qu'à cette étape, jamais au serveur.
    expect(yaml.slice(0, yaml.length - etape.length)).not.toContain("R2_");
    expect(yaml).toContain(`cat ${SCRIPTS.join(" ")} |`);
  });
  it("les scripts n'écrivent rien", () => {
    const code = [...SCRIPTS, RUNNER]
      .map((f) => readFileSync(f, "utf8"))
      .join("\n")
      .replace(/^\s*#.*$/gm, "")
      .replace(/^(PING|SONDE_R2|SONDE_BASE|SONDE_CERT|SONDE_LISTE)='[^']*'$/gm, "")
      .replace(/ # <.*$/gm, "");
    expect(code).not.toMatch(/\b(rm|mv|cp|tee|touch|install|mkdir|restart|stop|kill|run)\b/);
    expect(code.replace(/2?>\/dev\/null/g, "")).not.toMatch(/>\s*["$/\w]/);
  });
});
