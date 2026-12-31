/**
 * Alerte « Échec déploiement » : une seule par panne (au premier échec depuis le dernier succès),
 * une au retour, et un envoi direct de GitHub vers Telegram quand le site ne relaie pas.
 * Le VRAI script est joué avec un faux `curl` : aucun envoi réel.
 */
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

const SCRIPT = join(process.cwd(), "scripts/ci/alerte-deploiement.sh");
const WORKFLOW = readFileSync(".github/workflows/deploy-coolify.yml", "utf8");

let dossier = "";
beforeEach(() => {
  dossier = mkdtempSync(join(tmpdir(), "alerte-"));
});
afterEach(() => rmSync(dossier, { recursive: true, force: true }));

interface Cas {
  readonly success: boolean;
  readonly nature?: "site" | "worker";
  /** Réponse du site : code HTTP et corps. `000` = injoignable. */
  readonly site?: { code: string; corps?: string };
  readonly telegram?: boolean;
  readonly env?: Record<string, string>;
  /** Numéro du passage GitHub : plus grand = plus récent. */
  readonly run?: number;
}

function jouer({
  success,
  nature = "site",
  site = { code: "200", corps: '{"ok":true,"livree":true}' },
  telegram = true,
  env = {},
  run = 100,
}: Cas) {
  const faux = join(dossier, "curl");
  writeFileSync(
    faux,
    `#!/bin/bash
sortie=/dev/null; corps=""; url=""
while [ $# -gt 0 ]; do
  case "$1" in
    -o) sortie="$2"; shift ;;
    --data) corps="$2"; shift ;;
    --data-urlencode) corps="$corps$2 "; shift ;;
    https://*) url="$1" ;;
  esac
  shift
done
printf '%s\\n' "$url" >> "${dossier}/appels"
printf '%s\\n' "$corps" >> "${dossier}/corps"
case "$url" in
  *api.telegram.org*) echo '{"ok":${telegram}}' ;;
  *) printf '%s' '${site.corps ?? ""}' > "$sortie"; printf '${site.code}'; [ "${site.code}" != "000" ] ;;
esac
`,
  );
  chmodSync(faux, 0o755);
  writeFileSync(join(dossier, "appels"), "");
  writeFileSync(join(dossier, "corps"), "");
  writeFileSync(join(dossier, "sortie"), "");
  const r = spawnSync("bash", [SCRIPT], {
    encoding: "utf8",
    env: {
      NODE_ENV: "test",
      PATH: `${dossier}:${process.env["PATH"]}`,
      PAYLOAD: JSON.stringify({ success, sha: "abc12345", subject: "sujet" }),
      NATURE: nature,
      ETAT_PANNE: join(dossier, "etat", "panne"),
      REVALIDATE_SECRET: "secret-factice",
      TELEGRAM_BOT_TOKEN: "jeton-factice",
      TELEGRAM_CHAT_ID: "1",
      GITHUB_OUTPUT: join(dossier, "sortie"),
      GITHUB_RUN_ID: String(run),
      ...env,
    },
  });
  const appels = readFileSync(join(dossier, "appels"), "utf8").trim().split("\n").filter(Boolean);
  const etat = join(dossier, "etat", "panne");
  return {
    code: r.status,
    journal: r.stdout + r.stderr,
    site: appels.filter((u) => u.includes("deploy-notify")).length,
    direct: appels.filter((u) => u.includes("api.telegram.org")).length,
    corps: readFileSync(join(dossier, "corps"), "utf8"),
    sortie: readFileSync(join(dossier, "sortie"), "utf8"),
    etat: existsSync(etat) ? readFileSync(etat, "utf8").trim().split(" ")[0]! : null,
    memoire: existsSync(etat) ? readFileSync(etat, "utf8").trim() : null,
  };
}

describe("une alerte par panne", () => {
  it("premier échec : alerte ; suivants : journal seulement ; retour : un message", () => {
    const premier = jouer({ success: false });
    expect([premier.code, premier.site, premier.direct, premier.etat]).toEqual([0, 1, 0, "site"]);
    expect(premier.corps).not.toContain('"silencieux":true');
    expect(premier.sortie).toContain("change=true");

    const second = jouer({ success: false });
    expect(second.corps).toContain('"silencieux":true');
    expect(second.direct).toBe(0);
    expect(second.sortie).toBe("");

    const retour = jouer({ success: true });
    expect(retour.corps).toContain("[retour après panne] sujet");
    expect(retour.etat).toBe("ok");

    const apres = jouer({ success: true });
    expect(apres.corps).not.toContain("retour après panne");
    expect(apres.sortie).toBe("");
  });

  it("une panne du worker après une panne du site est une autre panne", () => {
    jouer({ success: false });
    const w = jouer({ success: false, nature: "worker" });
    expect(w.corps).not.toContain('"silencieux":true');
    expect(w.etat).toBe("worker");
  });
});

