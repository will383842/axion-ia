/**
 * Drapeaux posables et lisibles (OPPOSITION_JETON_V2, APPORTEURS_DECLARATION_EMAILS_ENABLED,
 * APPORTEURS_LIEN_RESERVATION_ENABLED, CONTENU_STAT_AXION_ELARGI) et création unique du secret
 * OPPOSITION_JETON_SECRET. Les étapes `run:` sont EXÉCUTÉES sous bash, `curl` remplacé par un faux
 * qui tient l'état des variables d'environnement du site et du worker.
 */
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";

const POSER = ".github/workflows/coolify-drapeau.yml";
const LIRE = ".github/workflows/coolify-lire-drapeaux.yml";
const SECRET = ".github/workflows/coolify-poser-secret-jeton-opposition.yml";
const CLES = [
  "OPPOSITION_JETON_V2",
  "APPORTEURS_DECLARATION_EMAILS_ENABLED",
  "APPORTEURS_LIEN_RESERVATION_ENABLED",
  "CONTENU_STAT_AXION_ELARGI",
];
const CLE = "OPPOSITION_JETON_SECRET";

/** Le script `run: |` de l'étape `- name: <nom>` (indentation retirée). */
function script(chemin: string, nom: string): string {
  const lignes = readFileSync(chemin, "utf8").split("\n");
  const debut = lignes.findIndex((l) => l.trim() === `- name: ${nom}`);
  if (debut === -1) throw new Error(`étape introuvable : ${nom}`);
  let i = lignes.findIndex((l, k) => k > debut && /^\s+run: \|\s*$/.test(l));
  const indent = /^(\s*)/.exec(lignes[i + 1]!)![1]!.length;
  const corps: string[] = [];
  for (i += 1; i < lignes.length; i++) {
    const l = lignes[i]!;
    if (l.trim() !== "" && !l.startsWith(" ".repeat(indent))) break;
    corps.push(l.slice(indent));
  }
  return corps.join("\n");
}

type Env = { key: string; value: string; uuid: string; is_preview: boolean };
type Options = {
  site?: Env[] | string;
  worker?: Env[] | string;
  /** Code HTTP des POST (défaut 201) ; « 000 » : curl échoue (délai dépassé). */
  postSite?: string;
  postWorker?: string;
  /** La clé est créée même quand le POST ne répond ni 200 ni 201. */
  creeQuandMeme?: boolean;
  /** Les POST qui portent `is_buildtime` répondent 422. */
  refuseLesChamps?: boolean;
  /** Après le POST `apres`, le GET de `get` rend `corps` (« ECHEC » : curl échoue). */
  casse?: { apres: "site" | "worker"; get: "site" | "worker"; corps: string };
  /** Les GET échouent. */
  getEnEchec?: boolean;
};

const copie = (preview = false): Env => ({
  key: CLE,
  value: "SENTINELLE-SECRET",
  uuid: "u1",
  is_preview: preview,
});

