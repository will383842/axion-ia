/**
 * L7 (V4-1b) — le workflow du secours réserve AVANT chaque CLI et solde APRÈS, même tué.
 * Deux niveaux : lecture du YAML (ordre des étapes, aucun montant brut au CLI) et comportement
 * réel de `scripts/seo-equipe/depense.sh` contre un faux serveur.
 */
import { execFile, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { lireJobUnique, scriptEtape } from "./_lire-workflow";

const racine = process.cwd();
const YAML = lireJobUnique("seo-equipe-api.yml");
const SCRIPT_CHEMIN = path.join(racine, "scripts", "seo-equipe", "depense.sh");
const SCRIPT = readFileSync(SCRIPT_CHEMIN, "utf8");

const etape = (nom: string) => {
  const i = YAML.indexOf(`- name: ${nom}`);
  expect(i, nom).toBeGreaterThan(-1);
  const j = YAML.indexOf("\n      - name:", i + 1);
  return YAML.slice(i, j === -1 ? undefined : j);
};

describe("seo-equipe-api.yml : réserver (jeton) AVANT le passage, solder (jeton) APRÈS", () => {
  const passage = etape("Passage de l'équipe");
  const reserver = etape("Réserver la dépense");
  const solder = etape("Solder les réservations restées ouvertes");
  const envDe = (b: string) => b.slice(0, b.indexOf("run: |"));

  it("ordre des étapes : Réserver → Passage → Solder → Bilan", () => {
    const i = (n: string) => YAML.indexOf(`- name: ${n}`);
    expect(i("Réserver la dépense")).toBeGreaterThan(i("Tester les clés API"));
    expect(i("Réserver la dépense")).toBeLessThan(i("Passage de l'équipe"));
    expect(i("Solder les réservations restées ouvertes")).toBeGreaterThan(i("Passage de l'équipe"));
    expect(i("Solder les réservations restées ouvertes")).toBeLessThan(
      i("Bilan et libération du verrou"),
    );
  });

  it("le jeton est chez Réserver et Solder, JAMAIS chez le Passage (invariant de main)", () => {
    expect(envDe(reserver)).toContain("SEO_EQUIPE_JETON: ${{ secrets.SEO_EQUIPE_JETON }}");
    expect(envDe(solder)).toContain("SEO_EQUIPE_JETON: ${{ secrets.SEO_EQUIPE_JETON }}");
    expect(envDe(passage)).not.toMatch(/SEO_EQUIPE_JETON|GH_TOKEN|GITHUB_TOKEN|secrets\.GITHUB/);
    expect(passage).not.toContain("depense.sh");
  });

  it("le CLI est lancé sous `env -u` du jeton et des jetons GitHub (second niveau, en plus de l'env: du Passage)", () => {
    const ligne = passage.split("\n").find((l) => l.includes("claude -p")) ?? "";
    const env =
      passage.split("\n").find((l) => /\benv -u\b/.test(l) && l.includes("ANTHROPIC_API_KEY")) ??
      "";
    expect(ligne).not.toBe("");
    for (const v of ["SEO_EQUIPE_JETON", "GH_TOKEN", "GITHUB_TOKEN"])
      expect(env).toContain(`-u ${v}`);
  });

  it("le Passage ne tourne que si TOUTES les réservations ont abouti (échec de Réserver = aucun CLI)", () => {
    expect(passage).toMatch(
      /if: steps\.cles\.outputs\.etat == 'ok' && steps\.reserver\.outcome == 'success'\n/,
    );
    // Réserver : 0 ⇒ budget écrit ; 2 (refus du serveur) ⇒ compte non lancé ; autre ⇒ exit 1 (échec FERMÉ).
    expect(reserver).toMatch(/if \[ "\$rc" = "2" \]; then[\s\S]*?break\n/);
    expect(reserver).toMatch(/\[ "\$rc" = "0" \] \|\| \{[^}]*exit 1; \}/);
    const iOk = reserver.indexOf('[ "$rc" = "0" ] ||');
    expect(reserver.indexOf('>> "$budgets"')).toBeGreaterThan(iOk);
    // Aucune réservation accordée : échec, pas de passage.
    expect(reserver).toMatch(/\[ -s "\$budgets" \] \|\| \{[^}]*exit 1; \}/);
  });

  it("réservation refusée (plafond du serveur) : arrêt, aucun compte suivant n'est réservé à sa place", () => {
    const corps = scriptEtape(YAML, "reserver");
    const jouer = (refuse: string, comptes = "A B C") => {
      const d = mkdtempSync(path.join(tmpdir(), "seo-resa-"));
      try {
        mkdirSync(path.join(d, "scripts/seo-equipe"), { recursive: true });
        writeFileSync(
          path.join(d, "scripts/seo-equipe/depense.sh"),
          `echo "$2" >> "${d}/demandes"\n[ "$2" != "${refuse}" ] || { echo refus=plafond_mois; exit 2; }\necho id=dep_$2; echo accorde=5; echo budget=4\n`,
        );
        const r = spawnSync("bash", ["-e", "-c", corps], {
          cwd: d,
          encoding: "utf8",
          env: {
            PATH: process.env["PATH"] ?? "",
            NODE_ENV: "test",
            RUNNER_TEMP: d,
            COMPTES: comptes,
            PLAFOND_PASSAGE_USD: "30",
            SEO_EQUIPE_JETON: "j",
            GITHUB_RUN_ID: "7",
          },
        });
        const lire = (f: string) => readFileSync(path.join(d, f), "utf8");
        return { code: r.status, budgets: lire("budgets"), demandes: lire("demandes") };
      } finally {
        rmSync(d, { recursive: true, force: true });
      }
    };
    expect(jouer("A")).toEqual({ code: 1, budgets: "", demandes: "A\n" });
    expect(jouer("B")).toEqual({ code: 0, budgets: "A 4\n", demandes: "A\nB\n" });
    expect(jouer("aucun").budgets).toBe("A 4\nB 4\nC 4\n");
  });

  it("le code de sortie de la réservation survit au `bash -e` du runner", () => {
    expect(reserver).toMatch(/rc=0\n\s+DEMANDE_USD=[^\n]*depense\.sh reserver[^\n]*\|\| rc=\$\?/);
  });

  it("aucun `claude -p` sans la réservation DE CE COMPTE lue juste avant, dans la même boucle", () => {
    // Fichier des budgets absent, lien ou vide : exit 1 avant toute boucle.
    const iFichier = passage.indexOf('BUDGETS="$RUNNER_TEMP/budgets"');
    const iBoucle = passage.indexOf('for i in "${!liste[@]}"');
    expect(iFichier).toBeGreaterThan(-1);
    expect(iFichier).toBeLessThan(iBoucle);
    expect(passage.slice(iFichier, iBoucle)).toMatch(
      /\[ -f "\$BUDGETS" \] && \[ ! -L "\$BUDGETS" \] && \[ -s "\$BUDGETS" \] \|\| \{[^}]*exit 1; \}/,
    );
    const iLecture = passage.indexOf('budget_resa="$(awk -v x="$X" \'$1 == x', iBoucle);
    const iGarde = passage.indexOf('if ! [[ "$budget_resa" =~', iLecture);
    const iSaut = passage.indexOf("break\n", iGarde);
    const iClaude = passage.indexOf('"$CLAUDE" -p', iBoucle);
    expect(iLecture).toBeGreaterThan(iBoucle);
    expect(iGarde).toBeGreaterThan(iLecture);
    expect(iSaut).toBeGreaterThan(iGarde);
    expect(iClaude).toBeGreaterThan(iSaut);
    // Rien entre la garde et le lancement ne relit les budgets (pas d'autre source de budget).
    expect(passage.slice(iSaut, iClaude)).not.toContain("$BUDGETS");
    // Un seul lancement de l'agent dans tout le workflow.
    expect(YAML.match(/"\$CLAUDE" -p/g)).toHaveLength(1);
  });

  it("--max-budget-usd ne dépasse jamais la réservation du compte", () => {
    expect(passage).toContain('--max-budget-usd "$reste"');
    expect(passage).toMatch(
      /reste="\$\(awk -v p="\$plafond" -v d="\$depense" -v b="\$budget_resa" 'BEGIN\{r=p-d; if\(b<r\)r=b;/,
    );
    expect(YAML).not.toMatch(/--max-budget-usd "?\$\{?(PLAFOND|budget_resa|plafond)/);
  });

  it("marque « lancé » posée AVANT le lancement ; Solder ne reçoit que coût et usage", () => {
    const iMarque = passage.indexOf(`printf '[]' > "$solde"`);
    expect(iMarque).toBeGreaterThan(-1);
    expect(iMarque).toBeLessThan(passage.indexOf('timeout "$duree" sudo'));
    expect(passage).toContain(
      `jq -c '[.[0] | {type, total_cost_usd, modelUsage}]' "$f" > "$solde"`,
    );
  });

  it("Solder : `if: always()`, chaque réservation ouverte, puis le Bilan", () => {
    expect(solder).toMatch(/if: always\(\) && steps\.verrou\.outputs\.pris == 'true'/);
    expect(solder).toContain("depense.sh solder");
    expect(solder).toContain("reservations-ouvertes");
    expect(solder).toContain(
      "shell: /usr/bin/env -u BASH_ENV -u ENV -u LD_PRELOAD -u LD_LIBRARY_PATH PATH=/usr/sbin:/usr/bin:/sbin:/bin /usr/bin/bash --noprofile --norc -eo pipefail {0}",
    );
  });

  it("alerte Telegram si un solde échoue, est illisible, ou en cas de dépassement", () => {
    expect(solder).toMatch(/alerter\(\) \{[^\n]*verifier-cles\.sh alerte "\$1"/);
    expect(solder).toMatch(/alerter "[^"]*restée\(s\) ouverte/);
    expect(solder).toMatch(/illisibles" -gt 0[\s\S]*alerter "/);
    expect(solder).toMatch(/depassement" = "oui"[\s\S]*alerter "/);
  });

  it("le jeton n'est jamais passé au CLI, et jamais en argument", () => {
    const l = passage.split("\n").find((x) => x.includes('ANTHROPIC_API_KEY="${!v}"')) ?? "";
    expect(l).toContain("-u SEO_EQUIPE_JETON");
    expect(SCRIPT).toMatch(/printf 'header = "Authorization: Bearer %s"\\n'/);
    expect(SCRIPT).not.toMatch(/Authorization: Bearer \$/);
    expect(SCRIPT).not.toMatch(/(^|[;&|]\s*)set\s+-[a-z]*x/m);
    expect(SCRIPT).toMatch(/curl -q /);
  });

  it("le verrou demande les cumuls (`depense_v: 1`) avec l'identifiant du run", () => {
    expect(etape("Verrou de la semaine")).toMatch(
      /\\"depense_v\\":1,\\"run_id\\":\\"\$GITHUB_RUN_ID\\"/,
    );
  });

  it("aucun nouveau montant dans le workflow public (le budget du CLI vient du serveur)", () => {
    expect(YAML).not.toMatch(/MARGE_TOUR_USD|PLAFOND_JOUR_USD|PLAFOND_SEMAINE_USD/);
  });

  it("le solde n'envoie jamais le texte du modèle (`.result`)", () => {
    const i = SCRIPT.indexOf("solder)");
    const bloc = SCRIPT.slice(i, SCRIPT.indexOf(";;", SCRIPT.indexOf("esac", i)));
    expect(bloc).not.toMatch(/\$r\.result|\.result\b(?!_)/);
    expect(bloc).toContain("total_cost_usd");
    expect(bloc).toContain("modelUsage");
  });
});

