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
}

function jouer({
  success,
  nature = "site",
  site = { code: "200", corps: '{"ok":true,"livree":true}' },
  telegram = true,
  env = {},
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
    etat: existsSync(etat) ? readFileSync(etat, "utf8").trim() : null,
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

describe("le workflow passe par ce script et garde la mémoire de la panne", () => {
  const job = (nom: string) => {
    const debut = WORKFLOW.indexOf(`\n  ${nom}:\n`);
    const reste = WORKFLOW.slice(debut + 1);
    const fin = reste.slice(1).search(/\n  [a-z_]+:\n/);
    return fin < 0 ? reste : reste.slice(0, fin + 1);
  };
  for (const nom of ["precheck", "deploy", "notify"]) {
    it(`${nom} : script, état relu puis gardé, secrets Telegram existants`, () => {
      const j = job(nom);
      expect(j).toContain("bash scripts/ci/alerte-deploiement.sh");
      expect(j).toContain("actions/cache/restore@v4");
      expect(j).toContain("actions/cache/save@v4");
      expect(j).toContain("secrets.TELEGRAM_BOT_TOKEN");
      expect(j).toContain("key: deploy-panne-${{ github.run_id }}-${{ github.run_attempt }}");
    });
  }
});