function lancer(code: string, env: Record<string, string>, o: Options = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), "faux-coolify-"));
  for (const nom of ["site", "worker"] as const) {
    const v = o[nom] ?? [];
    writeFileSync(path.join(dir, `${nom}.json`), typeof v === "string" ? v : JSON.stringify(v));
  }
  writeFileSync(
    path.join(dir, "curl"),
    `#!/bin/bash
methode=GET; sortie=""; avec_code=""; url=""
echo "$*" >> "${dir}/arguments"
while [ $# -gt 0 ]; do
  case "$1" in
    -X) methode="$2"; shift ;;
    -o) sortie="$2"; shift ;;
    -w) avec_code=1; shift ;;
    -m|-H|-d|--data-binary|--data-urlencode) shift ;;
    http*) url="$1" ;;
  esac
  shift
done
case "$url" in *uuid-worker*) nom=worker ;; *) nom=site ;; esac
f="${dir}/$nom.json"
echo "$methode $nom" >> "${dir}/appels"
case "$methode" in
  GET) [ -n "\${FAUX_GET_ECHEC:-}" ] && exit 22
    if [ "\${FAUX_CASSE_GET:-}" = "$nom" ] && [ -e "${dir}/post-\$FAUX_CASSE_APRES" ]; then
      [ "$FAUX_CASSE_CORPS" = ECHEC ] && exit 22
      printf '%s' "$FAUX_CASSE_CORPS"; exit 0
    fi
    cat "$f" ;;
  POST)
    charge=$(cat)
    touch "${dir}/post-$nom"
    printf '%s\\n' "$charge" >> "${dir}/charges"
    if [ "$nom" = worker ]; then code=\${FAUX_POST_WORKER:-201}; else code=\${FAUX_POST_SITE:-201}; fi
    if [ -n "\${FAUX_422:-}" ] && [[ "$charge" == *is_buildtime* ]]; then printf 422; exit 0; fi
    if [ "$code" = 201 ] || [ -n "\${FAUX_CREE:-}" ]; then
      printf '%s' "$charge" | jq -c --slurpfile a "$f" '$a[0] + [. + {uuid: "nouveau"}]' > "$f.n" && mv "$f.n" "$f"
    fi
    [ "$code" = 000 ] && { printf 000; exit 28; }
    printf '%s' "$code" ;;
  DELETE) jq -c --arg u "\${url##*/}" 'map(select(.uuid != $u))' "$f" > "$f.n" && mv "$f.n" "$f"; printf 200 ;;
  PATCH) printf 200 ;;
esac
`,
  );
  chmodSync(path.join(dir, "curl"), 0o755);
  const evenement = path.join(dir, "event.json");
  const { VALEUR, ...reste } = env;
  writeFileSync(
    evenement,
    JSON.stringify({ inputs: VALEUR === undefined ? {} : { valeur: VALEUR } }),
  );
  const r = spawnSync("bash", ["-c", code], {
    env: {
      NODE_ENV: "test",
      PATH: `${dir}:${process.env.PATH}`,
      GITHUB_EVENT_PATH: evenement,
      COOLIFY_API_TOKEN: "jeton",
      COOLIFY_URL: "https://coolify.invalid",
      COOLIFY_APP_UUID: "uuid-site",
      COOLIFY_WORKER_APP_UUID: "uuid-worker",
      CONFIRMER_EXTINCTION: "false",
      ...(o.postSite ? { FAUX_POST_SITE: o.postSite } : {}),
      ...(o.postWorker ? { FAUX_POST_WORKER: o.postWorker } : {}),
      ...(o.creeQuandMeme ? { FAUX_CREE: "1" } : {}),
      ...(o.refuseLesChamps ? { FAUX_422: "1" } : {}),
      ...(o.casse
        ? {
            FAUX_CASSE_APRES: o.casse.apres,
            FAUX_CASSE_GET: o.casse.get,
            FAUX_CASSE_CORPS: o.casse.corps,
          }
        : {}),
      ...(o.getEnEchec ? { FAUX_GET_ECHEC: "1" } : {}),
      ...reste,
    },
    encoding: "utf8",
  });
  const lire = (nom: string) => JSON.parse(readFileSync(path.join(dir, nom), "utf8")) as Env[];
  const appels = existsSync(path.join(dir, "appels"))
    ? readFileSync(path.join(dir, "appels"), "utf8").trim().split("\n")
    : [];
  const texte = (nom: string) =>
    existsSync(path.join(dir, nom)) ? readFileSync(path.join(dir, nom), "utf8") : "";
  return { code: r.status, sortie: `${r.stdout}${r.stderr}`, lire, appels, texte };
}

const valider = (cle: string, valeur: string, cible: string) =>
  lancer(script(POSER, "Valider la valeur"), { CLE: cle, VALEUR: valeur, CIBLE: cible });

describe.each(CLES)("%s", (cle) => {
  it("est dans les options de pose et dans la liste de lecture", () => {
    expect(readFileSync(POSER, "utf8")).toMatch(new RegExp(`^\\s+- "${cle}"$`, "m"));
    expect(readFileSync(LIRE, "utf8")).toContain(`"${cle}"`);
  });
  it.each(["true", "false"])("accepte %s sur les-deux", (v) => {
    expect(valider(cle, v, "les-deux").code).toBe(0);
  });
  it.each(["site", "worker"])("refuse la cible %s", (cible) => {
    const r = valider(cle, "true", cible);
    expect(r.code).toBe(1);
    expect(r.sortie).toContain("les-deux");
  });
  it.each(["essai", "oui", ""])("refuse la valeur « %s »", (v) => {
    expect(valider(cle, v, "les-deux").code).toBe(1);
  });
});

