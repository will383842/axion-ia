// Relectures 521, 522 et 524 : la pose des clés dans Coolify. On joue TOUTES les étapes du workflow dans
// l'ordre, avec le vrai shell et le vrai jq, contre un faux Coolify à mémoire. Valeurs inventées.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const lire = (nom: string) => readFileSync(`.github/workflows/${nom}.yml`, "utf8");
const poser = lire("coolify-poser-variable");
const drapeau = lire("coolify-drapeau");
const lecteur = lire("coolify-lire-drapeaux");

type Etape = { nom: string; si: string; env: Record<string, string>; code: string };

/** Étapes d'un workflow de ce dossier : nom, `if:`, `env:` et script, lus tels quels. */
function etapes(source: string): Etape[] {
  const blocs = source.slice(source.indexOf("\n    steps:\n")).split(/\n {6}- name: /);
  return blocs.slice(1).map((bloc) => {
    const lignes = bloc.split("\n");
    const run = lignes.findIndex((l) => l === "        run: |");
    expect(run, lignes[0]).toBeGreaterThan(-1);
    const tete = lignes.slice(1, run);
    const env: Record<string, string> = {};
    for (const l of tete) {
      const m = /^ {10}([A-Z][A-Z0-9_]*): \$\{\{ (.+) \}\}$/.exec(l);
      if (m) env[m[1]!] = m[2]!;
    }
    const corps = lignes.slice(run + 1);
    const fin = corps.findIndex((l) => l !== "" && !l.startsWith("          "));
    return {
      nom: lignes[0]!,
      si: /^ {8}if: \$\{\{ (.+) \}\}$/m.exec(tete.join("\n"))?.[1] ?? "",
      env,
      code: corps
        .slice(0, fin === -1 ? undefined : fin)
        .map((l) => l.slice(10))
        .join("\n"),
    };
  });
}

/** `if:` de GitHub, limité aux formes de ce workflow : `==` et `!=` y IGNORENT la casse. */
function condition(si: string, entrees: Record<string, string>): boolean {
  return si.split(" && ").every((terme) => {
    if (terme === "") return true;
    const m = /^inputs\.(\w+) (==|!=) '([^']*)'$/.exec(terme);
    expect(m, `condition non reconnue : ${terme}`).not.toBeNull();
    const egal = entrees[m![1]!]!.toLowerCase() === m![3]!.toLowerCase();
    return m![2] === "==" ? egal : !egal;
  });
}

type Variable = { key: string; value: string; is_preview: boolean };
type Etat = { site: Variable[]; worker: Variable[] };
const absente = (): Etat => ({ site: [], worker: [] });
/** Clé déjà posée partout où le workflow l'écrit (SEO_EQUIPE_JETON : site seulement). */
const deja = (key: string): Etat => {
  const ancienne = [{ key, value: "ancienne", is_preview: false }];
  return { site: ancienne, worker: key === "SEO_EQUIPE_JETON" ? [] : ancienne };
};

