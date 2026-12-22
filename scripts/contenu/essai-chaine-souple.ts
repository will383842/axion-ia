/**
 * C44, lot 3 : essai de la chaîne souple sur 5 titres, avec affichage du coût (plan § 3.4 et § 6).
 *
 * NE PUBLIE RIEN : aucune écriture de publication, aucun appel au worker de publication. Les ports
 * d'écriture de la chaîne (refus, journal, dépôt en relecture) sont des ports EN MÉMOIRE. Le script
 * n'est lancé par aucune CI.
 *
 *   --sec   (défaut) appels SIMULÉS : aucun réseau, aucune clé, aucune base, aucun coût.
 *   --vrai  vrais appels au modèle (payants). Clé Anthropic lue dans l'environnement du processus
 *           (jamais dans le dépôt). À lancer par le pilote seulement.
 *
 *   --ids=C496,C497,...   les titres choisis (identifiants du catalogue 2027, 200 titres)
 *   --graine=44           sinon : 5 titres tirés avec cette graine fixe (défaut 44)
 *   --nombre=5            nombre de titres tirés (défaut 5)
 *   --sortie=chemin.md    résumé markdown (défaut docs/contenu/C44-ESSAI-RESULTAT.md)
 *
 * Garde-fou : PLAFOND_ESSAI_USD (3 $, en dur). Dès que le total l'atteint, le script s'arrête
 * proprement et dit ce qui reste à faire. Code de sortie 1 si un titre est retenu ou abandonné pour
 * une raison de FORME (anomalie : la forme ne doit plus rien retenir).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { isAbsolute, join } from "node:path";
import { PLAN_COMPLET } from "@/server/content-gen/plan-365/plan-complet";
import { besoinDepuisSujetPlan365 } from "@/server/content-gen/chaine/branchement/adaptateurs";
import { CODES_FOND } from "@/server/content-gen/chaine/fond-forme";
import { PlafondAtteintError, type AppelModele } from "@/server/content-gen/chaine/roles/commun";
import type { Besoin, IssueContenu, PortsChaine } from "@/server/content-gen/chaine/orchestrateur";
import type { SujetPlan365 } from "@/server/content-gen/plan-365/types";

/** Plafond GLOBAL de l'essai, en dur : jamais lu dans l'environnement, jamais relevé sans décision. */
export const PLAFOND_ESSAI_USD = 3;
export const NOMBRE_TITRES_DEFAUT = 5;
export const GRAINE_DEFAUT = 44;
export const SORTIE_DEFAUT = "docs/contenu/C44-ESSAI-RESULTAT.md";
const CSV_TITRES = "docs/contenu/titres-2027-priorite.csv";

export type VerdictEssai =
  "publiable" | "retenu pour le FOND" | "bloqué pour la FORME" | "non jugé";

export interface LigneEssai {
  readonly id: string;
  readonly titre: string;
  readonly etat: IssueContenu["issue"];
  readonly coutUsd: number;
  readonly jetonsEntree: number;
  readonly jetonsSortie: number;
  readonly reecritures: number;
  readonly problemesFond: readonly string[];
  readonly avertissementsForme: readonly string[];
  readonly verdict: VerdictEssai;
}

export interface BilanEssai {
  readonly mode: "sec" | "vrai";
  readonly lignes: readonly LigneEssai[];
  readonly totalUsd: number;
  readonly plafondUsd: number;
  readonly arretPlafond: boolean;
  /** Titres choisis mais non traités (plafond atteint). */
  readonly restants: readonly { readonly id: string; readonly titre: string }[];
}

/** Mesure d'un titre rendue par le lanceur (réel ou simulé). */
export interface MesureTitre {
  readonly issue: IssueContenu;
  readonly jetonsEntree: number;
  readonly jetonsSortie: number;
}
export type Lanceur = (
  besoin: Besoin,
  sujet: SujetPlan365,
  budgetRestantUsd: number,
) => Promise<MesureTitre>;

// ── Choix des titres ────────────────────────────────────────────────────────────────────────────