describe("OPPOSITION_JETON_V2=true exige le secret sur le site ET le worker", () => {
  const ETAPE = "Exiger le secret avant d'allumer OPPOSITION_JETON_V2";
  const garde = (valeur: string, o: Options) => lancer(script(POSER, ETAPE), { VALEUR: valeur }, o);

  it("la garde précède l'écriture et ne vise que cette clé", () => {
    const texte = readFileSync(POSER, "utf8");
    const garde = texte.indexOf(`- name: ${ETAPE}`);
    expect(garde).toBeGreaterThan(0);
    expect(garde).toBeLessThan(texte.indexOf("- name: Écrire le drapeau"));
    expect(texte.slice(garde, garde + 200)).toContain("inputs.cle == 'OPPOSITION_JETON_V2'");
  });
  it("accepte quand le secret est des deux côtés, sans l'afficher", () => {
    const r = garde("true", { site: [copie()], worker: [copie()] });
    expect(r.code).toBe(0);
    expect(r.sortie).not.toContain("SENTINELLE");
    expect(r.appels).toEqual(["GET site", "GET worker"]);
  });
  it.each<[string, Options]>([
    ["absent des deux", {}],
    ["absent du site", { worker: [copie()] }],
    ["absent du worker", { site: [copie()] }],
    ["en preview seulement", { site: [copie()], worker: [copie(true)] }],
    ["lecture en échec", { site: [copie()], worker: [copie()], getEnEchec: true }],
    ["réponse illisible", { site: '{"message":"SENTINELLE-CORPS"}', worker: [copie()] }],
    ["réponse vide", { site: "", worker: [copie()] }],
  ])("refuse : %s", (_cas, o) => {
    const r = garde("true", o);
    expect(r.code).toBe(1);
    expect(r.sortie).toContain("Refus");
    expect(r.sortie).not.toContain("SENTINELLE");
  });
  it("false passe toujours, sans même lire", () => {
    const r = garde("false", { getEnEchec: true });
    expect(r.code).toBe(0);
    expect(r.appels).toEqual([]);
  });
});

describe("lecture : le secret ne s'affiche jamais", () => {
  it("présent (valeur non lisible) ou absent, même si la valeur ressemble à un booléen", () => {
    for (const value of ["SENTINELLE-SECRET", "true"]) {
      const r = lancer(script(LIRE, "Lire les drapeaux"), {}, { site: [{ ...copie(), value }] });
      expect(r.sortie).toContain(`${CLE} = présent (valeur non lisible)`);
      expect(r.sortie).toContain(`${CLE} = absent`);
      expect(r.sortie).not.toContain("SENTINELLE");
      expect(r.sortie).not.toContain(`${CLE} = true`);
    }
  });
});

