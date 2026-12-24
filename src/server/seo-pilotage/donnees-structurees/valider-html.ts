/**
 * Validation du JSON-LD TEL QUE SERVI (P-dc-1) : extrait les `<script type="application/ld+json">` du HTML,
 * les analyse, et applique les règles par type. Pur : aucune entrée-sortie.
 *
 * Règles : JSON non analysable = erreur ; type retiré par Google = avertissement ; QAPage hors forum = erreur ;
 * JobPosting sans `jobLocation` ni `TELECOMMUTE` = erreur ; propriété requise absente = erreur ;
 * absence d'un type attendu = erreur, sauf si le registre des absences voulues la couvre.
 * Page indexable qui bride les extraits (`nosnippet`, `max-snippet` ≠ -1, `noarchive`, `nocache`) = erreur ;
 * date de publication ou de modification dans le futur = erreur.
 */
import { typeGoogle } from "./types-google";
import { TYPE_JOB_POSTING } from "../adaptateur/axion-lib-seo-job-posting";

export type Gravite = "erreur" | "avertissement";
export interface Constat {
  readonly gravite: Gravite;
  readonly regle: string;
  readonly detail: string;
}
export type Verdict = "ok" | "avertissement" | "erreur";

export interface OptionsValidation {
  /** La page est un forum : seul cas où QAPage est admis. */
  readonly forum?: boolean;
  /** Types que la page doit porter. */
  readonly attendus?: ReadonlyArray<string>;
  /** Registre des absences voulues : types attendus qu'on ne déclare volontairement pas. */
  readonly absencesVoulues?: ReadonlyArray<string>;
  /** Instant de la mesure (contrôle des dates). Défaut : maintenant. */
  readonly maintenant?: Date;
}

export interface ResultatValidation {
  readonly verdict: Verdict;
  readonly balises: number;
  readonly types: ReadonlyArray<string>;
  readonly constats: ReadonlyArray<Constat>;
}

type Noeud = Record<string, unknown>;

const BALISE = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
const TYPE_LD =
  /\btype\s*=\s*(?:"application\/ld\+json"|'application\/ld\+json'|application\/ld\+json)/i;

/** Contenus bruts des balises JSON-LD d'un HTML. */
export function extraireJsonLd(html: string): string[] {
  const sortie: string[] = [];
  for (const m of html.matchAll(BALISE)) {
    if (TYPE_LD.test(m[1] ?? "")) sortie.push((m[2] ?? "").trim());
  }
  return sortie;
}

const estNoeud = (v: unknown): v is Noeud =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** Aplatit `@graph` et listes en nœuds. */
function aplatir(v: unknown, sortie: Noeud[] = []): Noeud[] {
  if (Array.isArray(v)) v.forEach((x) => aplatir(x, sortie));
  else if (estNoeud(v)) {
    if (Array.isArray(v["@graph"])) aplatir(v["@graph"], sortie);
    else sortie.push(v);
  }
  return sortie;
}

export function typesDuNoeud(n: Noeud): string[] {
  const t = n["@type"];
  if (Array.isArray(t)) return t.filter((x): x is string => typeof x === "string");
  return typeof t === "string" ? [t] : [];
}

const plein = (v: unknown): boolean =>
  v !== undefined &&
  v !== null &&
  !(typeof v === "string" && v.trim() === "") &&
  !(Array.isArray(v) && v.length === 0);