let dossier = "";
beforeAll(() => {
  dossier = mkdtempSync(join(tmpdir(), "pose-stricte-"));
  mkdirSync(join(dossier, "bin"));
  writeFileSync(
    join(dossier, "bin", "curl"),
    `#!/usr/bin/env bash
printf '%s\\n' "$@" >> "$BAC/arguments"
methode=GET; format=""; sortie=""
while [ $# -gt 0 ]; do
  case "$1" in
    -X) methode="$2"; shift ;;
    -w) format="$2"; shift ;;
    -o) sortie="$2"; shift ;;
    -H) if [ "$2" = "@-" ]; then cat >> "$BAC/entetes"; fi; shift ;;
    --data) corps="\${2#@}"; shift ;;
    http*) url="$1" ;;
  esac
  shift
done
case "$url" in *worker-uuid*) f="$BAC/worker.json" ;; *site-uuid*) f="$BAC/site.json" ;; *) f="" ;; esac
# Panne demandée : « appel=effet », où appel vaut par exemple PATCH-worker ou GET-site-2 (deuxième lecture).
appel="$methode-$(basename "$f" .json)"
if [ "$methode" = GET ]; then echo "$appel" >> "$BAC/lectures"; appel="$appel-$(grep -cx "$appel" "$BAC/lectures")"; fi
effet=""; if [ "\${PANNE%%=*}" = "$appel" ]; then effet="\${PANNE#*=}"; fi
case "$effet" in
  coupure) echo "curl: (7) panne inventée" >&2; exit 7 ;;
  illisible) echo "<html>"; exit 0 ;;
  5*) if [ -n "$format" ]; then printf "\${format/'%{http_code}'/$effet}"; fi; exit 0 ;;
esac
if [ "$methode" != GET ]; then
  echo "$methode $url" >> "$BAC/ecritures"
  "$VRAI_JQ" --slurpfile n "$corps" 'map(select(.key != $n[0].key)) + $n' "$f" > "$f.neuf" && mv "$f.neuf" "$f"
  if [ "$effet" = delai ]; then echo "curl: (28) panne inventée" >&2; exit 28; fi
elif [ -n "$f" ] && [ -z "$sortie" ]; then cat "$f"; fi
if [ -n "$format" ]; then printf "\${format/'%{http_code}'/200}"; fi
`,
    { mode: 0o755 },
  );
  const vraiJq = spawnSync("bash", ["-c", "command -v jq"], { encoding: "utf8" }).stdout.trim();
  // Faux jq : note ses arguments, puis passe la main au vrai.
  writeFileSync(
    join(dossier, "bin", "jq"),
    `#!/usr/bin/env bash\nprintf '%s\\n' "$@" >> "$BAC/arguments"\nexec "${vraiJq}" "$@"\n`,
    { mode: 0o755 },
  );
  writeFileSync(join(dossier, "vrai-jq"), vraiJq);
});
afterAll(() => rmSync(dossier, { recursive: true, force: true }));

const lireBac = (f: string) => readFileSync(join(dossier, f), "utf8");

function jouer(
  variable: string,
  confirmer: string,
  secrets: Record<string, string>,
  etat: Etat = absente(),
  brut: { site?: string; worker?: string } = {},
  panne = "",
) {
  for (const f of ["arguments", "entetes", "ecritures", "lectures"])
    writeFileSync(join(dossier, f), "");
  writeFileSync(join(dossier, "site.json"), brut.site ?? JSON.stringify(etat.site));
  writeFileSync(join(dossier, "worker.json"), brut.worker ?? JSON.stringify(etat.worker));
  const entrees: Record<string, string> = { variable, confirmer };
  const coffre: Record<string, string> = {
    COOLIFY_API_TOKEN: "jeton-invente",
    COOLIFY_URL: "https://coolify.test",
    COOLIFY_APP_UUID: "site-uuid",
    COOLIFY_WORKER_APP_UUID: "worker-uuid",
    ...secrets,
  };
  let sortie = "";
  let code = 0;
  for (const e of etapes(poser)) {
    if (!condition(e.si, entrees)) continue;
    const env: Record<string, string> = {};
    for (const [k, v] of Object.entries(e.env)) {
      // `a || b` : la première valeur non vide, comme dans une expression GitHub.
      const valeurs = v.split("||").map((terme) => {
        const [source, nom] = terme.trim().split(".") as [string, string];
        return (source === "inputs" ? entrees[nom] : coffre[nom]) ?? "";
      });
      env[k] = valeurs.find((x) => x !== "") ?? "";
    }
    const r = spawnSync("bash", ["-e", "-c", e.code.replaceAll("/tmp/", `${dossier}/`)], {
      env: {
        PATH: `${join(dossier, "bin")}:${process.env["PATH"]}`,
        BAC: dossier,
        VRAI_JQ: lireBac("vrai-jq"),
        GITHUB_REPOSITORY: "exemple/depot",
        PANNE: panne,
        ...env,
      } as never,
      encoding: "utf8",
    });
    sortie += r.stdout + r.stderr;
    code = r.status ?? 1;
    if (code !== 0) break; // aucune étape de ce workflow ne porte always() : la suite est sautée
  }
  const valeur = (f: "site" | "worker") =>
    brut[f] === undefined
      ? (JSON.parse(lireBac(`${f}.json`)) as Variable[]).find((v) => v.key === variable)?.value
      : undefined;
  return {
    code,
    sortie,
    ecritures: lireBac("ecritures").trim(),
    arguments: lireBac("arguments"),
    entetes: lireBac("entetes"),
    site: valeur("site"),
    worker: valeur("worker"),
  };
}

