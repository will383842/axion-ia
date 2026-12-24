/**
 * Refuse une branche de l'équipe SEO qui recopie le dossier PRIVÉ dans le dépôt PUBLIC (lot A, relecture 472).
 * Usage (pousser.sh) : node fuite-dossier.mjs <termes.json> <messages> <diff> <branche>
 *   termes.json  {"q": [requêtes], "n": [nombres]}, tirés du dossier par le runner, jamais par l'agent
 *   messages     messages de commit ; diff : sortie de `git log -p -U0` ; branche : son nom
 * Codes : 0 rien trouvé ; 3 reprise trouvée ; tout autre = contrôle impossible, à traiter comme un refus.
 * N'affiche RIEN : le journal est public.
 *
 * CE QUE ÇA NE VOIT PAS : une requête d'un seul mot, un nombre de moins de trois chiffres sans « clics », « impressions »
 * ou « visites » à côté, une valeur arrondie, paraphrasée ou encodée. Filet contre l'étourderie, pas contre une volonté de fuite.
 */
import { readFileSync } from "node:fs";

const mots = (s) =>
  ` ${s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()} `;

/** Lignes ajoutées, et chemin des seuls fichiers neufs (un chemin déjà public n'apprend rien). */
function ajouts(diff) {
  const garde = [];
  let entete = true;
  let neuf = false;
  for (const l of diff.split("\n")) {
    if (l.startsWith("diff --git ")) {
      entete = true;
      neuf = false;
    } else if (l.startsWith("@@")) entete = false;
    else if (!entete && l.startsWith("+")) garde.push(l.slice(1));
    else if (entete && l === "--- /dev/null") neuf = true;
    else if (entete && neuf && l.startsWith("+++ ")) garde.push(l.slice(6));
  }
  return garde.join("\n");
}

/** Écritures d'un nombre : 4321, 4 321, 4.321, 4,321 ; 17.25, 17,25. */
function motifNombre(n) {
  const [entier, decimales] = String(Math.abs(n)).split(".");
  const groupes = entier.replace(/\B(?=(\d{3})+$)/g, "[ .,]?");
  return `(?<![0-9])${groupes}${decimales ? `[.,]${decimales}` : ""}(?![0-9])`;
}

const [fTermes, fMessages, fDiff, branche] = process.argv.slice(2);
const { q, n } = JSON.parse(readFileSync(fTermes, "utf8"));
if (!Array.isArray(q) || !Array.isArray(n) || !branche) process.exit(2);

const texte = [branche, readFileSync(fMessages, "utf8"), ajouts(readFileSync(fDiff, "utf8"))].join(
  "\n",
);
const enMots = mots(texte);
const requetes = q.map(mots).filter((r) => r.trim().includes(" "));
const chiffres = texte.replace(/\s/g, " ").replace(/(?<=[0-9])_(?=[0-9])/g, "");
const nombres = n.filter((x) => String(x).replace(/[^0-9]/g, "").length >= 3).map(motifNombre);

const repris =
  requetes.some((r) => enMots.includes(r)) ||
  nombres.some((m) => new RegExp(m).test(chiffres)) ||
  /[0-9] ?(clic|click|impression|visite)/i.test(chiffres);
process.exit(repris ? 3 : 0);