describe("jamais perdue", () => {
  for (const [nom, site] of [
    ["site injoignable", { code: "000" }],
    ["site en erreur", { code: "502" }],
    ["site qui répond sans avoir pu envoyer", { code: "200", corps: '{"livree":false}' }],
  ] as const) {
    it(`${nom} : envoi direct vers Telegram`, () => {
      const r = jouer({ success: false, site });
      expect([r.direct, r.etat]).toEqual([1, "site"]);
      expect(r.corps).toContain("Échec déploiement");
      expect(r.journal).not.toContain("jeton-factice");
    });
  }

  it("aucune des deux voies : la panne n'est pas notée, le passage suivant réessaie", () => {
    const r = jouer({ success: false, site: { code: "000" }, telegram: false });
    expect([r.code, r.etat]).toEqual([0, null]);
    expect(jouer({ success: false }).corps).not.toContain('"silencieux":true');
  });

  it("retour non délivré : redit au succès suivant", () => {
    jouer({ success: false });
    jouer({ success: true, site: { code: "000" }, telegram: false });
    expect(jouer({ success: true }).corps).toContain("retour après panne");
  });

  it("un succès ordinaire n'emprunte jamais la voie directe", () => {
    expect(jouer({ success: true, site: { code: "000" } }).direct).toBe(0);
  });

  it("un passage qui n'a rien déployé ne referme pas la panne", () => {
    jouer({ success: false });
    const r = jouer({ success: true, env: { DEPLOIEMENT_REEL: "false" } });
    expect(r.etat).toBe("site");
    expect(r.corps).not.toContain("retour après panne");
  });
});

describe("seul un passage plus récent referme la panne", () => {
  it("un lot plus ancien qui finit après l'échec d'un plus récent ne referme rien", () => {
    jouer({ success: false, run: 12 });
    const ancien = jouer({ success: true, run: 11 });
    expect(ancien.corps).not.toContain("retour après panne");
    expect(ancien.etat).toBe("site");
    expect(jouer({ success: true, run: 13 }).corps).toContain("retour après panne");
  });

  it("un échec redit sans sonner repousse quand même le passage à battre", () => {
    jouer({ success: false, run: 10 });
    const redit = jouer({ success: false, run: 12 });
    expect(redit.corps).toContain('"silencieux":true');
    expect(redit.sortie).toContain("change=true");
    expect(jouer({ success: true, run: 11 }).etat).toBe("site");
  });

  it("un vieux lot qui échoue après un succès plus récent ne sonne pas", () => {
    jouer({ success: true, run: 12 });
    const ancien = jouer({ success: false, run: 11, site: { code: "000" } });
    expect(ancien.corps).toContain('"silencieux":true');
    expect([ancien.direct, ancien.memoire]).toEqual([0, "ok 12"]);
    // Un échec plus récent que le succès sonne.
    expect(jouer({ success: false, run: 13 }).corps).not.toContain('"silencieux":true');
  });

  it("un succès plus ancien ou sans mise en ligne ne déplace pas le repère", () => {
    jouer({ success: true, run: 12 });
    expect(jouer({ success: true, run: 11 }).memoire).toBe("ok 12");
    const sansEnvoi = jouer({ success: true, run: 14, env: { DEPLOIEMENT_REEL: "false" } });
    expect(sansEnvoi.memoire).toBe("ok 12");
  });

  it("la relance du passage en échec lui-même referme la panne", () => {
    jouer({ success: false, run: 12 });
    expect(jouer({ success: true, run: 12 }).etat).toBe("ok");
  });
});

describe("retour non délivré puis nouvelle panne", () => {
  it("la nouvelle panne sonne", () => {
    jouer({ success: false, run: 1 });
    jouer({ success: true, run: 2, site: { code: "000" }, telegram: false });
    const nouvelle = jouer({ success: false, run: 3 });
    expect(nouvelle.corps).not.toContain('"silencieux":true');
  });
});