/** Une seule étape, hors de la chaîne : chaque garde doit tenir sans compter sur la précédente. */
const seule = (e: Etape, env: Record<string, string>) =>
  spawnSync("bash", ["-c", e.code.replaceAll("/tmp/", `${dossier}/`)], {
    env: {
      PATH: `${join(dossier, "bin")}:${process.env["PATH"]}`,
      BAC: dossier,
      VRAI_JQ: lireBac("vrai-jq"),
      COOLIFY_API_TOKEN: "jeton-invente",
      COOLIFY_URL: "https://coolify.test",
      COOLIFY_APP_UUID: "site-uuid",
      COOLIFY_WORKER_APP_UUID: "worker-uuid",
      ...env,
    } as never,
    encoding: "utf8",
  });

const options = [...poser.matchAll(/^ {10}- ([A-Za-z][A-Za-z0-9_-]+)$/gm)].map((m) => m[1]!);
const cles = options.filter((o) => o !== "lister-seulement");
const reservees = /^ +(PANEL_GEO_OPENAI_API_KEY[^\n)]*)\)/m.exec(poser)![1]!.split("|");
const nomDuSecret = (cle: string) => (cle === "GITHUB_READ_TOKEN" ? "GH_READ_TOKEN" : cle);
const VALEUR = "SENTINELLEabcdef";
const B64 = Buffer.from('{"exemple":"SENTINELLE"}').toString("base64");
const valeurPour = (cle: string) => (cle === "GSC_SA_JSON" ? B64 : VALEUR);
// Une clé du site, une clé partagée, une clé réservée au worker, une copie unique : chaque chemin.
const EXEMPLES = ["SEO_EQUIPE_JETON", "AUTH_SECRET", "PLAUSIBLE_API_KEY", "CLARITY_EXPORT_TOKEN"];

describe("confirmation : seul « OUI » exact écrit", () => {
  it.each(["oui", "Oui", "oUI", "non", "", "OUI ", " OUI", "OUI\n", "YES"])(
    "🔴 « %s » n'écrit rien, ni sur le site ni sur le worker",
    (confirmer) => {
      for (const cle of EXEMPLES) {
        for (const etat of [deja(cle), absente()]) {
          const r = jouer(cle, confirmer, { [cle]: VALEUR }, etat);
          expect(r.ecritures, cle).toBe("");
          expect(r.code, cle).toBe(0);
          expect(r.sortie, cle).toContain("SIMULATION");
          expect(r.sortie, cle).not.toContain("SENTINELLE");
        }
      }
    },
  );

  it("« OUI » écrit, aux bons endroits seulement", () => {
    for (const cle of cles) {
      const v = valeurPour(cle);
      const r = jouer(cle, "OUI", { [nomDuSecret(cle)]: v });
      expect(r.code, `${cle} ${r.sortie}`).toBe(0);
      expect(r.site, cle).toBe(reservees.includes(cle) ? undefined : v);
      expect(r.sortie, cle).not.toContain("SIMULATION");
    }
  }, 60_000);
});

