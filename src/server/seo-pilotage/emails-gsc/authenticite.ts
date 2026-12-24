/**
 * D'où vient vraiment un message de la boîte Search Console (O12) ? Module PUR.
 *
 * CE QUI EST PROUVÉ quand le verdict est « prouvee » : le serveur Zoho qui a reçu le message dit avoir
 * vérifié une signature DKIM de `google.com` (ou DMARC réussi pour `google.com`). Cette signature couvre
 * l'expéditeur affiché et le corps : elle survit à un transfert AUTOMATIQUE qui ne modifie pas le message.
 * CE QUI NE L'EST PAS : nous ne recalculons pas la signature, nous croyons l'en-tête
 * `Authentication-Results` de Zoho ; et un vrai message de Google peut concerner un autre site que le nôtre.
 *
 * SPF ne compte jamais : après un transfert il parle du serveur qui transfère, pas de Google.
 * Un transfert manuel (bouton « Transférer ») crée un nouveau message : toujours refusé.
 * Dans le doute, le message est refusé.
 */

/** Expéditeurs connus de la Search Console, adresse exacte : eux seuls ouvrent une alerte grave. */
export const EXPEDITEURS_SEARCH_CONSOLE: ReadonlyArray<string> = [
  "sc-noreply@google.com",
  "wmt-noreply@google.com",
];
const DOMAINE = "google.com";
/** Nom des serveurs de réception Zoho, en entier : `mx.zoho.eu`, `mx.zohomail.eu`. */
const SERVEUR_ZOHO = /^mx\.zoho(mail)?\.(eu|com)$/;
const LONGUEUR_MAX = 20_000;

export type Provenance = "prouvee" | "non_prouvee";

const chevrons = (s: string): string => s.replace(/&lt;/gi, "<").replace(/&gt;/gi, ">");

/** L'adresse d'un « De » qui n'en porte qu'UNE ; `null` sinon. */
export function adresseUnique(brut: string): string | null {
  const s = chevrons(brut.slice(0, 1_000)).trim().toLowerCase();
  const m = /^(?:[^<>]*<([^<>\s,]+)>|([^<>\s,]+))$/.exec(s);
  const a = m?.[1] ?? m?.[2] ?? "";
  return /^[^\s@"]+@[^\s@"]+$/.test(a) ? a : null;
}

export function estExpediteurSearchConsole(brut: string): boolean {
  const a = adresseUnique(brut);
  return a !== null && EXPEDITEURS_SEARCH_CONSOLE.includes(a);
}

/** Adresse unique du domaine exact `google.com` : une adresse d'envoi que nous ne connaissons pas encore. */
export function estAdresseGoogle(brut: string): boolean {
  return adresseUnique(brut)?.split("@")[1] === DOMAINE;
}

/** Retire commentaires (imbriqués) et chaînes entre guillemets : l'expéditeur peut y écrire ce qu'il veut. */
function sansTexteLibre(s: string): string {
  let sortie = "";
  let niveau = 0;
  let guillemets = false;
  for (let i = 0; i < s.length; i += 1) {
    const c = s[i];
    if (c === "\\" && (guillemets || niveau > 0)) i += 1;
    else if (guillemets) guillemets = c !== '"';
    else if (niveau > 0) niveau += c === "(" ? 1 : c === ")" ? -1 : 0;
    else if (c === '"') guillemets = true;
    else if (c === "(") {
      niveau = 1;
      sortie += " ";
    } else sortie += c;
  }
  return sortie;
}

interface Resultat {
  readonly methode: string;
  readonly issue: string;
  readonly proprietes: ReadonlyMap<string, string>;
}

/** Résultats d'un en-tête posé par Zoho ; `null` si un autre serveur l'a écrit. */
function lireResultats(brut: string): Resultat[] | null {
  const [serveur = "", ...reste] = sansTexteLibre(chevrons(brut)).toLowerCase().split(";");
  if (!SERVEUR_ZOHO.test(serveur.trim())) return null;
  return reste.flatMap((morceau) => {
    const [tete = "", ...props] = morceau.trim().split(/\s+/);
    const [methode = "", issue = ""] = tete.split("=");
    if (!methode || !issue) return [];
    const proprietes = new Map<string, string>();
    for (const p of props) {
      const i = p.indexOf("=");
      if (i > 0) proprietes.set(p.slice(0, i), p.slice(i + 1).replace(/[<>]/g, ""));
    }
    return [{ methode, issue, proprietes }];
  });
}

/** Domaine exact d'une valeur `google.com`, `@google.com` ou `nom@google.com`. */
const domaineDe = (v: string | undefined): string => (v ?? "").split("@").at(-1) ?? "";

function prouveGoogle(resultats: ReadonlyArray<Resultat>): boolean {
  if (resultats.some((r) => r.methode === "dmarc" && r.issue === "fail")) return false;
  return resultats.some((r) => {
    if (r.issue !== "pass") return false;
    if (r.methode === "dkim") {
      const d = r.proprietes.get("header.d") ?? r.proprietes.get("header.i");
      return domaineDe(d) === DOMAINE;
    }
    return r.methode === "dmarc" && domaineDe(r.proprietes.get("header.from")) === DOMAINE;
  });
}

/**
 * Verdict sur les en-têtes (noms en minuscules). TOUS les résultats signés du nom de Zoho doivent prouver
 * Google : l'expéditeur peut ajouter un faux en-tête à côté du vrai, et leur ordre n'est pas garanti ici.
 */
export function provenance(entetes: Readonly<Record<string, readonly string[]>>): Provenance {
  const de = entetes["from"] ?? [];
  if (de.length !== 1 || !estAdresseGoogle(de[0]!)) return "non_prouvee";
  const bruts = entetes["authentication-results"] ?? [];
  if (bruts.some((b) => b.length > LONGUEUR_MAX)) return "non_prouvee";
  const zoho = bruts.map(lireResultats).filter((r): r is Resultat[] => r !== null);
  return zoho.length > 0 && zoho.every(prouveGoogle) ? "prouvee" : "non_prouvee";
}