/** Le bloc d'un job du workflow. */
function job(nom: string): string {
  const debut = WORKFLOW.indexOf(`\n  ${nom}:\n`);
  expect(debut, `job ${nom} absent`).toBeGreaterThan(0);
  const reste = WORKFLOW.slice(debut + 1);
  const fin = reste.slice(1).search(/\n  [a-z_]+:\n/);
  return fin < 0 ? reste : reste.slice(0, fin + 1);
}
/** Les étapes d'un job, une chaîne par étape. */
const etapes = (j: string): string[] => j.split(/\n      (?=- )/).slice(1);
const etapesDAlerte = (j: string): string[] =>
  etapes(j).filter((e) =>
    /alerte-deploiement|panne-deploiement|sparse-checkout: scripts\/ci/.test(e),
  );

describe("une alerte figée ou ratée ne retarde ni n'arrête une mise en ligne", () => {
  it("aucune étape d'alerte dans les jobs qui décident et mettent en ligne", () => {
    for (const nom of ["precheck", "build", "typecheck", "deploy", "deploy_worker"]) {
      expect(etapesDAlerte(job(nom)), nom).toEqual([]);
    }
  });

  it("aucun job de mise en ligne n'attend un job d'alerte", () => {
    for (const nom of ["build", "typecheck", "deploy", "deploy_worker", "relance", "warm"]) {
      const besoins = job(nom).match(/\n    needs: (.*)/)?.[1] ?? "";
      expect(besoins, nom).not.toMatch(/alerte_blocage|notify/);
    }
  });

  it("les jobs d'alerte sont hors des groupes de mise en ligne et ne changent pas le verdict", () => {
    for (const nom of ["alerte_blocage", "notify"]) {
      expect(job(nom), nom).toContain("continue-on-error: true");
      expect(job(nom), nom).not.toMatch(/^    concurrency:/m);
    }
    // Au-dessus de la somme des délais d'étapes (6 min) : ce sont eux qui coupent.
    expect(job("alerte_blocage")).toContain("\n    timeout-minutes: 8\n");
  });

  it("toute étape d'alerte a 1 ou 2 minutes ; les extraits de dépôt coupent un débit nul", () => {
    for (const nom of ["alerte_blocage", "notify"]) {
      const liste = etapesDAlerte(job(nom));
      expect(liste.length, nom).toBeGreaterThan(2);
      for (const e of liste) {
        expect(e, e).toMatch(/\n        timeout-minutes: [12]\n/);
        expect(e, e).toContain("continue-on-error: true");
      }
    }
    for (const nom of ["alerte_blocage", "notify"]) {
      const extrait = etapes(job(nom)).find((e) => e.includes("actions/checkout@"))!;
      expect(extrait).toMatch(/timeout-minutes: [123]\n/);
      expect(extrait).toContain("continue-on-error: true");
      expect(extrait).toContain("GIT_HTTP_LOW_SPEED_LIMIT");
      expect(extrait).toContain("GIT_HTTP_LOW_SPEED_TIME");
    }
  });

  it("precheck et deploy ne font que transmettre l'alerte en sortie de job", () => {
    expect(job("precheck")).toContain("alerte: ${{ steps.creneau.outputs.alerte }}");
    expect(job("deploy")).toContain("alerte: ${{ steps.garde.outputs.alerte }}");
    const j = job("alerte_blocage");
    expect(j).toContain("needs: [precheck, deploy]");
    expect(j).toContain("needs.precheck.outputs.alerte");
    expect(j).toContain("needs.deploy.outputs.alerte");
  });
});

describe("le workflow passe par ce script et garde la mémoire de la panne", () => {
  for (const nom of ["alerte_blocage", "notify"]) {
    it(`${nom} : script, état relu puis gardé, secrets Telegram existants`, () => {
      const j = job(nom);
      expect(j).toContain("bash scripts/ci/alerte-deploiement.sh");
      expect(j).toContain("actions/cache/restore@v4");
      expect(j).toContain("actions/cache/save@v4");
      expect(j).toContain("secrets.TELEGRAM_BOT_TOKEN");
      // Une clé par job : deux enregistrements sous la même clé, le second serait perdu.
      expect(j).toContain(
        "key: deploy-panne-${{ github.run_id }}-${{ github.run_attempt }}-${{ github.job }}",
      );
      // Extrait raté : le script est relu par l'API, l'alerte n'est pas perdue.
      expect(j).toContain("contents/scripts/ci/alerte-deploiement.sh");
    });
  }
});