describe("secret mal collé : refusé, jamais coupé", () => {
  const mauvais: [string, string][] = [
    ["espaces seuls", "   "],
    ["tabulation", "\t"],
    ["espaces et retour final", "  \n"],
    ["marque d'encodage et espaces", "\uFEFF  "],
    ["deux lignes", "SENTINELLE1\nSENTINELLE2"],
    ["deux lignes Windows", "SENTINELLE1\r\nSENTINELLE2\r\n"],
    ["ligne vide en tête", "\nSENTINELLE1"],
    ["vide", ""],
    ["retours seuls", "\r\n\n"],
    ["espace au début", " SENTINELLE1"],
    ["espace à la fin", "SENTINELLE1 "],
    ["tabulation au début", "\tSENTINELLE1"],
    ["tabulation à la fin", "SENTINELLE1\t"],
    ["espace puis retour final", "SENTINELLE1 \r\n"],
    ["marque d'encodage puis espace", "\uFEFF SENTINELLE1"],
  ];
  it.each(mauvais)("🔴 %s : aucune écriture, l'ancienne valeur reste", (_nom, secret) => {
    for (const cle of [...EXEMPLES, "GSC_SA_JSON"]) {
      const r = jouer(cle, "OUI", { [cle]: secret }, deja(cle));
      expect(r.code, cle).not.toBe(0);
      expect(r.sortie, cle).toContain("::error::");
      expect(r.sortie, cle).not.toContain("SENTINELLE");
      const worker = cle === "SEO_EQUIPE_JETON" ? undefined : "ancienne";
      expect([r.ecritures, r.site, r.worker], cle).toEqual(["", "ancienne", worker]);
    }
  });

  it.each(mauvais)("🔴 %s : l'étape du worker refuse aussi, à elle seule", (_nom, secret) => {
    const e = etapes(poser).find((x) => x.nom.startsWith("Poser sur le worker"))!;
    for (const cle of ["AUTH_SECRET", "CLARITY_EXPORT_TOKEN"]) {
      writeFileSync(join(dossier, "worker.json"), JSON.stringify(deja(cle).worker));
      writeFileSync(join(dossier, "ecritures"), "");
      const r = seule(e, { CIBLE: cle, CONFIRMER: "OUI", [cle]: secret });
      expect(r.status, cle).not.toBe(0);
      expect(r.stdout + r.stderr, cle).toContain("::error::");
      expect(r.stdout + r.stderr, cle).not.toContain("SENTINELLE");
      expect(lireBac("ecritures"), cle).toBe("");
    }
  });

  it.each([
    ["Contrôler le secret", "CLARITY_EXPORT_TOKEN"],
    ["Poser la variable", "AUTH_SECRET"],
    ["Poser sur le worker", "AUTH_SECRET"],
  ])("🔴 « %s » nomme l'espace au bord, sans citer la valeur", (nom, cle) => {
    const e = etapes(poser).find((x) => x.nom.startsWith(nom))!;
    writeFileSync(join(dossier, "envs.json"), JSON.stringify(deja(cle).site));
    writeFileSync(join(dossier, "worker.json"), JSON.stringify(deja(cle).worker));
    for (const secret of [" SENTINELLE1", "SENTINELLE1 ", "\tSENTINELLE1", "SENTINELLE1\t"]) {
      writeFileSync(join(dossier, "ecritures"), "");
      const r = seule(e, { CIBLE: cle, CONFIRMER: "OUI", [cle]: secret });
      expect(r.status, secret).not.toBe(0);
      expect(r.stdout + r.stderr).toContain("sans espace ni tabulation au bord");
      expect(r.stdout + r.stderr).not.toContain("SENTINELLE");
      expect(lireBac("ecritures"), secret).toBe("");
    }
  });

  it("une espace au milieu reste acceptée : la valeur est posée telle quelle", () => {
    const r = jouer("AUTH_SECRET", "OUI", { AUTH_SECRET: "un deux" }, deja("AUTH_SECRET"));
    expect([r.code, r.site, r.worker]).toEqual([0, "un deux", "un deux"]);
  });

  it("🔴 base64 coupé à 76 caractères pour GSC_SA_JSON : refusé", () => {
    const lignes = "QUJD".repeat(19) + "\n" + "QUJD".repeat(19) + "\n";
    const r = jouer("GSC_SA_JSON", "OUI", { GSC_SA_JSON: lignes }, deja("GSC_SA_JSON"));
    expect(r.code).not.toBe(0);
    expect(r.ecritures).toBe("");
  });

  it.each([
    ["\n", ""],
    ["\r\n", ""],
    ["\n\n", ""],
    ["", "\uFEFF"],
  ])("fin de ligne finale %j et tête %j : retirées, le reste est posé tel quel", (fin, tete) => {
    for (const cle of [...EXEMPLES, "GSC_SA_JSON"]) {
      const v = valeurPour(cle);
      const r = jouer(cle, "OUI", { [cle]: `${tete}${v}${fin}` }, deja(cle));
      expect(r.code, r.sortie).toBe(0);
      expect(r.worker, cle).toBe(cle === "SEO_EQUIPE_JETON" ? undefined : v);
    }
  });
});