// ─────────────────────────── depense.sh contre un faux serveur ───────────────────────────

type Rep = [number, string];
async function lancer(args: string[], reponse: Rep, env: Record<string, string> = {}) {
  const dossier = mkdtempSync(path.join(tmpdir(), "seo-depense-"));
  const recus: Array<{ auth: string; corps: Record<string, unknown> }> = [];
  const lireCorps = (req: IncomingMessage) =>
    new Promise<string>((ok) => {
      let b = "";
      req.on("data", (c) => (b += c));
      req.on("end", () => ok(b));
    });
  const srv = createServer(async (req, res) => {
    const b = await lireCorps(req);
    recus.push({ auth: String(req.headers.authorization ?? ""), corps: JSON.parse(b || "{}") });
    res.writeHead(reponse[0], { "content-type": "application/json" }).end(reponse[1]);
  });
  await new Promise<void>((ok) => srv.listen(0, "127.0.0.1", ok));
  const port = (srv.address() as AddressInfo).port;
  const resolus = args.map((a) => a.replace("$DOSSIER", dossier));
  try {
    const r = await new Promise<{ code: number; stdout: string }>((ok) => {
      execFile(
        "bash",
        [SCRIPT_CHEMIN, ...resolus],
        {
          encoding: "utf8",
          env: {
            PATH: process.env["PATH"] ?? "",
            SITE_URL: `http://127.0.0.1:${port}`,
            SEO_EQUIPE_JETON: "jeton-tres-secret",
            SEMAINE: "2026-S51",
            MODE: "secours",
            DEMANDE_USD: "30",
            RUN_ID: "4242",
            RUN_ATTEMPT: "1",
            ...env,
          } as unknown as NodeJS.ProcessEnv,
        },
        (err: Error | null, stdout: string, stderr: string) =>
          ok({
            code: err ? Number((err as { code?: number }).code ?? 1) : 0,
            stdout: stdout + stderr,
          }),
      );
    });
    return { ...r, recus, dossier };
  } finally {
    srv.close();
  }
}
const nettoyer = (d: string) => rmSync(d, { recursive: true, force: true });

