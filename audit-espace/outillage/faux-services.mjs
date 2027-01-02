// Faux services du bac à sable : AUCUN appel réseau réel, données inventées.
//  https :443 -> stockage R2 (mémoire, avec liste) + registre des entreprises ; https :9443 -> CRM (annuaire) ; tcp :3310 -> ClamAV.
// Usage : node faux-services.mjs <dossier-certs>
import { createServer } from "node:https";
import { createServer as tcp } from "node:net";
import { randomUUID } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
  unlinkSync,
} from "node:fs";
import { join } from "node:path";
import { ENTREPRISES, siretDe } from "./entreprises.json.mjs";
const certs = process.argv[2];
const tls = {
  key: readFileSync(join(certs, "cle.pem")),
  cert: readFileSync(join(certs, "cert.pem")),
};
// Sur disque (dossier jetable) : le stockage survit à un redémarrage.
const dos = join(certs, "r2");
mkdirSync(dos, { recursive: true });
const f = (c) => join(dos, encodeURIComponent(c));
const corps = (req) =>
  new Promise((ok) => {
    const m = [];
    req.on("data", (d) => m.push(d));
    req.on("end", () => ok(Buffer.concat(m)));
  });
const json = (res, o, s = 200) => {
  res.statusCode = s;
  res.setHeader("content-type", "application/json");
  res.end(JSON.stringify(o));
};

function registre(q) {
  const n = q.replace(/\D/g, "");
  const siren = n.slice(0, 9);
  const e = ENTREPRISES.find((x) => x.siren === siren);
  const siret = e?.siret ?? (n.length === 14 ? n : siretDe(siren));
  const etab = {
    siret,
    adresse: `12 RUE DE L'EXEMPLE ${e?.cp ?? "69001"} ${(e?.ville ?? "Lyon").toUpperCase()}`,
    activite_principale: e?.naf ?? "70.22Z",
    etat_administratif: "A",
    code_postal: e?.cp ?? "69001",
    libelle_commune: (e?.ville ?? "Lyon").toUpperCase(),
  };
  return {
    results: [
      {
        siren,
        nom_complet: (e?.denomination ?? "ENTREPRISE FICTIVE").toUpperCase(),
        nom_raison_sociale: (e?.denomination ?? "ENTREPRISE FICTIVE").toUpperCase(),
        etat_administratif: "A",
        nature_juridique: e ? "5499" : "1000",
        date_creation: e?.creation ?? "2020-01-01",
        activite_principale: etab.activite_principale,
        complements: { est_entrepreneur_individuel: !e },
        dirigeants: [
          {
            type_dirigeant: "personne physique",
            nom: "EXEMPLAIRE",
            prenoms: "CAMILLE",
            qualite: "Gérant",
          },
        ],
        siege: etab,
        matching_etablissements: [etab],
      },
    ],
    total_results: 1,
  };
}
createServer(tls, async (req, res) => {
  const url = new URL(req.url, "https://x");
  const hote = req.headers.host ?? "";
  if (hote.startsWith("recherche-entreprises"))
    return json(res, registre(url.searchParams.get("q") ?? ""));
  const cle = decodeURIComponent(url.pathname.slice(1));
  let b = await corps(req);
  if (
    req.method === "GET" &&
    !cle &&
    (url.searchParams.has("list-type") || url.searchParams.has("prefix"))
  ) {
    const p = url.searchParams.get("prefix") ?? "";
    const l = readdirSync(dos)
      .map(decodeURIComponent)
      .filter((c) => c.startsWith(p) && !c.endsWith("::type"));
    res.setHeader("content-type", "application/xml");
    return res.end(
      `<?xml version="1.0"?><ListBucketResult><IsTruncated>false</IsTruncated><KeyCount>${l.length}</KeyCount>${l.map((c) => `<Contents><Key>${c}</Key><LastModified>2027-01-01T00:00:00.000Z</LastModified><ETag>"fictif"</ETag><Size>${readFileSync(f(c)).length}</Size></Contents>`).join("")}</ListBucketResult>`,
    );
  }
  if (req.method === "PUT") {
    if (
      /aws-chunked/.test(req.headers["content-encoding"] ?? "") ||
      /^STREAMING/.test(req.headers["x-amz-content-sha256"] ?? "")
    ) {
      const parts = [];
      let i = 0;
      while (i < b.length) {
        const fin = b.indexOf("\r\n", i);
        if (fin < 0) break;
        const t = parseInt(b.slice(i, fin).toString().split(";")[0], 16);
        if (!t) break;
        parts.push(b.slice(fin + 2, fin + 2 + t));
        i = fin + 4 + t;
      }
      b = Buffer.concat(parts);
    }
    writeFileSync(f(cle), b);
    writeFileSync(f(cle + "::type"), req.headers["content-type"] ?? "application/octet-stream");
    res.setHeader("etag", '"fictif"');
    return res.end();
  }
  if (req.method === "DELETE") {
    if (existsSync(f(cle))) unlinkSync(f(cle));
    res.statusCode = 204;
    return res.end();
  }
  if (!cle || !existsSync(f(cle))) {
    res.statusCode = 404;
    res.setHeader("content-type", "application/xml");
    return res.end(req.method === "HEAD" ? undefined : "<Error><Code>NoSuchKey</Code></Error>");
  }
  const o = readFileSync(f(cle));
  res.setHeader("content-type", readFileSync(f(cle + "::type"), "utf8"));
  res.setHeader("content-length", o.length);
  res.setHeader("etag", '"fictif"');
  res.setHeader("last-modified", new Date().toUTCString());
  res.end(req.method === "HEAD" ? undefined : o);
}).listen(443, "127.0.0.1");