describe("liste fermée aussi dans le script", () => {
  const listeDuScript = (source: string, variable: string) => {
    const m = new RegExp(
      `case "\\$${variable}" in\\n +([^\\n]+)\\) ;;\\n +\\*\\) echo "::error::nom hors`,
    ).exec(source);
    expect(m, "liste du script").not.toBeNull();
    return m![1]!.split("|");
  };

  it("🔴 clés : formulaire et script identiques, contrôle en première étape", () => {
    expect(options.length).toBeGreaterThan(40);
    expect(listeDuScript(poser, "CIBLE")).toEqual(options);
    expect(etapes(poser)[0]!.code).toContain("nom hors de la liste fermée");
    expect(etapes(poser)[0]!.si).toBe("");
  });

  it("🔴 interrupteurs : formulaire et script identiques", () => {
    const formulaire = [...drapeau.matchAll(/^ {10}- "([A-Z][A-Z0-9_]+)"$/gm)].map((m) => m[1]!);
    expect(formulaire.length).toBeGreaterThan(150);
    expect(listeDuScript(drapeau, "CLE")).toEqual(formulaire);
  });

  it("les listes de clés réservées au worker sont toutes les mêmes", () => {
    const listes = [...poser.matchAll(/^ +(PANEL_GEO_OPENAI_API_KEY\|[^\n)]*)\)/gm)];
    expect(listes).toHaveLength(4);
    for (const l of listes) expect(l[1]!.split("|")).toEqual(reservees);
  });

  it("🔴 clés : un nom hors liste ne lit rien, n'exécute rien, n'écrit rien", () => {
    const temoin = join(dossier, "temoin");
    for (const nom of [
      "COOLIFY_API_TOKEN",
      "PATH",
      "",
      "auth_secret",
      "AUTH_SECRET\nCRM_RESEAU_URL",
      "*",
      `x[$(touch ${temoin})]`,
    ]) {
      const r = jouer(nom, "OUI", {});
      expect(r.code, nom).not.toBe(0);
      expect(r.arguments, nom).toBe("");
      expect(existsSync(temoin), nom).toBe(false);
    }
  });

  it("🔴 interrupteurs : un nom hors liste est refusé avant tout appel", () => {
    const e = etapes(drapeau);
    const rang = e.findIndex((x) => x.nom === "Valider la valeur");
    expect(rang).toBeGreaterThan(-1);
    for (const avant of e.slice(0, rang)) expect(avant.code).not.toMatch(/\bcurl\b/);
    const evenement = join(dossier, "evenement.json");
    const valider = (cle: string) => {
      writeFileSync(evenement, JSON.stringify({ inputs: { cle, valeur: "true" } }));
      return spawnSync("bash", ["-c", e[rang]!.code], {
        env: {
          PATH: process.env["PATH"],
          CLE: cle,
          CIBLE: "worker",
          GITHUB_EVENT_PATH: evenement,
        } as never,
      }).status;
    };
    expect(valider("EXTERNAL_LINKS_MONITOR_ENABLED")).toBe(0);
    for (const nom of ["CONTENT_QUALITY_GATE_ENABLED", "AUTH_SECRET", "", "*"])
      expect(valider(nom), nom).not.toBe(0);
  });
});