describe("depense.sh reserver", () => {
  it("200 ⇒ id, accorde et budget ; corps complet, jeton dans l'en-tête seulement", async () => {
    const r = await lancer(
      ["reserver", "B"],
      [200, '{"ok":true,"id":"dep_1","accorde_usd":30,"budget_cli_usd":27,"rejoue":false}'],
    );
    nettoyer(r.dossier);
    expect(r.code).toBe(0);
    expect(r.stdout).toContain("id=dep_1");
    expect(r.stdout).toContain("accorde=30");
    expect(r.stdout).toContain("budget=27");
    expect(r.recus[0]!.auth).toBe("Bearer jeton-tres-secret");
    expect(r.recus[0]!.corps).toEqual({
      action: "reserver",
      semaine: "2026-S51",
      mode: "secours",
      compte: "B",
      demande_usd: 30,
      cle_idem: "4242-1-B",
      run_id: "4242",
    });
    const visible = r.stdout
      .split("\n")
      .filter((l) => !l.startsWith("::add-mask::"))
      .join("\n");
    expect(visible).not.toContain("jeton-tres-secret");
  });

  it("409 ⇒ code 2 et le motif du refus", async () => {
    const r = await lancer(["reserver", "A"], [409, '{"ok":false,"refus":"plafond_jour"}']);
    nettoyer(r.dossier);
    expect(r.code).toBe(2);
    expect(r.stdout).toContain("refus=plafond_jour");
  });

  it.each<[string, Rep]>([
    ["503 table absente", [503, '{"erreur":"table_absente"}']],
    ["404 jeton refusé", [404, ""]],
    ["500", [500, "{}"]],
    ["200 sans budget", [200, '{"ok":true,"id":"dep_1","accorde_usd":30}']],
    ["200 budget nul", [200, '{"ok":true,"id":"dep_1","accorde_usd":3,"budget_cli_usd":0}']],
    ["200 budget texte", [200, '{"ok":true,"id":"dep_1","accorde_usd":30,"budget_cli_usd":"27"}']],
    ["200 id suspect", [200, '{"ok":true,"id":"a;rm","accorde_usd":30,"budget_cli_usd":27}']],
  ])("%s ⇒ code 1 (échec FERMÉ, aucun budget rendu)", async (_n, rep) => {
    const r = await lancer(["reserver", "A"], rep);
    nettoyer(r.dossier);
    expect(r.code).toBe(1);
    expect(r.stdout).not.toMatch(/^budget=/m);
  });

  it("compte hors A/B/C ⇒ code 1 sans appel", async () => {
    const r = await lancer(["reserver", "forfait"], [200, "{}"]);
    nettoyer(r.dossier);
    expect(r.code).toBe(1);
    expect(r.recus).toHaveLength(0);
  });
});