/** Générateur pseudo-aléatoire à graine fixe (mulberry32) : même graine, même tirage. */
export function aleatoireAvecGraine(graine: number): () => number {
  let a = graine >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function lireIdentifiantsCatalogue(csv: string): string[] {
  const lignes = csv.split(/\r?\n/).filter((l) => l.trim() !== "");
  return lignes.slice(1).map((l) => l.split(";")[0]!.trim());
}

export function choisirTitres(
  catalogue: readonly string[],
  opts: {
    readonly ids?: readonly string[] | undefined;
    readonly graine?: number | undefined;
    readonly nombre?: number | undefined;
  },
): string[] {
  if (opts.ids && opts.ids.length > 0) {
    const inconnus = opts.ids.filter((i) => !catalogue.includes(i));
    if (inconnus.length > 0)
      throw new Error(`Titres absents du catalogue : ${inconnus.join(", ")}`);
    return [...opts.ids];
  }
  const alea = aleatoireAvecGraine(opts.graine ?? GRAINE_DEFAUT);
  const pioche = [...catalogue];
  const n = Math.min(opts.nombre ?? NOMBRE_TITRES_DEFAUT, pioche.length);
  const choisis: string[] = [];
  for (let i = 0; i < n; i++) {
    choisis.push(pioche.splice(Math.floor(alea() * pioche.length), 1)[0]!);
  }
  return choisis;
}

// ── Lecture d'une issue ─────────────────────────────────────────────────────────────────────────

function jeton(probleme: string): string {
  return probleme.trim().split(/[\s:]/)[0] ?? "";
}

function classerProbleme(probleme: string): "fond" | "forme" {
  return CODES_FOND.has(jeton(probleme)) ? "fond" : "forme";
}

export function analyserIssue(
  id: string,
  titre: string,
  mesure: MesureTitre,
): Omit<LigneEssai, "id" | "titre"> {
  const { issue } = mesure;
  const base = { jetonsEntree: mesure.jetonsEntree, jetonsSortie: mesure.jetonsSortie };
  if (issue.issue === "a_relire") {
    const c = issue.contenu;
    const fond: string[] = [];
    const forme: string[] = [];
    for (const corr of c.correctionsARelire ?? []) {
      const texte = `${corr.demandeePar} : ${corr.probleme}`;
      (classerProbleme(corr.probleme) === "fond" ? fond : forme).push(texte);
    }
    if (c.relectureObligatoire && fond.length === 0)
      fond.push("fond non corrigé (relecture obligatoire)");
    return {
      ...base,
      etat: "a_relire",
      coutUsd: c.coutUsd,
      reecritures: c.reecrituresFaites,
      problemesFond: fond,
      avertissementsForme: forme,
      verdict: fond.length > 0 ? "retenu pour le FOND" : "publiable",
    };
  }
  if (issue.issue === "abandonne") {
    const fond = classerProbleme(issue.code) === "fond";
    return {
      ...base,
      etat: "abandonne",
      coutUsd: issue.coutUsd,
      reecritures: 0,
      problemesFond: fond ? [`${issue.code} : ${issue.raison}`] : [],
      avertissementsForme: fond ? [] : [`${issue.code} : ${issue.raison}`],
      verdict: fond ? "retenu pour le FOND" : "bloqué pour la FORME",
    };
  }
  void id;
  void titre;
  return {
    ...base,
    etat: issue.issue,
    coutUsd: issue.coutUsd,
    reecritures: 0,
    problemesFond: [],
    avertissementsForme: [],
    verdict: "non jugé",
  };
}

// ── Exécution ───────────────────────────────────────────────────────────────────────────────────

export async function executerEssai(args: {
  readonly mode: "sec" | "vrai";
  readonly ids: readonly string[];
  readonly lancer: Lanceur;
  readonly plafondUsd?: number;
  readonly plan?: ReadonlyArray<SujetPlan365>;
}): Promise<BilanEssai> {
  // Le plafond ne peut qu'être resserré par l'appelant (tests), jamais relevé au-delà du 3 $ en dur.
  const plafond = Math.min(args.plafondUsd ?? PLAFOND_ESSAI_USD, PLAFOND_ESSAI_USD);
  const plan = args.plan ?? PLAN_COMPLET;
  const lignes: LigneEssai[] = [];
  const restants: { id: string; titre: string }[] = [];
  let total = 0;
  let arret = false;
  for (const id of args.ids) {
    const sujet = plan.find((s) => s.id === id);
    if (!sujet) throw new Error(`Titre inconnu du plan : ${id}`);
    if (arret || total >= plafond - 1e-9) {
      arret = true;
      restants.push({ id, titre: sujet.question });
      continue;
    }
    const besoin = besoinDepuisSujetPlan365(sujet, `essai-${id}`);
    const mesure = await args.lancer(besoin, sujet, plafond - total);
    const ligne = { id, titre: sujet.question, ...analyserIssue(id, sujet.question, mesure) };
    lignes.push(ligne);
    total += ligne.coutUsd;
  }
  return {
    mode: args.mode,
    lignes,
    totalUsd: total,
    plafondUsd: plafond,
    arretPlafond: arret,
    restants,
  };
}

// ── Affichage et résumé ─────────────────────────────────────────────────────────────────────────

const usd = (v: number): string => `${v.toFixed(2)} $`;

export function afficherBilan(b: BilanEssai): string {
  const l: string[] = [];
  l.push(`Essai de la chaîne souple (mode ${b.mode === "sec" ? "SEC, appels simulés" : "VRAI"})`);
  for (const x of b.lignes) {
    l.push(
      `- ${x.id} · ${x.etat} · ${usd(x.coutUsd)} (${x.jetonsEntree} jetons entrée, ${x.jetonsSortie} sortie) · ` +
        `${x.reecritures} réécriture(s) · FOND : ${x.problemesFond.length} · FORME : ${x.avertissementsForme.length} · ${x.verdict}`,
    );
    for (const p of x.problemesFond) l.push(`    FOND   ${p}`);
    for (const p of x.avertissementsForme) l.push(`    FORME  ${p}`);
  }
  l.push(`TOTAL : ${usd(b.totalUsd)} sur un plafond de ${usd(b.plafondUsd)}`);
  if (b.arretPlafond) {
    l.push(`ARRÊT : plafond atteint. Reste à faire (${b.restants.length}) :`);
    for (const r of b.restants) l.push(`  - ${r.id} ${r.titre}`);
  }
  return l.join("\n");
}

const echapper = (s: string): string => s.replace(/\|/g, "\\|").replace(/\r?\n/g, " ");

/** Résumé markdown : titre, coût, avertissements, verdict. Aucun nom de client, aucune adresse de console. */
export function resumeMarkdown(b: BilanEssai, date: string): string {
  const l: string[] = [];
  l.push("# C44 : résultat de l'essai de la chaîne souple", "");
  l.push(
    `Mode : ${b.mode === "sec" ? "SEC (appels simulés, aucun coût réel)" : "VRAI (appels payants)"} · date : ${date}`,
    "",
  );
  l.push("## Publiés avec avertissements", "");
  l.push("| Identifiant | Titre | Coût | Avertissements de FORME | Verdict |");
  l.push("| --- | --- | --- | --- | --- |");
  for (const x of b.lignes) {
    const av =
      x.avertissementsForme.length > 0 ? x.avertissementsForme.map(echapper).join(" ; ") : "aucun";
    l.push(`| ${x.id} | ${echapper(x.titre)} | ${usd(x.coutUsd)} | ${av} | ${x.verdict} |`);
  }
  l.push("");
  const fonds = b.lignes.filter((x) => x.problemesFond.length > 0);
  l.push("## Retenus pour le FOND", "");
  if (fonds.length === 0) l.push("Aucun.");
  for (const x of fonds) l.push(`- ${x.id} : ${x.problemesFond.map(echapper).join(" ; ")}`);
  l.push("");
  l.push("## Coût", "");
  l.push(`Total : ${usd(b.totalUsd)} sur un plafond de ${usd(b.plafondUsd)}.`);
  if (b.lignes.length > 0) {
    const tries = b.lignes.map((x) => x.coutUsd).sort((a, c) => a - c);
    l.push(`Médiane par article : ${usd(tries[Math.floor(tries.length / 2)]!)}.`);
  }
  if (b.arretPlafond) {
    l.push("", "## Reste à faire (plafond atteint)", "");
    for (const r of b.restants) l.push(`- ${r.id} : ${echapper(r.titre)}`);
  }
  l.push("");
  return l.join("\n");
}

/** Code de sortie : 1 si un titre est retenu ou abandonné pour une raison de FORME. */
export function codeSortie(b: BilanEssai): 0 | 1 {
  return b.lignes.some((x) => x.verdict === "bloqué pour la FORME") ? 1 : 0;
}

// ── Mode SEC : appels simulés, déterministes ────────────────────────────────────────────────────

function empreinte(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Lanceur simulé : coût, réécritures et avertissements dérivés de l'identifiant. Aucun appel externe. */
export function creerLanceurSec(coutSimuleUsd?: number): Lanceur {
  return async (besoin, sujet) => {
    const h = empreinte(sujet.id);
    const cout = coutSimuleUsd ?? 0.3 + (h % 40) / 100;
    const entree = 60000 + (h % 20000);
    const sortie = 9000 + (h % 4000);
    const contenu = {
      contenuId: besoin.contenuId,
      titre: sujet.question,
      metaDescription: "Description simulée.",
      article: {
        directAnswer: "Réponse simulée.",
        bodyHtml: "<p>Simulé.</p>",
        faq: [],
        h1DansSortieBrute: false,
      },
      faits: [],
      note: 80,
      versionPorte: "simulee",
      reecrituresFaites: h % 2,
      coutUsd: cout,
      relectureObligatoire: false,
      correctionsARelire:
        h % 3 === 0
          ? []
          : [
              {
                section: "global" as const,
                probleme: "meta_longueur",
                attendu: "160 caractères",
                demandeePar: "editeur" as const,
              },
            ],
    };
    return { issue: { issue: "a_relire", contenu }, jetonsEntree: entree, jetonsSortie: sortie };
  };
}

// ── Mode VRAI : ports réels de lecture, ports d'écriture en mémoire ─────────────────────────────

async function creerLanceurVrai(): Promise<Lanceur> {
  // Imports tardifs : le mode sec ne charge ni client Anthropic ni base.
  process.env["DATABASE_URL"] ??= "postgresql://stub:stub@stub.invalid:5432/stub";
  process.env["REDIS_URL"] ??= "redis://stub.invalid:6379";
  process.env["SKIP_ENV_VALIDATION"] ??= "true";
  process.env["BULLMQ_DISABLED"] ??= "true";
  const { lancerContenu } = await import("@/server/content-gen/chaine/orchestrateur");
  const { creerAppelModeleChaine } =
    await import("@/server/content-gen/chaine/branchement/appel-modele-io");
  const { testerLienExterne } = await import("@/server/content-gen/chaine/branchement/ports-io");
  const { contenuPorteDepuisEntree, sortiePorteDepuisVerdict } =
    await import("@/server/content-gen/chaine/branchement/porte-adaptateur");
  const { reparerFormeAvantPorte } =
    await import("@/server/content-gen/chaine/branchement/reparation-forme");
  const { evaluerPorte } = await import("@/server/content-gen/porte-qualite/porte");
  const { contexteDepuisEnv, reglagesDepuisConfig } =
    await import("@/server/content-gen/porte-qualite/observation");

  return async (besoin, _sujet, budgetRestantUsd) => {
    let entree = 0;
    let sortie = 0;
    let depense = 0;
    // Réservation et solde en mémoire : AUCUNE écriture en base ; la base de l'appel est factice.
    const appelReel = creerAppelModeleChaine("essai-c44", "blog_article", {
      env: { ...process.env, DATABASE_URL: "essai-sans-base" },
      reserver: async () => ({ reservation: { id: "essai" } }) as never,
      solder: (async (_id: string, cout: number, jetons: { input: number; output: number }) => {
        depense += cout;
        entree += jetons.input;
        sortie += jetons.output;
      }) as never,
    });
    const appel: AppelModele = async (requete) => {
      if (depense >= budgetRestantUsd - 1e-9) {
        throw new PlafondAtteintError("Plafond de l'essai atteint", requete.role);
      }
      return appelReel(requete);
    };
    const maintenant = new Date();
    const issues: string[] = [];
    const ports: PortsChaine = {
      appel,
      consignes: { conviction: true, registre: "direct" },
      maintenant: () => new Date(),
      urlSite: "https://axion-ia.com",
      urlCouvrante: () => null,
      pageProprietaire: () => null,
      testerLien: (url) => testerLienExterne(url),
      reparerAvantPorte: (e) => reparerFormeAvantPorte(e, "blog_article"),
      appelerPorte: async (e) => {
        try {
          const contenu = contenuPorteDepuisEntree(e, "blog_article", maintenant);
          if (!contenu) return { etat: "erreur", message: "contenu inexploitable pour la porte" };
          const ctx = contexteDepuisEnv(reglagesDepuisConfig(null), maintenant, process.env);
          return {
            etat: "ok",
            sortie: sortiePorteDepuisVerdict(evaluerPorte(contenu, ctx)),
            coutUsd: 0,
          };
        } catch (err) {
          return {
            etat: "erreur",
            message: err instanceof Error ? err.message.slice(0, 200) : "erreur",
          };
        }
      },
      enregistrerRefus: async (l) => void issues.push(`${l.role}:${l.code}`),
      journaliser: async () => undefined,
      deposerEnRelecture: async () => undefined,
    };
    const issue = await lancerContenu(besoin, ports);
    return { issue, jetonsEntree: entree, jetonsSortie: sortie };
  };
}

// ── Point d'entrée ──────────────────────────────────────────────────────────────────────────────

export function lireOptions(argv: readonly string[]) {
  const val = (nom: string): string | undefined =>
    argv.find((a) => a.startsWith(`--${nom}=`))?.slice(nom.length + 3);
  const vrai = argv.includes("--vrai");
  if (vrai && argv.includes("--sec")) throw new Error("--sec et --vrai s'excluent");
  return {
    mode: (vrai ? "vrai" : "sec") as "sec" | "vrai",
    ids: val("ids")
      ?.split(",")
      .map((s) => s.trim())
      .filter(Boolean),
    graine: val("graine") !== undefined ? Number(val("graine")) : undefined,
    nombre: val("nombre") !== undefined ? Number(val("nombre")) : undefined,
    sortie: val("sortie") ?? SORTIE_DEFAUT,
  };
}

async function main(): Promise<void> {
  const o = lireOptions(process.argv.slice(2));
  const catalogue = lireIdentifiantsCatalogue(
    readFileSync(join(process.cwd(), CSV_TITRES), "utf8"),
  );
  const ids = choisirTitres(catalogue, { ids: o.ids, graine: o.graine, nombre: o.nombre });
  const lancer = o.mode === "vrai" ? await creerLanceurVrai() : creerLanceurSec();
  const bilan = await executerEssai({ mode: o.mode, ids, lancer });
  console.log(afficherBilan(bilan));
  writeFileSync(
    isAbsolute(o.sortie) ? o.sortie : join(process.cwd(), o.sortie),
    resumeMarkdown(bilan, new Date().toISOString().slice(0, 10)),
  );
  console.log(`Résumé écrit : ${o.sortie}`);
  process.exitCode = codeSortie(bilan);
}

if (process.argv[1] && /essai-chaine-souple\.[cm]?[tj]s$/.test(process.argv[1])) {
  main().catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(2);
  });
}
