// La copie verrouillée de la base, lue depuis le runner. STRICTEMENT EN LECTURE, journal PUBLIC : quatre lignes,
// aucun nom d'objet, aucune adresse, aucun message d'erreur. « illisible » = pas de réponse : code de sortie 1.
// Sans jeton de lecture, le verrou est « non contrôlé » et le run reste vert.
// Variables : R2_ENDPOINT, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY (liste des objets), CLOUDFLARE_R2_LECTURE_TOKEN
// (règles de verrou : l'API S3 de R2 ne les rend pas).
import { createHash, createHmac } from "node:crypto";

// Même nom que BUCKET_VERROUILLE dans backup-postgres-r2.sh.
const ESPACE = "axion-ia-backups-base-immutable";
const PREFIXE = "postgres/daily/";
const env = process.env;
const h = (x) => createHash("sha256").update(x).digest("hex");
const m = (cle, x) => createHmac("sha256", cle).update(x).digest();
const uri = (x) =>
  encodeURIComponent(x).replace(
    /[!'()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );
const demander = (url, headers) =>
  fetch(url, { redirect: "manual", headers, signal: AbortSignal.timeout(15000) });

// Une page de la liste, signée (AWS SigV4).
async function page(suite) {
  const q = [suite && `continuation-token=${uri(suite)}`, "list-type=2&max-keys=1000"]
    .filter(Boolean)
    .join("&");
  const url = new URL(`${env.R2_ENDPOINT.replace(/\/+$/, "")}/${ESPACE}?${q}`);
  const date = new Date().toISOString().replace(/[-:]|\.\d{3}/g, "");
  const portee = [date.slice(0, 8), "auto", "s3", "aws4_request"];
  const vide = h("");
  const noms = "host;x-amz-content-sha256;x-amz-date";
  const demande = [
    ...["GET", url.pathname, q, `host:${url.host}`],
    ...[`x-amz-content-sha256:${vide}`, `x-amz-date:${date}`, "", noms, vide],
  ].join("\n");
  const cle = portee.reduce((a, x) => m(a, x), `AWS4${env.R2_SECRET_ACCESS_KEY}`);
  const aSigner = ["AWS4-HMAC-SHA256", date, portee.join("/"), h(demande)].join("\n");
  const authorization =
    `AWS4-HMAC-SHA256 Credential=${env.R2_ACCESS_KEY_ID}/${portee.join("/")}, ` +
    `SignedHeaders=${noms}, Signature=${m(cle, aSigner).toString("hex")}`;
  const r = await demander(url, {
    authorization,
    "x-amz-content-sha256": vide,
    "x-amz-date": date,
  });
  const texte = await r.text();
  if (r.status !== 200 || !texte.includes("<ListBucketResult")) throw new Error("liste");
  return texte;
}

// Tous les objets (date, taille). Une liste incomplète n'est pas une réponse.
async function objets() {
  if (!env.R2_ENDPOINT || !env.R2_ACCESS_KEY_ID || !env.R2_SECRET_ACCESS_KEY)
    throw new Error("clés");
  const tous = [];
  let suite = "";
  for (let i = 0; i < 20; i++) {
    const texte = await page(suite);
    for (const [, bloc] of texte.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)) {
      const date = Date.parse(/<LastModified>([^<]+)</.exec(bloc)?.[1] ?? "");
      const taille = Number(/<Size>(\d+)</.exec(bloc)?.[1] ?? NaN);
      if (Number.isNaN(date) || Number.isNaN(taille)) throw new Error("objet");
      tous.push({ date, taille });
    }
    if (!texte.includes("<IsTruncated>true</IsTruncated>")) return tous;
    suite = /<NextContinuationToken>([^<]+)</.exec(texte)?.[1] ?? "";
    if (!suite) throw new Error("suite");
  }
  throw new Error("trop de pages");
}

// « oui » : une règle active couvre toutes les copies quotidiennes, pour une durée qui n'est pas finie.
async function verrou() {
  const jeton = env.CLOUDFLARE_R2_LECTURE_TOKEN;
  const compte = env.CLOUDFLARE_COMPTE ?? new URL(env.R2_ENDPOINT).hostname.split(".")[0];
  if (!/^[0-9a-f]{32}$/.test(compte)) throw new Error("compte");
  const base = env.CLOUDFLARE_API_ESSAI ?? "https://api.cloudflare.com";
  const r = await demander(`${base}/client/v4/accounts/${compte}/r2/buckets/${ESPACE}/lock`, {
    authorization: `Bearer ${jeton}`,
  });
  const corps = await r.json();
  const regles = corps?.result?.rules ?? (corps?.result && !("rules" in corps.result) ? [] : null);
  if (r.status !== 200 || corps?.success !== true || !Array.isArray(regles))
    throw new Error("règles");
  const tient = ({ type, maxAgeSeconds, date } = {}) =>
    type === "Indefinite" ||
    (type === "Age" && maxAgeSeconds > 0) ||
    (type === "Date" && Date.parse(date) > Date.now());
  return regles.some(
    (x) => x.enabled === true && PREFIXE.startsWith(x.prefix ?? "") && tient(x.condition),
  )
    ? "oui"
    : "non";
}

let illisibles = 0;
const dire = (libelle, reponse) => {
  if (reponse === undefined) illisibles++;
  console.log(`Copie verrouillée de la base, ${libelle} : ${reponse ?? "illisible"}`);
};

const liste = await objets().catch(() => undefined);
let age, recents, plausible;
if (liste) {
  const tries = [...liste].sort((a, b) => b.date - a.date);
  const heures = (o) => Math.floor((Date.now() - o.date) / 3_600_000);
  age = tries.length ? heures(tries[0]) : "aucun objet";
  recents = tries.filter((o) => heures(o) < 48).length;
  // Au moins 1 Mo, et la moitié du plus gros : une copie tronquée ne passe pas.
  const plancher = Math.max(1e6, ...tries.map((o) => o.taille / 2));
  plausible = tries.length && tries[0].taille >= plancher ? "oui" : "non";
}
dire("objet le plus récent, âge en heures", age);
dire("objets de moins de 48 h", recents);
dire("taille plausible", plausible);
if (env.CLOUDFLARE_R2_LECTURE_TOKEN) dire("verrou présent", await verrou().catch(() => undefined));
else console.log("Copie verrouillée de la base, verrou : non contrôlé (jeton absent)");
process.exitCode = illisibles ? 1 : 0;