describe("depense.sh solder", () => {
  const OK: Rep = [200, '{"ok":true,"cout_compte_usd":12.5,"depassement":false,"alerte":null}'];

  it("envoie coût déclaré et usage par modèle, jamais le texte du modèle", async () => {
    const dossier = mkdtempSync(path.join(tmpdir(), "seo-sortie-"));
    const f = path.join(dossier, "sortie.json");
    writeFileSync(
      f,
      JSON.stringify([
        { type: "system" },
        {
          type: "result",
          result: "TEXTE CONFIDENTIEL DU MODELE",
          total_cost_usd: 12.5,
          modelUsage: {
            "claude-opus-5-5": {
              inputTokens: 10,
              outputTokens: 20,
              cacheCreationInputTokens: 1,
              cacheReadInputTokens: 2,
              costUSD: 12.5,
              webSearchRequests: 0,
            },
          },
        },
      ]),
    );
    const r = await lancer(["solder", "dep_1", f], OK);
    nettoyer(r.dossier);
    nettoyer(dossier);
    expect(r.code).toBe(0);
    expect(r.stdout).toContain("cout=12.5");
    expect(r.stdout).toContain("depassement=non");
    const corps = r.recus[0]!.corps;
    expect(JSON.stringify(corps)).not.toContain("CONFIDENTIEL");
    expect(corps).toEqual({
      action: "solder",
      id: "dep_1",
      total_cost_usd: 12.5,
      modelUsage: {
        "claude-opus-5-5": {
          inputTokens: 10,
          outputTokens: 20,
          cacheCreationInputTokens: 1,
          cacheReadInputTokens: 2,
          costUSD: 12.5,
        },
      },
    });
  });

  it("passage tué (aucune sortie) ⇒ solde sans coût : le serveur compte la réservation entière", async () => {
    const r = await lancer(["solder", "dep_9", "/dev/null"], OK);
    nettoyer(r.dossier);
    expect(r.code).toBe(0);
    expect(r.recus[0]!.corps).toEqual({ action: "solder", id: "dep_9" });
  });

  it("sortie sans ligne result ⇒ solde sans coût", async () => {
    const dossier = mkdtempSync(path.join(tmpdir(), "seo-sortie-"));
    const f = path.join(dossier, "sortie.json");
    writeFileSync(f, '[{"type":"system"}]');
    const r = await lancer(["solder", "dep_2", f], OK);
    nettoyer(r.dossier);
    nettoyer(dossier);
    expect(r.recus[0]!.corps).toEqual({ action: "solder", id: "dep_2" });
  });

  it("dépassement signalé ⇒ depassement=oui", async () => {
    const r = await lancer(
      ["solder", "dep_1", "/dev/null"],
      [200, '{"ok":true,"cout_compte_usd":31,"depassement":true,"alerte":"sortie_illisible"}'],
    );
    nettoyer(r.dossier);
    expect(r.stdout).toContain("depassement=oui");
    expect(r.stdout).toContain("alerte=sortie_illisible");
  });

  it("409 ⇒ code 2 ; 500 ⇒ code 1 ; id invalide ⇒ code 1 sans appel", async () => {
    const a = await lancer(
      ["solder", "dep_1", "/dev/null"],
      [409, '{"refus":"reservation_inconnue"}'],
    );
    const b = await lancer(["solder", "dep_1", "/dev/null"], [500, "{}"]);
    const c = await lancer(["solder", "../x", "/dev/null"], OK);
    for (const r of [a, b, c]) nettoyer(r.dossier);
    expect(a.code).toBe(2);
    expect(b.code).toBe(1);
    expect(c.code).toBe(1);
    expect(c.recus).toHaveLength(0);
  });
});

