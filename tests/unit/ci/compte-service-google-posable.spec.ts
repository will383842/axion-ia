// P-gsc-10 : la clé du compte de service Google se pose par `coolify-poser-variable.yml` (site ET
// worker), et se contrôle à blanc par un workflow manuel en lecture seule. Dépôt PUBLIC : ni la clé,
// ni sa longueur, ni l'adresse du compte ne doivent sortir dans un journal.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const poser = readFileSync(".github/workflows/coolify-poser-variable.yml", "utf8");
const controle = readFileSync(".github/workflows/google-compte-service-controle.yml", "utf8");

function etape(nom: string): string {
  const debut = poser.indexOf(`- name: ${nom}`);
  expect(debut, nom).toBeGreaterThan(-1);
  const fin = poser.indexOf("\n      - name:", debut + 1);
  return poser.slice(debut, fin === -1 ? undefined : fin);
}
/** Lignes shell qui lisent, nettoient et contrôlent la valeur, telles qu'écrites dans l'étape. */
function preparation(nom: string): string {
  const e = etape(nom);
  const debut = e.indexOf('valeur="${!CIBLE:-}"');
  const garde = e.indexOf('if [ "$CIBLE" = "GSC_SA_JSON" ]');
  const fin = e.indexOf("\n          fi\n", garde);
  expect(Math.min(debut, garde - debut, fin - garde), nom).toBeGreaterThan(0);
  return e.slice(debut, fin + "\n          fi\n".length);
}
const ETAPES = ["Poser la variable", "Poser sur le worker"];
const FICHIER = JSON.stringify({ type: "service_account", private_key: "SENTINELLE" }, null, 2);
const lancer = (nom: string, cle: string) =>
  spawnSync("bash", ["-euo", "pipefail", "-c", `${preparation(nom)}\nprintf '%s' "$valeur" >&3`], {
    env: { PATH: process.env["PATH"], CIBLE: "GSC_SA_JSON", GSC_SA_JSON: cle } as never,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe", "pipe"],
  });

describe("GSC_SA_JSON dans coolify-poser-variable.yml", () => {
  it("est dans la liste fermée une seule fois, posée sur le site et CRÉÉE sur le worker", () => {
    expect(poser.match(/^\s+- GSC_SA_JSON\r?$/gm)?.length).toBe(1);
    for (const e of ETAPES) expect(etape(e)).toContain("GSC_SA_JSON: ${{ secrets.GSC_SA_JSON }}");
    expect(etape("Poser sur le worker")).toMatch(/^ +GSC_SA_JSON\) methode=POST/m);
  });

  it.each(ETAPES)("%s : base64 d'une ligne posé tel quel, rien d'affiché", (nom) => {
    const b64 = Buffer.from(FICHIER).toString("base64");
    const r = lancer(nom, `${b64}\r\n`);
    expect(r.status).toBe(0);
    expect(String(r.output[3])).toBe(b64);
    expect(r.stdout + r.stderr).toBe("");
  });

  it.each(ETAPES)("%s : fichier brut (qui serait coupé) ou vide refusé, sans le montrer", (nom) => {
    for (const cle of [FICHIER, '{"SENTINELLE":1}', ""]) {
      const r = lancer(nom, cle);
      expect(r.status).not.toBe(0);
      expect(r.stdout + r.stderr).toContain("::error::");
      expect(r.stdout + r.stderr).not.toContain("SENTINELLE");
    }
  });

  it("ni la valeur ni sa longueur ne sont journalisées", () => {
    expect(etape("Poser la variable")).toMatch(/echo "[^"\n]*rien n'est affiché/);
    expect(poser).not.toContain("${#valeur}");
  });
});

describe("contrôle à blanc", () => {
  it("manuel seulement, dépôt en lecture, aucun accès à Coolify ni installation de paquets", () => {
    expect(controle).toMatch(/^on:\n {2}workflow_dispatch:\n/m);
    expect(controle).not.toMatch(/schedule:|pull_request|push:/);
    expect(controle).toMatch(/permissions:\n {2}contents: read/);
    expect(controle).not.toMatch(/COOLIFY|pnpm|npm |npx/);
  });

  it("le script démarre sans dépendance et dit la cause sans rien montrer", () => {
    const r = spawnSync(
      process.execPath,
      ["--experimental-strip-types", "scripts/seo/controle-compte-service.mjs"],
      {
        env: {
          PATH: process.env["PATH"],
          GSC_SA_JSON: "{SENTINELLE",
          GSC_PROPERTY_URL: "sc-domain:x.test",
        } as never,
        encoding: "utf8",
      },
    );
    expect(r.status).toBe(1);
    expect(r.stdout).toContain("NON");
    expect(r.stdout).toContain("Compte de service");
    expect(r.stdout + r.stderr).not.toContain("SENTINELLE");
  });
});