describe("réponse de Coolify : jamais citée", () => {
  const illisibles: [string, string][] = [
    ["un texte", '"SENTINELLE-REPONSE"'],
    ["un objet d'erreur", '{"message":"SENTINELLE-REPONSE"}'],
    ["une liste de textes", '["SENTINELLE-REPONSE"]'],
    ["pas du JSON", "SENTINELLE-REPONSE{"],
    ["un texte puis une liste", '"SENTINELLE-REPONSE" []'],
    ["deux listes", "[] []"],
    ["rien", ""],
  ];
  it.each(illisibles)("🔴 pose, %s : arrêt sans écriture ni citation", (_nom, reponse) => {
    for (const brut of [{ site: reponse }, { worker: reponse }]) {
      const cle = "site" in brut ? "AUTH_SECRET" : "CLARITY_EXPORT_TOKEN";
      const r = jouer(cle, "OUI", { [cle]: VALEUR }, absente(), brut);
      expect(r.code).not.toBe(0);
      expect(r.ecritures).toBe("");
      expect(r.sortie).toContain("réponse de Coolify illisible");
      expect(r.sortie).not.toMatch(/SENTINELLE|jq:|parse error/);
    }
  });

  it.each(illisibles)("🔴 relecture après écriture, %s : arrêt sans citation", (_nom, reponse) => {
    const e = etapes(poser).find((x) => x.nom.startsWith("Vérifier que la variable"))!;
    writeFileSync(join(dossier, "site.json"), reponse);
    const r = seule(e, { CIBLE: "AUTH_SECRET", CONFIRMER: "OUI" });
    expect(r.status).not.toBe(0);
    expect(r.stdout + r.stderr).toContain("réponse de Coolify illisible");
    expect(r.stdout + r.stderr).not.toMatch(/SENTINELLE|jq:|parse error/);
  });

  it.each([
    ["lecture", lecteur, "Lire les drapeaux"],
    ["interrupteurs", drapeau, "Lire l'état actuel"],
  ])("🔴 %s : aucune forme de réponse n'est citée", (_nom, source, nom) => {
    const e = etapes(source).find((x) => x.nom === nom)!;
    for (const [cas, reponse] of illisibles) {
      for (const f of ["site", "worker"]) writeFileSync(join(dossier, `${f}.json`), reponse);
      const r = seule(e, { CLE: "BING_RELEVE_ENABLED" });
      expect(r.status, cas).toBe(0);
      if (source === lecteur) expect(r.stdout.match(/\(réponse illisible\)/g), cas).toHaveLength(2);
      expect(r.stdout + r.stderr, cas).not.toMatch(/SENTINELLE|jq:|parse error/);
    }
  });
});

describe("aucun indice sur la valeur, et une simulation qui dit vrai", () => {
  it("🔴 le journal est le même quelle que soit la valeur, pour toutes les clés", () => {
    for (const cle of cles) {
      const secret = nomDuSecret(cle);
      const [a, b] =
        cle === "GSC_SA_JSON" ? [B64, "QUJDRA=="] : [VALEUR, "/une valeur, plus longue !"];
      const ra = jouer(cle, "OUI", { [secret]: a });
      expect(ra.code, cle).toBe(0);
      expect(jouer(cle, "OUI", { [secret]: b }).sortie, cle).toBe(ra.sortie);
      expect(ra.sortie, cle).not.toMatch(/SENTINELLE|caractères/);
    }
  }, 60_000);

  it("🔴 simulation d'une clé réservée au worker : dit si le secret GitHub manque", () => {
    for (const cle of reservees) {
      const sans = jouer(cle, "non", {});
      expect(sans.code, cle).not.toBe(0);
      expect(sans.sortie, cle).toContain(`::error::le secret GitHub « ${cle} » est vide ou absent`);
      const avec = jouer(cle, "non", { [cle]: VALEUR });
      expect(avec.code, cle).toBe(0);
      expect(avec.sortie, cle).toContain(`Secret GitHub « ${cle} » présent`);
      expect(avec.sortie, cle).toContain("SIMULATION");
      expect(sans.ecritures + avec.ecritures, cle).toBe("");
    }
  }, 60_000);

  it("l'étape qui contrôle ce secret n'a aucun accès à Coolify", () => {
    const e = etapes(poser).find((x) => x.nom.startsWith("Contrôler le secret"))!;
    expect(Object.keys(e.env).filter((k) => k.startsWith("COOLIFY_"))).toEqual([]);
    expect(e.code).not.toMatch(/\bcurl\b/);
    expect(Object.keys(e.env).sort()).toEqual([...reservees, "CIBLE", "CONFIRMER"].sort());
  });

  it("🔴 la valeur n'est dans les arguments d'aucune commande", () => {
    for (const cle of [...EXEMPLES, "GITHUB_READ_TOKEN"]) {
      const r = jouer(cle, "OUI", { [nomDuSecret(cle)]: VALEUR });
      expect(r.code, cle).toBe(0);
      expect(r.arguments, cle).toContain("https://coolify.test");
      expect(r.arguments, cle).not.toContain(VALEUR);
      if (cle === "GITHUB_READ_TOKEN") expect(r.entetes).toBe(`Authorization: Bearer ${VALEUR}`);
    }
  });
});