const sansAccent = (s) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const versCrm = (e) => ({
  siren: e.siren,
  siret: e.siret,
  denomination: e.denomination,
  enseigne: null,
  secteur_libelle: e.libelle,
  naf: e.naf,
  naf_libelle: e.libelle,
  commune: e.ville,
  departement: e.dep,
  tranche_effectif: e.effectif,
  site_web: e.site,
});
createServer(tls, async (req, res) => {
  const d = JSON.parse((await corps(req)).toString() || "{}");
  res.setHeader("X-Request-Id", randomUUID());
  if (existsSync(join(certs, "crm-en-panne"))) {
    res.statusCode = 503;
    return res.end();
  }
  await new Promise((r) => setTimeout(r, 250));
  if (req.url.endsWith("/fiche")) {
    const e = ENTREPRISES.find((x) => x.siret === d.siret);
    if (!e) {
      res.statusCode = 404;
      return res.end();
    }
    return json(res, { version: "v1", ...versCrm(e), date_creation: e.creation });
  }
  const {
    departements = [],
    texte = "",
    communes_insee = [],
    naf = [],
    tranches_effectif = [],
  } = d.filtres ?? {};
  console.log("filtres reçus", JSON.stringify(d.filtres));
  const INSEE = {
    Lyon: "69123",
    Villeurbanne: "69266",
    Grenoble: "38185",
    Bordeaux: "33063",
    Nantes: "44109",
  };
  const codesNaf = naf.map((x) => x.replace(".", ""));
  const mots = sansAccent(texte).split(/\s+/).filter(Boolean);
  let l = ENTREPRISES.filter(
    (e) =>
      (!departements.length || departements.includes(e.dep)) &&
      mots.every((m) => sansAccent(e.denomination).includes(m)) &&
      (!communes_insee.length || communes_insee.includes(INSEE[e.ville])) &&
      (!codesNaf.length || codesNaf.includes(e.naf.replace(".", ""))) &&
      (!tranches_effectif.length || tranches_effectif.includes(e.effectif)),
  );
  if (d.departement_reference)
    l = [...l].sort(
      (a, b) => (b.dep === d.departement_reference) - (a.dep === d.departement_reference),
    );
  const p = d.page ?? 1;
  json(res, {
    version: "v1",
    page: p,
    entreprises: l.slice((p - 1) * 20, p * 20).map(versCrm),
    total_borne: l.length,
    avertissement: null,
  });
}).listen(9443, "127.0.0.1", () => console.log("faux services prêts"));
tcp((s) => {
  let v = Buffer.alloc(0);
  s.on("data", (d) => {
    v = Buffer.concat([v, d]);
    if (v.length >= 4 && v.subarray(-4).equals(Buffer.alloc(4))) s.end("stream: OK\0");
  });
  s.on("error", () => {});
}).listen(3310, "127.0.0.1");
