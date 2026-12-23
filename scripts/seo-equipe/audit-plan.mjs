#!/usr/bin/env node
// O11-r : auditeur mensuel du plan. Lit le plan dans le dépôt PRIVÉ et écrit « ce qui manque » dans ce
// même dépôt privé. Rien du plan ne sort sur la sortie standard (journal) ni dans le dépôt public.
// Aucun réseau, aucun modèle payant : le jugement est ajouté ensuite par l'auditeur R12 (au forfait).
// Interrupteur : SEO_AUDIT_PLAN_ENABLED=true (ÉTEINT par défaut). Donnée absente = « indisponible ».
//
// Usage : node scripts/seo-equipe/audit-plan.mjs --prive <racine du dépôt privé> [--date AAAA-MM-JJ]
import {
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const PUBLIC = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const INDISPONIBLE = "indisponible";
const TERMINES = /^(fait|FUSIONNEE|REMPLACEE|ABANDONNEE|PARENT)/;
const LANCABLES = new Set(["a_faire"]);

/** Rapports de la Search Console (noms publics de Google) et le mot qui les désigne dans la carte. */
const RAPPORTS = [
  ["Performances", /performances?/i],
  ["Discover et Google Actualités", /discover|actualit/i],
  ["Indexation des pages", /pages\s*·|indexation/i],
  ["Indexation des vidéos", /vid[ée]os?/i],
  ["Sitemaps", /sitemaps?/i],
  ["Suppressions", /suppressions/i],
  ["Signaux Web essentiels", /core web vitals|signaux web/i],
  ["HTTPS", /https/i],
  ["Améliorations (données structurées)", /am[ée]liorations/i],
  ["Liens", /liens/i],
  ["Statistiques d'exploration", /exploration/i],
  ["Actions manuelles", /actions manuelles/i],
  ["Problèmes de sécurité", /s[ée]curit[ée]/i],
  ["Paramètres", /param[èe]tres/i],
];

const essayer = (f) => {
  try {
    return f();
  } catch {
    return INDISPONIBLE;
  }
};

function fiches(racine) {
  const brut = JSON.parse(readFileSync(join(racine, "seo-outil/avancement/fiches.json"), "utf8"));
  const liste = [];
  const parcourir = (o) => {
    if (Array.isArray(o)) return o.forEach(parcourir);
    if (typeof o !== "object" || o === null) return;
    if (typeof o.id === "string" && typeof o.statut === "string") liste.push(o);
    Object.values(o).forEach(parcourir);
  };
  parcourir(brut);
  if (liste.length === 0) throw new Error("aucune fiche");
  return liste;
}

const ligneFiche = (f) => `- ${f.id} (${f.statut}) : ${f.titre ?? ""}`;

function carte(racine) {
  const dossier = join(racine, "seo-outil");
  const nom = readdirSync(dossier).find((n) => n.startsWith("O-couverture") && n.endsWith(".md"));
  if (!nom) throw new Error("carte absente");
  return readFileSync(join(dossier, nom), "utf8");
}

export function composer(racine, date) {
  const toutes = essayer(() => fiches(racine));
  const finies =
    toutes === INDISPONIBLE
      ? null
      : new Set(toutes.filter((f) => TERMINES.test(f.statut)).map((f) => f.id));
  const depsFaites = (f) =>
    (
      String(f.dep ?? "")
        .replace(/\([^)]*\)/g, "")
        .match(/[A-Z][A-Za-z0-9-]*/g) ?? []
    ).every((d) => finies.has(d));
  const liste = (l) => (l.length ? l.map(ligneFiche).join("\n") : "aucune");
  const surFiches = (filtre) =>
    toutes === INDISPONIBLE ? INDISPONIBLE : liste(toutes.filter(filtre));
  const texteCarte = essayer(() => carte(racine));
  const surCarte = (f) => (texteCarte === INDISPONIBLE ? INDISPONIBLE : f(texteCarte) || "aucun");

  const calendrier = essayer(() => {
    const ts = readFileSync(
      join(PUBLIC, "src/server/seo-pilotage/donnees/mises-a-jour-google.ts"),
      "utf8",
    );
    const jour = /DERNIERE_VERIFICATION\s*=\s*"(\d{4}-\d{2}-\d{2})"/.exec(ts)?.[1];
    if (!jour) throw new Error("date absente");
    const age = Math.floor((Date.parse(date) - Date.parse(jour)) / 86_400_000);
    return `vérifié le ${jour}${age > 30 ? ` : à relire (${age} jours)` : ""}`;
  });

  const mois = new Date(`${date.slice(0, 7)}-01T00:00:00Z`);
  mois.setUTCMonth(mois.getUTCMonth() - 1);
  const incidents = essayer(
    () =>
      readFileSync(
        join(racine, `seo-outil/incidents/${mois.toISOString().slice(0, 7)}.md`),
        "utf8",
      ).trim() || INDISPONIBLE,
  );

  return [
    `# Ce qui manque au plan (${date})`,
    "## Fiches en retard",
    surFiches(
      (f) => !finies.has(f.id) && typeof f.date_prevue === "string" && f.date_prevue < date,
    ),
    "## Prêtes à lancer (dépendances terminées)",
    surFiches((f) => LANCABLES.has(f.statut) && depsFaites(f)),
    "## Rapports Search Console absents de la carte de couverture",
    surCarte((t) =>
      RAPPORTS.filter(([, motif]) => !motif.test(t))
        .map(([nom]) => `- ${nom}`)
        .join("\n"),
    ),
    "## Lignes « non couvert » de la carte",
    surCarte((t) =>
      t
        .split("\n")
        .filter((l) => l.startsWith("|") && /non couvert/i.test(l))
        .join("\n"),
    ),
    "## Incidents du mois",
    incidents,
    "## Calendrier Google",
    calendrier,
    "## Jugement de l'auditeur",
    "à compléter",
  ].join("\n\n");
}