describe("clés du site ET du worker (relecture 522)", () => {
  it.each(["CLOUDFLARE_ZONE_ID", "SENTRY_READ_TOKEN", "SENTRY_ORG_SLUG"])(
    "🔴 %s : créée sur le worker si elle y manque, mise à jour sinon",
    (cle) => {
      const neuve = jouer(cle, "OUI", { [cle]: VALEUR });
      expect([neuve.code, neuve.site, neuve.worker]).toEqual([0, VALEUR, VALEUR]);
      expect(neuve.ecritures.split("\n").map((l) => l.split(" ")[0])).toEqual(["POST", "POST"]);
      const connue = jouer(cle, "OUI", { [cle]: VALEUR }, deja(cle));
      expect([connue.site, connue.worker]).toEqual([VALEUR, VALEUR]);
      expect(connue.ecritures.split("\n").map((l) => l.split(" ")[0])).toEqual(["PATCH", "PATCH"]);
    },
  );
  it("🔴 SENTRY_READ_TOKEN : vient de SENTRY_AUTH_TOKEN seulement si le jeton de lecture manque", () => {
    const cle = "SENTRY_READ_TOKEN";
    const repli = jouer(cle, "OUI", { SENTRY_AUTH_TOKEN: VALEUR });
    expect([repli.code, repli.site, repli.worker]).toEqual([0, VALEUR, VALEUR]);
    expect(repli.sortie).not.toContain("SENTINELLE");
    const lecture = jouer(cle, "OUI", { [cle]: VALEUR, SENTRY_AUTH_TOKEN: "autre" });
    expect([lecture.site, lecture.worker]).toEqual([VALEUR, VALEUR]);
    const rien = jouer(cle, "OUI", {});
    expect([rien.code === 0, rien.ecritures]).toEqual([false, ""]);
  });
  it("une clé du site absente du worker n'y est toujours pas créée", () => {
    const r = jouer("AUTH_SECRET", "OUI", { AUTH_SECRET: VALEUR });
    expect([r.site, r.worker]).toEqual([VALEUR, undefined]);
    expect(r.sortie).toContain("Absente du worker : rien à faire.");
  });
});