const META = /<meta\b[^>]*>/gi;
const attribut = (balise: string, nom: string): string =>
  new RegExp(`\\s${nom}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i")
    .exec(balise)
    ?.slice(1)
    .find((v) => v !== undefined) ?? "";

/** Directives `robots` / `googlebot` qui brident les extraits d'une page indexable. */
export function directivesBridantes(html: string): string[] {
  const directives: string[] = [];
  for (const [balise] of html.matchAll(META)) {
    const nom = attribut(balise, "name").toLowerCase();
    if (nom !== "robots" && nom !== "googlebot") continue;
    for (const d of attribut(balise, "content").split(","))
      directives.push(d.trim().toLowerCase().replace(/\s+/g, ""));
  }
  if (directives.some((d) => d === "noindex" || d === "none")) return [];
  return [
    ...new Set(
      directives.filter(
        (d) =>
          d === "nosnippet" ||
          d === "noarchive" ||
          d === "nocache" ||
          (d.startsWith("max-snippet:") && d !== "max-snippet:-1"),
      ),
    ),
  ];
}

/** Dates qui disent « ceci a été publié ou changé » : jamais dans le futur. */
const CHAMPS_DATE = ["datePublished", "dateModified", "dateCreated", "uploadDate", "datePosted"];
/** Marge pour les fuseaux : une date du jour écrite à l'heure de Paris n'est pas « future ». */
const MARGE_DATE_MS = 24 * 60 * 60 * 1000;

function datesFutures(v: unknown, limite: number, sortie: string[] = []): string[] {
  if (Array.isArray(v)) v.forEach((x) => datesFutures(x, limite, sortie));
  else if (estNoeud(v)) {
    for (const [champ, valeur] of Object.entries(v)) {
      if (CHAMPS_DATE.includes(champ) && typeof valeur === "string") {
        if (Date.parse(valeur) > limite) sortie.push(`${champ} : ${valeur}`);
      } else datesFutures(valeur, limite, sortie);
    }
  }
  return sortie;
}

export function validerHtml(html: string, options: OptionsValidation = {}): ResultatValidation {
  const constats: Constat[] = [];
  const bruts = extraireJsonLd(html);
  const noeuds: Noeud[] = [];
  bruts.forEach((brut, i) => {
    try {
      aplatir(JSON.parse(brut) as unknown, noeuds);
    } catch {
      constats.push({
        gravite: "erreur",
        regle: "json-illisible",
        detail: `Balise ${i + 1} : JSON non analysable.`,
      });
    }
  });

  for (const directive of directivesBridantes(html)) {
    constats.push({
      gravite: "erreur",
      regle: "extrait-bride",
      detail: `Page indexable avec « ${directive} ».`,
    });
  }
  const limite = (options.maintenant ?? new Date()).getTime() + MARGE_DATE_MS;
  for (const date of datesFutures(noeuds, limite)) {
    constats.push({ gravite: "erreur", regle: "date-future", detail: `${date} (dans le futur).` });
  }

  const types = new Set<string>();
  for (const n of noeuds) {
    const ts = typesDuNoeud(n);
    if (ts.length === 0) {
      constats.push({ gravite: "erreur", regle: "type-absent", detail: "Nœud sans @type." });
    }
    for (const t of ts) {
      types.add(t);
      const fiche = typeGoogle(t);
      if (fiche?.statut === "retire") {
        constats.push({
          gravite: "avertissement",
          regle: "type-retire",
          detail: `${t} : résultat enrichi retiré par Google (${fiche.date ?? "date inconnue"}).`,
        });
      }
      if (t === "QAPage" && options.forum !== true) {
        constats.push({
          gravite: "erreur",
          regle: "qapage-hors-forum",
          detail: "QAPage sur une page qui n'est pas un forum.",
        });
      }
      if (t === TYPE_JOB_POSTING) {
        const teletravail = n["jobLocationType"] === "TELECOMMUTE";
        if (!plein(n["jobLocation"]) && !teletravail) {
          constats.push({
            gravite: "erreur",
            regle: "jobposting-sans-lieu",
            detail: "JobPosting sans jobLocation ni jobLocationType TELECOMMUTE.",
          });
        }
      }
      for (const exigence of fiche?.requis ?? []) {
        const champs = Array.isArray(exigence) ? exigence : [exigence as string];
        if (!champs.some((c) => plein(n[c]))) {
          constats.push({
            gravite: fiche?.ineligibleVoulu ? "avertissement" : "erreur",
            regle: fiche?.ineligibleVoulu ? "ineligible" : "champ-requis",
            detail: `${t} : ${champs.join(" ou ")} absent.`,
          });
        }
      }
      for (const [champ, [min, max]] of Object.entries(fiche?.longueurs ?? {})) {
        const valeur = n[champ];
        if (typeof valeur === "string" && (valeur.length < min || valeur.length > max)) {
          constats.push({
            gravite: "avertissement",
            regle: "longueur",
            detail: `${t} : ${champ} de ${valeur.length} caractères (${min} à ${max}).`,
          });
        }
      }
    }
  }

  for (const attendu of options.attendus ?? []) {
    if (types.has(attendu)) continue;
    if ((options.absencesVoulues ?? []).includes(attendu)) continue;
    constats.push({
      gravite: "erreur",
      regle: "type-attendu-absent",
      detail: `${attendu} attendu et absent.`,
    });
  }

  const verdict: Verdict = constats.some((c) => c.gravite === "erreur")
    ? "erreur"
    : constats.length > 0
      ? "avertissement"
      : "ok";
  return { verdict, balises: bruts.length, types: [...types].sort(), constats };
}
