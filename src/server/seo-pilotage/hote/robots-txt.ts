/**
 * Lecture d'un robots.txt (lot 25) : analyse, décision « autorisé ? » par plus long motif (RFC 9309)
 * et contrôle des robots qui comptent pour la visibilité. Fonctions pures : aucune lecture réseau.
 */

export interface RegleRobots {
  readonly type: "allow" | "disallow";
  readonly motif: string;
}
export interface GroupeRobots {
  readonly agents: ReadonlyArray<string>;
  readonly regles: ReadonlyArray<RegleRobots>;
}

/** Robots qu'aucune ligne du robots.txt servi ne doit bloquer (Googlebot, Bing et robots d'IA de citation). */
export const AGENTS_A_NE_PAS_BLOQUER = [
  "Googlebot",
  "Bingbot",
  "GPTBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "ClaudeBot",
  "Claude-SearchBot",
  "PerplexityBot",
  "Google-Extended",
] as const;

/** Taille maximale lue par Google : 500 Kio. */
export const TAILLE_MAX_ROBOTS_OCTETS = 500 * 1024;

export function analyserRobots(texte: string): {
  groupes: GroupeRobots[];
  sitemaps: string[];
} {
  const groupes: GroupeRobots[] = [];
  const sitemaps: string[] = [];
  let agents: string[] = [];
  let regles: RegleRobots[] = [];
  let enRegles = false;
  const fermer = (): void => {
    if (agents.length > 0) groupes.push({ agents, regles });
    agents = [];
    regles = [];
    enRegles = false;
  };
  for (const brute of texte.split(/\r?\n/)) {
    const ligne = brute.replace(/#.*$/, "").trim();
    if (ligne === "") continue;
    const i = ligne.indexOf(":");
    if (i < 0) continue;
    const cle = ligne.slice(0, i).trim().toLowerCase();
    const valeur = ligne.slice(i + 1).trim();
    if (cle === "user-agent") {
      if (enRegles) fermer();
      agents.push(valeur.toLowerCase());
    } else if (cle === "allow" || cle === "disallow") {
      if (agents.length === 0) continue;
      enRegles = true;
      // `Disallow:` vide = tout autorisé : aucune règle.
      if (valeur !== "") regles.push({ type: cle, motif: valeur });
    } else if (cle === "sitemap") {
      if (valeur !== "") sitemaps.push(valeur);
    }
  }
  fermer();
  return { groupes, sitemaps };
}

const NON_RESERVE = /^[A-Za-z0-9\-._~]$/;

/**
 * Forme commune d'un chemin ou d'un motif (RFC 9309 § 2.2.2) : caractères non ASCII encodés en
 * UTF-8 `%XX`, `%xx` en majuscules, `%XX` d'un caractère non réservé décodé. `*` et `$` intacts.
 */
export function normaliserChemin(s: string): string {
  let sortie = "";
  const cars = [...s];
  for (let i = 0; i < cars.length; i++) {
    const c = cars[i] ?? "";
    if (c === "%" && /^[0-9A-Fa-f]{2}$/.test((cars[i + 1] ?? "") + (cars[i + 2] ?? ""))) {
      const hex = `${cars[i + 1]}${cars[i + 2]}`.toUpperCase();
      const dec = String.fromCharCode(parseInt(hex, 16));
      sortie += NON_RESERVE.test(dec) ? dec : `%${hex}`;
      i += 2;
    } else if (c.codePointAt(0)! > 0x7e || c.codePointAt(0)! <= 0x20) {
      sortie += encodeURIComponent(c);
    } else {
      sortie += c;
    }
  }
  return sortie;
}

function motifVersRegex(motif: string): RegExp {
  const fin = motif.endsWith("$");
  const corps = (fin ? motif.slice(0, -1) : motif)
    .replace(/[.+?^${}()|[\]\\]/g, "\\$&")
    .replace(/\*/g, ".*");
  return new RegExp(`^${corps}${fin ? "$" : ""}`);
}

/** Jeton produit d'une ligne `User-agent` (« Googlebot/2.1 » → « googlebot »). */
const jeton = (x: string): string => (x.split("/")[0] ?? "").trim().toLowerCase();

/**
 * Groupes qui s'appliquent à l'agent : ceux qui le nomment EXACTEMENT (RFC 9309 § 2.2.1, casse
 * ignorée), sinon `*`. Un groupe `User-agent: bot` ou `User-agent:` vide ne vise pas Googlebot.
 */
function groupesPour(groupes: ReadonlyArray<GroupeRobots>, agent: string): GroupeRobots[] {
  const a = jeton(agent);
  const nommes = groupes.filter((g) =>
    g.agents.some((x) => x !== "*" && x !== "" && jeton(x) === a),
  );
  if (nommes.length > 0) return nommes;
  return groupes.filter((g) => g.agents.includes("*"));
}

/** Plus long motif gagnant ; à égalité, `allow` l'emporte. `chemin` contient la requête (`?…`). */
export function estAutorise(
  groupes: ReadonlyArray<GroupeRobots>,
  agent: string,
  chemin: string,
): boolean {
  let meilleur: { longueur: number; type: "allow" | "disallow" } | null = null;
  const c = normaliserChemin(chemin);
  for (const g of groupesPour(groupes, agent)) {
    for (const r of g.regles) {
      const motif = normaliserChemin(r.motif);
      if (!motifVersRegex(motif).test(c)) continue;
      const longueur = motif.length;
      if (
        meilleur === null ||
        longueur > meilleur.longueur ||
        (longueur === meilleur.longueur && r.type === "allow")
      ) {
        meilleur = { longueur, type: r.type };
      }
    }
  }
  return meilleur === null || meilleur.type === "allow";
}

/** Agents de la liste que le robots.txt bloque sur `/` (ou sur un chemin témoin). */
export function agentsBloques(
  texte: string,
  agents: ReadonlyArray<string> = AGENTS_A_NE_PAS_BLOQUER,
  chemins: ReadonlyArray<string> = ["/", "/fr"],
): string[] {
  const { groupes } = analyserRobots(texte);
  return agents.filter((agent) => chemins.some((c) => !estAutorise(groupes, agent, c)));
}

/** Lignes de directive normalisées d'un robots.txt (sans commentaire, sans ligne vide, casse de la clé unifiée). */
export function directivesNormalisees(texte: string): string[] {
  const sortie: string[] = [];
  for (const brute of texte.split(/\r?\n/)) {
    const ligne = brute.replace(/#.*$/, "").trim();
    const i = ligne.indexOf(":");
    if (i < 0) continue;
    sortie.push(`${ligne.slice(0, i).trim().toLowerCase()}: ${ligne.slice(i + 1).trim()}`);
  }
  return sortie;
}

/** Sérialise le résultat de `robots()` de Next (mêmes directives, même ordre). */
export function serialiserRobots(r: { rules: unknown; sitemap?: string | string[] }): string {
  const liste = (Array.isArray(r.rules) ? r.rules : [r.rules]) as ReadonlyArray<{
    userAgent?: string | string[];
    allow?: string | string[];
    disallow?: string | string[];
  }>;
  const v = (x: string | string[] | undefined): string[] =>
    x === undefined ? [] : Array.isArray(x) ? x : [x];
  const blocs = liste.map((g) =>
    [
      ...v(g.userAgent ?? "*").map((u) => `User-Agent: ${u}`),
      ...v(g.allow).map((u) => `Allow: ${u}`),
      ...v(g.disallow).map((u) => `Disallow: ${u}`),
    ].join("\n"),
  );
  const sm = v(r.sitemap).map((s) => `Sitemap: ${s}`);
  return [...blocs, sm.join("\n")].filter((b) => b !== "").join("\n\n") + "\n";
}

export interface ComparaisonRobots {
  /** Directives attendues (celles de `robots()`) absentes du fichier servi. */
  readonly manquantes: string[];
  /** Directives servies absentes de `robots()` (ex. ajoutées par Cloudflare). */
  readonly ajoutees: string[];
}

export function comparerRobots(servi: string, attendu: string): ComparaisonRobots {
  const s = directivesNormalisees(servi);
  const a = directivesNormalisees(attendu);
  const ensS = new Set(s);
  const ensA = new Set(a);
  return {
    manquantes: a.filter((l) => !ensS.has(l)),
    ajoutees: s.filter((l) => !ensA.has(l)),
  };
}