describe("pose interrompue (relecture 524)", () => {
  const cle = "AUTH_SECRET";
  const CONSIGNE = `pose interrompue pour « ${cle} »`;

  it.each(["COOLIFY_API_TOKEN", "COOLIFY_URL", "COOLIFY_APP_UUID", "COOLIFY_WORKER_APP_UUID"])(
    "🔴 secret %s absent : aucun appel, aucune écriture, même en simulation",
    (nom) => {
      for (const confirmer of ["OUI", "non"]) {
        const r = jouer(cle, confirmer, { [cle]: VALEUR, [nom]: "" }, deja(cle));
        expect(r.code, confirmer).not.toBe(0);
        expect(r.sortie, confirmer).toContain(`::error::secret ${nom} absent`);
        expect(r.sortie, confirmer).not.toContain("pose interrompue");
        expect([r.arguments, r.ecritures], confirmer).toEqual(["", ""]);
      }
    },
  );

  // Les pannes jouées par la relecture 524 : le site est déjà écrit, le worker garde l'ancienne valeur.
  it.each([
    ["le worker refuse", "PATCH-worker=500"],
    ["liste du worker illisible", "GET-worker-1=illisible"],
    ["réseau coupé à la lecture du worker", "GET-worker-1=coupure"],
    ["réseau coupé à l'écriture du worker", "PATCH-worker=coupure"],
    ["relecture du site illisible", "GET-site-2=illisible"],
    ["réseau coupé à la relecture du site", "GET-site-2=coupure"],
    ["délai dépassé, valeur prise par le site", "PATCH-site=delai"],
  ])("🔴 %s : le journal dit que les deux côtés peuvent différer et de relancer", (_nom, panne) => {
    const r = jouer(cle, "OUI", { [cle]: VALEUR }, deja(cle), {}, panne);
    expect(r.code).not.toBe(0);
    expect([r.site, r.worker]).toEqual([VALEUR, "ancienne"]);
    expect(r.sortie.split(CONSIGNE)).toHaveLength(2);
    expect(r.sortie).toContain("le site et le worker peuvent garder deux valeurs différentes");
    expect(r.sortie).toContain("Relancer la même pose");
    expect(r.sortie).not.toContain("SENTINELLE");
    // La consigne dit vrai : relancer remet les deux côtés d'accord.
    const etat: Etat = {
      site: [{ key: cle, value: r.site!, is_preview: false }],
      worker: [{ key: cle, value: r.worker!, is_preview: false }],
    };
    const encore = jouer(cle, "OUI", { [cle]: VALEUR }, etat);
    expect([encore.code, encore.site, encore.worker]).toEqual([0, VALEUR, VALEUR]);
  });

  it("🔴 étape arrêtée par un signal : la consigne sort aussi", () => {
    for (const nom of ["Poser la variable", "Vérifier que la variable", "Poser sur le worker"]) {
      const e = etapes(poser).find((x) => x.nom.startsWith(nom))!;
      for (const signal of ["INT", "TERM"]) {
        writeFileSync(join(dossier, "envs.json"), JSON.stringify(deja(cle).site));
        for (const f of ["site", "worker"])
          writeFileSync(join(dossier, `${f}.json`), JSON.stringify(deja(cle).site));
        // Le signal arrive au premier appel réseau de l'étape.
        const code = `curl() { kill -${signal} $$; sleep 0.05; command curl "$@"; }\n${e.code}`;
        const r = seule({ ...e, code }, { CIBLE: cle, CONFIRMER: "OUI", [cle]: VALEUR });
        expect(r.status, `${nom} ${signal}`).not.toBe(0);
        expect(r.stdout, `${nom} ${signal}`).toContain(CONSIGNE);
      }
    }
  });

  it("aucune consigne quand la pose va au bout, est simulée ou est refusée avant l'écriture", () => {
    for (const [confirmer, secret] of [
      ["OUI", VALEUR],
      ["non", VALEUR],
      ["OUI", ""],
      ["OUI", ` ${VALEUR}`],
    ] as const)
      expect(jouer(cle, confirmer, { [cle]: secret }, deja(cle)).sortie).not.toContain(
        "pose interrompue",
      );
  });

  it("🔴 une seule pose à la fois : les suivantes attendent, aucune n'est annulée", () => {
    const bloc = /^concurrency:\n((?: {2}.*\n)+)/m.exec(poser)?.[1] ?? "";
    const lignes = bloc.split("\n").filter((l) => l !== "" && !l.trim().startsWith("#"));
    // Groupe fixe : ni la clé ni la branche n'y entrent, sinon deux poses tourneraient ensemble.
    expect(lignes).toEqual([
      "  group: coolify-poser-variable",
      "  cancel-in-progress: false",
      "  queue: max",
    ]);
  });
});

describe("clé du site déjà présente sur le worker (relecture 524)", () => {
  const worker = etapes(poser).find((x) => x.nom.startsWith("Poser sur le worker"))!;
  const duSite = cles.filter((c) => !(c in worker.env));

  it("🔴 le site est écrit, le worker garde sa valeur, et le journal dit vrai", () => {
    expect(duSite.length).toBeGreaterThan(10);
    for (const cle of duSite) {
      const ancienne = [{ key: cle, value: "ancienne", is_preview: false }];
      const etat = { site: ancienne, worker: ancienne };
      const r = jouer(cle, "OUI", { [nomDuSecret(cle)]: VALEUR }, etat);
      expect([r.code, r.site, r.worker], cle).toEqual([0, VALEUR, "ancienne"]);
      expect(r.sortie, cle).toContain(`::warning::« ${cle} » n'est posée ici que sur le site`);
      expect(r.sortie, cle).not.toMatch(/» vide|pose interrompue|SENTINELLE/);
    }
  }, 60_000);

  it("une clé partagée dont le secret GitHub manque est toujours dite vide", () => {
    writeFileSync(join(dossier, "worker.json"), JSON.stringify(deja("AUTH_SECRET").worker));
    writeFileSync(join(dossier, "ecritures"), "");
    const r = seule(worker, { CIBLE: "AUTH_SECRET", CONFIRMER: "OUI", AUTH_SECRET: "" });
    expect(r.status).not.toBe(0);
    expect(r.stdout).toContain("secret GitHub « AUTH_SECRET » vide");
    expect(lireBac("ecritures")).toBe("");
  });
});