describe("création unique du secret", () => {
  const poser = (o: Options = {}, confirmer = "POSER") =>
    lancer(script(SECRET, "Poser le secret (refus s'il existe déjà)"), { CONFIRMER: confirmer }, o);
  const valeurs = (r: ReturnType<typeof lancer>, nom: "site" | "worker") =>
    r.lire(`${nom}.json`).map((e) => e.value);

  it("pose la même valeur de 64 hexadécimaux des deux côtés, à l'exécution seulement", () => {
    const r = poser();
    expect(r.code).toBe(0);
    const [site] = r.lire("site.json") as (Env & Record<string, unknown>)[];
    expect(site!.value).toMatch(/^[0-9a-f]{64}$/);
    expect(valeurs(r, "worker")).toEqual([site!.value]);
    expect(site).toMatchObject({ key: CLE, is_buildtime: false, is_runtime: true });
    // La valeur n'apparaît que dans sa ligne de masquage.
    expect(r.sortie.split("\n").filter((l) => l.includes(site!.value))).toEqual([
      `::add-mask::${site!.value}`,
    ]);
  });
  it("exige confirmer=POSER", () => {
    const r = poser({}, "oui");
    expect(r.code).toBe(1);
    expect(r.appels).toEqual([]);
  });
  it.each<[string, Options]>([
    ["sur le site", { site: [copie()] }],
    ["sur le worker", { worker: [copie()] }],
    ["en preview", { site: [copie(true)] }],
  ])("refuse si la clé existe déjà %s, sans rien écrire", (_cas, o) => {
    const r = poser(o);
    expect(r.code).toBe(1);
    expect(r.sortie).toContain("REFUS");
    expect(r.sortie).not.toContain("SENTINELLE");
    expect(r.appels.filter((a) => !a.startsWith("GET"))).toEqual([]);
  });
  /** La valeur générée n'est ni dans un argument de curl, ni en sortie hors de son masquage. */
  const jamaisAffichee = (r: ReturnType<typeof lancer>) => {
    const { value } = JSON.parse(r.texte("charges").split("\n")[0]!) as Env;
    expect(value).toMatch(/^[0-9a-f]{64}$/);
    expect(r.texte("arguments")).not.toContain(value);
    expect(r.sortie.split("\n").filter((l) => l.includes(value))).toEqual([`::add-mask::${value}`]);
  };
  const posts = (r: ReturnType<typeof lancer>) => r.appels.filter((a) => a.startsWith("POST"));

  describe.each(["502", "000"])("POST → %s", (code) => {
    it.each(["site", "worker"] as const)("%s : clé créée quand même → succès", (nom) => {
      const o = nom === "site" ? { postSite: code } : { postWorker: code };
      const r = poser({ ...o, creeQuandMeme: true });
      expect(r.code).toBe(0);
      expect(r.sortie).toContain(`${nom} : POST → ${code} mais clé bien créée`);
      expect(r.appels).not.toContain("DELETE site");
      expect(valeurs(r, "worker")).toEqual(valeurs(r, "site"));
      expect(valeurs(r, "site")).toHaveLength(1);
      jamaisAffichee(r);
    });
    it("site : clé absente → échec, rien sur le worker", () => {
      const r = poser({ postSite: code });
      expect(r.code).toBe(1);
      expect(posts(r)).toEqual(["POST site"]);
      expect(valeurs(r, "site")).toEqual([]);
      jamaisAffichee(r);
    });
    it("worker : clé absente → échec et retour arrière du site", () => {
      const r = poser({ postWorker: code });
      expect(r.code).toBe(1);
      expect(r.appels).toContain("DELETE site");
      expect(valeurs(r, "site")).toEqual([]);
      expect(valeurs(r, "worker")).toEqual([]);
      jamaisAffichee(r);
    });
  });

  describe.each(["ECHEC", "{}", "", "[] []"])("lecture « %s »", (corps) => {
    it.each(["site", "worker"] as const)(
      "après un POST raté (%s) : arrêt, ne rien redéployer, rien retiré",
      (nom) => {
        const o = nom === "site" ? { postSite: "502" } : { postWorker: "502" };
        const r = poser({ ...o, casse: { apres: nom, get: nom, corps } });
        expect(r.code).toBe(1);
        expect(r.sortie).toContain("NE RIEN REDÉPLOYER : vérifier à la main les deux côtés");
        expect(r.appels.filter((a) => a.startsWith("DELETE"))).toEqual([]);
        if (nom === "site") expect(posts(r)).toEqual(["POST site"]);
        jamaisAffichee(r);
      },
    );
    it("au retour arrière : déclaré impossible, jamais « rien à retirer »", () => {
      const r = poser({ postWorker: "502", casse: { apres: "worker", get: "site", corps } });
      expect(r.code).toBe(1);
      expect(r.sortie).toContain("Retour arrière site : lecture impossible");
      expect(r.sortie).not.toContain("rien à retirer");
      jamaisAffichee(r);
    });
  });

  it.each(["{}", "", '{"message":"SENTINELLE-CORPS"}'])(
    "lecture préalable « %s » : refus, aucune écriture",
    (corps) => {
      const r = poser({ worker: corps });
      expect(r.code).toBe(1);
      expect(r.sortie).toContain("REFUS");
      expect(r.sortie).not.toContain("SENTINELLE");
      expect(posts(r)).toEqual([]);
    },
  );

  it("422 : nouvel essai sans les champs build/exécution, des deux côtés", () => {
    const r = poser({ refuseLesChamps: true });
    expect(r.code).toBe(0);
    expect(posts(r)).toEqual(["POST site", "POST site", "POST worker"]);
    expect(r.lire("site.json")[0]).not.toHaveProperty("is_buildtime");
    expect(valeurs(r, "worker")).toEqual(valeurs(r, "site"));
    jamaisAffichee(r);
  });
  it("aucune valeur en argument, et un groupe de concurrence propre", () => {
    const texte = readFileSync(SECRET, "utf8");
    expect(texte).not.toMatch(/--arg \w+ "\$VALEUR"|-d "[^"]*\$\{?VALEUR/);
    expect(texte).toContain("group: coolify-poser-secret-jeton-opposition");
  });
});