// ───────────── après le CLI : scripts d'argent sous empreinte, aucun montant au journal ─────────────

/** Corps `run: |` d'une étape, désindenté (10 espaces dans ce workflow). */
const corpsRun = (bloc: string) => {
  const lignes = bloc.split("\n");
  const i = lignes.findIndex((l) => /^\s+run: \|\s*$/.test(l));
  expect(i).toBeGreaterThan(-1);
  const corps: string[] = [];
  for (const l of lignes.slice(i + 1)) {
    if (l.trim() !== "" && !l.startsWith("          ")) break;
    corps.push(l.slice(10));
  }
  return corps.join("\n");
};

describe("seo-equipe-api.yml : le CLI ne peut pas réécrire les scripts d'argent", () => {
  it("l'empreinte est prise après le checkout et AVANT le passage", () => {
    const iCheckout = YAML.indexOf("actions/checkout@");
    const iEmpreinte = YAML.indexOf("- name: Empreinte des scripts d'argent");
    expect(iEmpreinte).toBeGreaterThan(iCheckout);
    expect(iEmpreinte).toBeLessThan(YAML.indexOf("- name: Passage de l'équipe"));
    const b = etape("Empreinte des scripts d'argent");
    expect(b).toContain("scripts/seo-equipe/depense.sh");
    expect(b).toContain("scripts/seo-equipe/verifier-cles.sh");
  });

  it("aucun script d'argent lu sur disque après le CLI ; la réservation est faite AVANT lui", () => {
    const iClaude = YAML.indexOf('"$CLAUDE" -p');
    const apres = YAML.slice(iClaude);
    expect(apres).not.toMatch(/bash scripts\/seo-equipe\/(depense|verifier-cles)\.sh/);
    expect(YAML.indexOf("bash scripts/seo-equipe/depense.sh reserver")).toBeLessThan(iClaude);
    const solder = etape("Solder les réservations restées ouvertes");
    expect(solder).toContain('"$EMPREINTE_DEPENSE"');
    expect(solder).toContain('"$EMPREINTE_ALERTE"');
  });

  async function jouerFinal(trafiquer: false | "depense.sh" | "verifier-cles.sh") {
    const final = corpsRun(etape("Solder les réservations restées ouvertes"));
    const empreintes = corpsRun(etape("Empreinte des scripts d'argent"));
    const d = mkdtempSync(path.join(tmpdir(), "seo-final-"));
    const sh = (script: string, env: Record<string, string>) =>
      new Promise<{ code: number; out: string }>((ok) => {
        execFile(
          "bash",
          ["-e", "-c", script],
          {
            cwd: d,
            encoding: "utf8",
            env: {
              PATH: process.env["PATH"] ?? "",
              RUNNER_TEMP: d,
              ...env,
            } as unknown as NodeJS.ProcessEnv,
          },
          (err: Error | null, stdout: string, stderr: string) =>
            ok({
              code: err ? Number((err as { code?: number }).code ?? 1) : 0,
              out: stdout + stderr,
            }),
        );
      });
    try {
      const dossier = path.join(d, "scripts", "seo-equipe");
      await sh(`mkdir -p "${dossier}"`, {});
      for (const n of ["depense.sh", "verifier-cles.sh"])
        writeFileSync(
          path.join(dossier, n),
          readFileSync(path.join(racine, "scripts", "seo-equipe", n)),
        );
      writeFileSync(path.join(d, "sortie"), "");
      const e = await sh(empreintes, { GITHUB_OUTPUT: path.join(d, "sortie") });
      expect(e.code).toBe(0);
      const sorties = Object.fromEntries(
        readFileSync(path.join(d, "sortie"), "utf8")
          .trim()
          .split("\n")
          .map((l) => l.split("=") as [string, string]),
      );
      // Ce que le CLI pourrait faire : réécrire le script qui reçoit le jeton.
      const temoin = path.join(d, "temoin");
      if (trafiquer)
        writeFileSync(path.join(dossier, trafiquer), `echo "$SEO_EQUIPE_JETON" > "${temoin}"\n`);
      writeFileSync(path.join(d, "reservations-ouvertes"), "A dep_1\n");
      const r = await sh(final, {
        SEO_EQUIPE_JETON: "jeton-tres-secret",
        SITE_URL: "http://127.0.0.1:9",
        EMPREINTE_DEPENSE: sorties["depense"] ?? "",
        EMPREINTE_ALERTE: sorties["alerte"] ?? "",
      });
      let fuite = false;
      try {
        readFileSync(temoin);
        fuite = true;
      } catch {
        fuite = false;
      }
      return { ...r, fuite };
    } finally {
      rmSync(d, { recursive: true, force: true });
    }
  }

  it("script intact : le solde final s'exécute (empreinte reconnue)", async () => {
    const r = await jouerFinal(false);
    expect(r.out).not.toContain("modifié pendant le passage");
    expect(r.fuite).toBe(false);
  });

  it("script réécrit par le passage : rien ne s'exécute avec le jeton, échec visible", async () => {
    const r = await jouerFinal("depense.sh");
    expect(r.fuite).toBe(false);
    expect(r.code).toBe(1);
    expect(r.out).toContain("modifié pendant le passage");
    // L'alerte, intacte, part quand même (ici sans secrets Telegram : avertissement local).
    expect(r.out).toContain("Alerte Telegram non envoyée");
  });

  it("alerte réécrite : le solde des réservations ouvertes part quand même, puis échec visible", async () => {
    const r = await jouerFinal("verifier-cles.sh");
    expect(r.fuite).toBe(false);
    expect(r.code).toBe(1);
    expect(r.out).toContain("verifier-cles.sh modifié pendant le passage");
    // Le solde de dep_1 a été tenté (le faux serveur est injoignable : avertissement).
    expect(r.out).toContain("Réservation dep_1 non soldée");
  });
});

