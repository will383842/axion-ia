// Mise en forme de la liste « Points à vérifier » : titres en français simple, une seule ligne par
// passage, deux groupes et deux lignes repliées. Affichage seulement : rien n'est écrit ni jugé ici.

import { sansAccents } from "@/server/content-gen/quality/refus-non-forcables";

import type { GroupePoint, PointEnDoute } from "./points-en-doute";

/** Retire des titres les codes internes (critères, classes, identifiants, noms d'outils). */
export function sansCodes(titre: string): string {
  const net = titre
    .replace(/(?:fact-check|v[ée]rification finale) par claude/gi, "Vérification des faits")
    .replace(/\s*\(?(?<![\w/.-])B\d{2}[a-z]?(?![\w-])\)?/g, "")
    .replace(/(?<![\w/.-])ax-[a-z-]+/g, "encadré")
    .replace(/(?<![\w/.=?&-])review[-_ ]?queue(?![\w-])/gi, "relecture")
    .replace(/(?<![\w/.=?&-])[a-z0-9]+(?:_[a-z0-9]+)+(?![\w-])/g, "")
    // Un code retiré d'entre parenthèses ne laisse ni « () » ni « (, ».
    .replace(/\(\s*[,;]\s*/g, "(")
    .replace(/\s*\(\s*\)/g, "")
    .replace(/\s+/g, " ");
  const parts = net
    .split(/\s*:\s+|^\s*:\s*|\s*:\s*$/)
    .map((p) => p.trim())
    .filter(Boolean);
  const uniques = parts.filter(
    (p, i) => parts.findIndex((q) => q.toLowerCase() === p.toLowerCase()) === i,
  );
  const joint = uniques.join(" : ");
  return joint ? joint[0]!.toUpperCase() + joint.slice(1) : "Point à vérifier";
}

/** Deux titres du même thème disent le même problème. */
function theme(titre: string): string {
  const t = sansAccents(titre);
  if (/\bprix\b|\btarifs?\b/.test(t)) return "prix";
  if (/financement|\bcpf\b|qualiopi|\bopco\b/.test(t)) return "financement";
  if (/certification|partenariat/.test(t)) return "certification";
  if (/cache/.test(t)) return "cache";
  if (/\bfaits?\b|affirmation|chiffre|source|verifi/.test(t)) return "faits";
  if (/\blien\b/.test(t)) return "lien";
  return t;
}

const cle = (phrase: string): string =>
  sansAccents(phrase)
    .replace(/\s+/g, " ")
    .replace(/^[«"\s]+|[.…!?»"\s]+$/g, "");

/** `a` contient `b` sans couper un mot ni un nombre (« 500 € » n'est pas dans « 1 500 € »). */
function contient(a: string, b: string): boolean {
  if (b.length < 3) return a === b;
  for (let i = a.indexOf(b); i >= 0; i = a.indexOf(b, i + 1)) {
    const avant = a.slice(0, i);
    const apres = a.slice(i + b.length);
    if (!/[\p{L}\p{N}]$/u.test(avant) && !/\d\s$/.test(avant) && !/^[\p{L}\p{N}]/u.test(apres)) {
      return true;
    }
  }
  return false;
}

const MAX_POINTS = 30;

/** Les candidats arrivent dans l'ordre de priorité : bloquants, exemple, à lire, non examinées. */
export function regrouper(candidats: ReadonlyArray<PointEnDoute>): PointEnDoute[] {
  const gardes: Array<PointEnDoute & { themes: Set<string> }> = [];
  for (const p of candidats) {
    const groupe: GroupePoint = p.groupe ?? "lire";
    const t = theme(p.motif);
    const k = p.phrase ? cle(p.phrase) : "";
    if (groupe === "bloque") {
      // Entre bloquants, seuls les doublons exacts (même phrase, même motif) se confondent.
      if (gardes.some((g) => g.phrase === p.phrase && g.motif === p.motif)) continue;
    } else if (k) {
      const deja = gardes.find((g) => {
        if (!g.phrase) return false;
        const autre = cle(g.phrase);
        // Les montants d'exemple se comptent : seuls les doublons exacts s'y confondent.
        if (groupe === "exemple" && g.groupe === "exemple") return autre === k;
        return contient(autre, k) || contient(k, autre);
      });
      if (deja) {
        // Autre problème sur le même passage : ajouté à la ligne, le passage reste cité une fois.
        if (groupe === "lire" && deja.groupe !== "exemple") {
          if (!deja.themes.has(t)) {
            deja.themes.add(t);
            const i = gardes.indexOf(deja);
            gardes[i] = { ...deja, motif: `${deja.motif} ; ${p.motif}` };
          }
        }
        continue;
      }
    } else if (
      gardes.some((g) => g.motif === p.motif || (g.groupe === "bloque" && g.themes.has(t)))
    ) {
      continue;
    }
    gardes.push({ ...p, groupe, themes: new Set([t]) });
  }
  // Plafond de la liste : seul « À lire » est rogné, pour que les comptes repliés restent justes.
  const points = gardes.map(({ themes: _themes, ...p }) => p);
  let place = MAX_POINTS - points.filter((p) => p.groupe !== "lire").length;
  // La ligne « et N autres points » tient elle-même dans le plafond.
  if (points.length > MAX_POINTS) place -= 1;
  const montres = points.filter((p) => p.groupe !== "lire" || place-- > 0);
  const n = points.length - montres.length;
  if (n > 0) {
    const motif = n > 1 ? `et ${n} autres points` : "et 1 autre point";
    montres.push({ phrase: null, motif, groupe: "lire" });
  }
  return montres;
}