function dans(racine, chemin) {
  const r = relative(racine, chemin);
  return r === "" || (!r.startsWith(`..${sep}`) && r !== "..");
}

/** Un lien sur le chemin de sortie pourrait mener au dépôt public, même pendant (cible absente). */
const lien = (chemin) => {
  try {
    return lstatSync(chemin).isSymbolicLink();
  } catch (e) {
    if (e.code === "ENOENT") return false;
    throw e;
  }
};

function main(argv, env) {
  if (env.SEO_AUDIT_PLAN_ENABLED !== "true") {
    console.log("Audit du plan : éteint (SEO_AUDIT_PLAN_ENABLED).");
    return 0;
  }
  const option = (nom) => {
    const i = argv.indexOf(nom);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const prive = option("--prive");
  const date = option("--date") ?? new Date().toISOString().slice(0, 10);
  if (!prive || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    console.error("Audit du plan : --prive obligatoire, --date au format AAAA-MM-JJ.");
    return 2;
  }
  const racine = essayer(() => realpathSync(resolve(prive)));
  if (
    racine === INDISPONIBLE ||
    dans(realpathSync(PUBLIC), racine) ||
    essayer(() => readdirSync(join(racine, "seo-outil"))) === INDISPONIBLE
  ) {
    console.error("Audit du plan : --prive ne désigne pas le dépôt privé. Rien n'est écrit.");
    return 2;
  }
  const dossier = join(racine, "seo-outil/audits-plan");
  const fichier = join(dossier, `${date}-ce-qui-manque.md`);
  if ([join(racine, "seo-outil"), dossier, fichier].some(lien)) {
    console.error("Audit du plan : lien symbolique sur le chemin de sortie. Rien n'est écrit.");
    return 2;
  }
  mkdirSync(dossier, { recursive: true });
  writeFileSync(fichier, `${composer(racine, date)}\n`);
  console.log("Audit du plan : écrit dans le dépôt privé.");
  return 0;
}

process.exitCode = main(process.argv.slice(2), process.env);