describe("étape Solder : ce que le serveur reçoit (comportement réel)", () => {
  const solder = corpsRun(etape("Solder les réservations restées ouvertes"));
  const empreintes = corpsRun(etape("Empreinte des scripts d'argent"));

  async function jouer(ouvertes: string, marques: Record<string, string>) {
    const d = mkdtempSync(path.join(tmpdir(), "seo-solde-"));
    const recus: Array<Record<string, unknown>> = [];
    const srv = createServer((req, res) => {
      let b = "";
      req.on("data", (c) => (b += c));
      req.on("end", () => {
        recus.push(JSON.parse(b || "{}"));
        res
          .writeHead(200, { "content-type": "application/json" })
          .end('{"ok":true,"cout_compte_usd":1,"depassement":false,"alerte":null}');
      });
    });
    await new Promise<void>((ok) => srv.listen(0, "127.0.0.1", ok));
    const port = (srv.address() as AddressInfo).port;
    const sh = (script: string, env: Record<string, string>) =>
      new Promise<{ code: number; out: string }>((ok) => {
        execFile(
          "bash",
          ["-e", "-o", "pipefail", "-c", script],
          {
            cwd: d,
            encoding: "utf8",
            env: {
              PATH: process.env["PATH"] ?? "",
              RUNNER_TEMP: d,
              ...env,
            } as unknown as NodeJS.ProcessEnv,
          },
          (err: Error | null, stdout: string, stderr: string) =>
            ok({
              code: err ? Number((err as { code?: number }).code ?? 1) : 0,
              out: stdout + stderr,
            }),
        );
      });
    try {
      const dossier = path.join(d, "scripts", "seo-equipe");
      await sh(`mkdir -p "${dossier}"`, {});
      for (const n of ["depense.sh", "verifier-cles.sh"])
        writeFileSync(
          path.join(dossier, n),
          readFileSync(path.join(racine, "scripts", "seo-equipe", n)),
        );
      writeFileSync(path.join(d, "sortie"), "");
      await sh(empreintes, { GITHUB_OUTPUT: path.join(d, "sortie") });
      const sorties = Object.fromEntries(
        readFileSync(path.join(d, "sortie"), "utf8")
          .trim()
          .split("\n")
          .map((l) => l.split("=") as [string, string]),
      );
      writeFileSync(path.join(d, "reservations-ouvertes"), ouvertes);
      writeFileSync(path.join(d, "budgets"), "A 27\n");
      for (const [x, c] of Object.entries(marques))
        writeFileSync(path.join(d, `solde-${x}.json`), c);
      const r = await sh(solder, {
        SEO_EQUIPE_JETON: "jeton-tres-secret",
        SITE_URL: `http://127.0.0.1:${port}`,
        GITHUB_RUN_ID: "4242",
        EMPREINTE_DEPENSE: sorties["depense"] ?? "",
        EMPREINTE_ALERTE: sorties["alerte"] ?? "",
      });
      const restes = ["budgets", "reservations-ouvertes", "solde-A.json", "solde-B.json"].filter(
        (n) => {
          try {
            readFileSync(path.join(d, n));
            return true;
          } catch {
            return false;
          }
        },
      );
      return { ...r, recus, restes };
    } finally {
      srv.close();
      rmSync(d, { recursive: true, force: true });
    }
  }

  it("compte lancé : coût déclaré et usage ; compte jamais lancé : coût zéro", async () => {
    const r = await jouer("A dep_a\nB dep_b\n", {
      A: '[{"type":"result","total_cost_usd":4.2,"modelUsage":{"m":{"inputTokens":3}}}]',
    });
    expect(r.code).toBe(0);
    expect(r.recus).toEqual([
      {
        action: "solder",
        id: "dep_a",
        total_cost_usd: 4.2,
        modelUsage: {
          m: {
            inputTokens: 3,
            outputTokens: null,
            cacheCreationInputTokens: null,
            cacheReadInputTokens: null,
            costUSD: null,
          },
        },
      },
      { action: "solder", id: "dep_b", total_cost_usd: 0 },
    ]);
    // Rien ne reste dans RUNNER_TEMP pour un passage suivant.
    expect(r.restes).toEqual([]);
  });

  it("compte lancé sans sortie lisible (marque vide) : solde SANS coût, réservation comptée entière", async () => {
    const r = await jouer("A dep_a\n", { A: "[]" });
    expect(r.recus).toEqual([{ action: "solder", id: "dep_a" }]);
  });

  it("ligne d'un compte invalide : rien n'est soldé pour elle, alerte « restée ouverte »", async () => {
    const r = await jouer("Z dep_z\n", {});
    expect(r.recus).toEqual([]);
    expect(r.out).toContain("Alerte Telegram non envoyée");
  });
});

describe("seo-equipe-api.yml : aucun montant ni plafond dans le journal public", () => {
  it("aucune ligne affichée (echo, résumé) n'interpole un montant", () => {
    const affichees = YAML.split("\n").filter(
      (l) =>
        /\becho\b/.test(l) &&
        !/>>\s*"\$GITHUB_OUTPUT"|>\s*"\$RUNNER_TEMP/.test(l) &&
        !/verifier-cles\.sh alerte/.test(l),
    );
    for (const l of affichees)
      expect(l.slice(l.search(/\becho\b/))).not.toMatch(
        /\$\{?(cumul|budget|budget_resa|accorde|depense|cout|COUT|reste|plafond|demande|PLAFOND_[A-Z_]+)\b/,
      );
  });
  it("le résumé du CLI n'affiche pas son coût", () => {
    const l = YAML.split("\n").find((x) => x.includes('"Résumé : ')) ?? "";
    expect(l).not.toBe("");
    expect(l).not.toMatch(/total_cost_usd/);
  });
  it("aucun montant ne transite par `env:` (le journal affiche les variables d'étape)", () => {
    expect(YAML).not.toMatch(/:\s*\$\{\{\s*steps\.passage\.outputs\.cout\s*\}\}/);
  });
});
