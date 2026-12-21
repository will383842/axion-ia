/* eslint-disable @typescript-eslint/no-require-imports -- script de routine en CommonJS, jamais lancé par la CI */
/**
 * L'écran « Rendez-vous confirmé » de bout en bout, sans aucun appel réel (PLAN-CODE-PAGES § 8.4).
 *
 * Lance `next start` (build déjà fait) avec le faux Calendly (`faux-calendly.cjs`, via NODE_OPTIONS),
 * un jeton factice et des URLs de base factices (contrat `stub.invalid`) ; ouvre
 * `/fr/appel/confirme?e=<identifiant figé>` dans Chromium ; vérifie le titre, le H1, la date, l'heure
 * et le lien de visio lus dans le faux ; lit le journal du faux pour prouver que l'événement a bien été
 * relu par le serveur Next ET qu'aucune adresse inconnue n'a été demandée. Arrête le serveur qu'il a lancé.
 *
 * Usage (depuis la racine, après `pnpm build`) :
 *   node tests/refonte-captures/confirme-bout-en-bout.cjs [port=3107]
 * Code de sortie : 0 si tout est vrai, 1 sinon. Si le `fetch` de Next ne se laisse pas intercepter, le
 * journal reste vide et le script le DIT (« fetch de Next non intercepté ») au lieu de réussir.
 */
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { chromium } = require("playwright");

const PORT = Number(process.argv[2] || 3107);
const SITE = `http://127.0.0.1:${PORT}`;
const FAUX = path.resolve(__dirname, "faux-calendly.cjs");
const { UUID_EVENEMENT } = require(FAUX);
const JOURNAL = path.join(
  fs.mkdtempSync(path.join(os.tmpdir(), "faux-calendly-")),
  "journal.jsonl",
);

const verdicts = [];
function verifier(nom, ok, detail) {
  verdicts.push({ nom, ok: Boolean(ok), detail: detail || "" });
  console.log(`${ok ? "OK    " : "ROUGE "} ${nom}${detail ? " — " + detail : ""}`);
}

async function attendre(url, ms) {
  const fin = Date.now() + ms;
  while (Date.now() < fin) {
    try {
      const r = await fetch(url, { redirect: "manual" });
      if (r.status < 500) return true;
    } catch {
      // pas encore prêt
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  return false;
}

(async () => {
  const serveur = spawn(
    process.execPath,
    [require.resolve("next/dist/bin/next"), "start", "-p", String(PORT), "-H", "127.0.0.1"],
    {
      stdio: ["ignore", "pipe", "pipe"],
      env: {
        ...process.env,
        NODE_OPTIONS: `--require ${FAUX}`,
        FAUX_CALENDLY_JOURNAL: JOURNAL,
        CALENDLY_API_TOKEN: "faux-jeton",
        RESERVATION_DIRECTE_ACTIVE: "true",
        NEXT_PUBLIC_SITE_URL: SITE,
        SKIP_ENV_VALIDATION: "true",
        BULLMQ_DISABLED: "true",
        // DATABASE_URL en `stub.invalid` : le site tourne sans base (réponses vides), jamais de base réelle.
        DATABASE_URL: "postgresql://stub:stub@stub.invalid:5432/stub",
        REDIS_URL: "redis://stub.invalid:6379",
        NEXT_TELEMETRY_DISABLED: "1",
      },
    },
  );
  let sortieServeur = "";
  serveur.stdout.on("data", (d) => (sortieServeur += d));
  serveur.stderr.on("data", (d) => (sortieServeur += d));

  let navigateur = null;
  try {
    const pret = await attendre(`${SITE}/fr`, 120000);
    verifier("le site démarre avec le faux Calendly", pret);
    if (!pret) throw new Error("site non démarré\n" + sortieServeur.slice(-2000));

    navigateur = await chromium.launch(
      process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {},
    );
    const page = await navigateur.newPage({ viewport: { width: 390, height: 844 } });
    const reponse = await page.goto(`${SITE}/fr/appel/confirme?e=${UUID_EVENEMENT}`, {
      waitUntil: "domcontentloaded",
    });
    verifier(
      "la page répond 200",
      reponse && reponse.status() === 200,
      String(reponse && reponse.status()),
    );

    const titre = await page.title();
    verifier("titre « Rendez-vous confirmé »", /Rendez-vous confirmé/.test(titre), titre);
    const h1 = (await page.locator("h1").first().innerText()).trim();
    verifier("H1 de confirmation", /r.serv/i.test(h1), h1);

    const texte = await page.locator("main").innerText();
    verifier("la date lue dans le faux est affichée (mardi 12 janvier)", /12 janvier/i.test(texte));
    verifier(
      "l'heure lue dans le faux est affichée (10 h, heure de Paris)",
      /10\s?(h|:)\s?00?/i.test(texte),
    );
    verifier("le format visio est affiché", /visio/i.test(texte));
    const lien = await page.locator('a[href^="https://meet.example.invalid/"]').count();
    verifier("le lien de visio du faux est proposé", lien > 0);
    verifier("aucun état d'incertitude affiché", !/vérification|incertain/i.test(h1));

    // Preuve côté serveur : Next a bien lu le faux, et rien d'inconnu n'a été demandé.
    let lignes = [];
    try {
      lignes = fs
        .readFileSync(JOURNAL, "utf8")
        .split("\n")
        .filter(Boolean)
        .map((l) => JSON.parse(l));
    } catch {
      // journal absent
    }
    if (lignes.length === 0) {
      verifier(
        "fetch de Next intercepté par le faux",
        false,
        "journal vide : fetch de Next non intercepté",
      );
    } else {
      verifier(
        "l'événement a été relu chez le faux",
        lignes.some(
          (l) =>
            l.methode === "GET" &&
            l.url.endsWith(`/scheduled_events/${UUID_EVENEMENT}`) &&
            l.statut === 200,
        ),
      );
      const inconnus = lignes.filter((l) => l.statut === 404);
      verifier(
        "aucune adresse Calendly inconnue demandée",
        inconnus.length === 0,
        inconnus.map((l) => l.url).join(", "),
      );
    }
  } catch (e) {
    verifier(
      "exécution sans exception",
      false,
      String(e && e.message ? e.message : e).slice(0, 500),
    );
  } finally {
    if (navigateur) await navigateur.close().catch(() => undefined);
    serveur.kill("SIGTERM");
    fs.rmSync(path.dirname(JOURNAL), { recursive: true, force: true });
  }
  const rouge = verdicts.filter((v) => !v.ok).length;
  console.log(
    rouge === 0
      ? "\nCONFIRMÉ DE BOUT EN BOUT : OK"
      : `\nCONFIRMÉ DE BOUT EN BOUT : ${rouge} ROUGE(S)`,
  );
  process.exit(rouge === 0 ? 0 : 1);
})();
