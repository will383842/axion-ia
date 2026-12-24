/**
 * Analyse du CSV de reprise d'historique (module PUR, sans React ni serveur),
 * lue par `ImportFacturesHistoriqueForm`.
 */

import type { RegimeTva } from "@/server/qualiopi/legal/tva";

export interface FactureImport {
  numero: string;
  dateEmission: string;
  clientNom: string;
  montantHtCents: number;
  montantTtcCents?: number;
  statut: "emise" | "payee";
  activite?: "formation" | "un_a_un" | "audit" | "implementation" | "site_web";
  regimeTva?: RegimeTva;
}

const ACTIVITES = ["formation", "un_a_un", "audit", "implementation", "site_web"] as const;

/** Valeurs acceptées dans la colonne `regime_tva` (après trim, sans accents, en minuscules). */
const REGIMES_SAISIS = new Map<string, RegimeTva>([
  ["assujetti", "assujetti"],
  ["exoneration_261", "exoneration_261"],
  ["exoneration", "exoneration_261"],
  ["franchise_293b", "franchise_293b"],
  ["franchise", "franchise_293b"],
]);

/**
 * Convertit un montant en centimes entiers. Gère les formats FR ET EN :
 * « 1 234,56 » / « 1.234,56 » (FR), « 1234.56 » / « 1,234.56 » (EN),
 * « 1.500 » / « 1,500 » (milliers sans décimale → 1500).
 *
 * Règle robuste (monétaire) : on regarde le DERNIER séparateur. S'il est suivi
 * d'exactement 1 ou 2 chiffres → c'est la décimale (les autres séparateurs sont
 * des milliers, retirés). S'il est suivi de 3 chiffres (ou 0) → c'est un
 * séparateur de milliers (un montant n'a jamais 3 décimales) → tous retirés,
 * entier. Lève l'ambiguïté « 1.500 » qui vaut 1500 €, pas 1,50 €.
 */
function euroToCents(raw: string): number | null {
  const s = raw.replace(/[^0-9,.-]/g, "");
  if (s === "" || s === "-") return null;
  const lastSep = Math.max(s.lastIndexOf(","), s.lastIndexOf("."));
  let normalized: string;
  if (lastSep === -1) {
    normalized = s;
  } else {
    const decimals = s.length - lastSep - 1;
    if (decimals === 1 || decimals === 2) {
      // Séparateur décimal : on retire les groupements dans la partie entière.
      const intPart = s.slice(0, lastSep).replace(/[.,]/g, "");
      const decPart = s.slice(lastSep + 1);
      normalized = `${intPart}.${decPart}`;
    } else {
      // Séparateur(s) de milliers uniquement → entier en euros.
      normalized = s.replace(/[.,]/g, "");
    }
  }
  const n = Number.parseFloat(normalized);
  if (!Number.isFinite(n)) return null;
  return Math.round(n * 100);
}

/** Découpe une ligne CSV en champs (séparateur donné), gère les guillemets doubles. */
function splitCsvLine(line: string, delimiter: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      out.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

function normalizeHeader(h: string): string {
  return h
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "") // retire les diacritiques (NFD)
    .replace(/[^a-z0-9]/g, "");
}

/** Parse le CSV en factures + collecte les erreurs de ligne (1-indexées). */
export function parseCsv(text: string): { factures: FactureImport[]; erreurs: string[] } {
  const erreurs: string[] = [];
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l !== "");
  if (lines.length < 2) {
    return {
      factures: [],
      erreurs: ["Le fichier ne contient pas de données (en-tête + 1 ligne)."],
    };
  }

  const headerLine = lines[0] ?? "";
  const delimiter =
    (headerLine.match(/;/g)?.length ?? 0) >= (headerLine.match(/,/g)?.length ?? 0) ? ";" : ",";
  const titres = splitCsvLine(headerLine, delimiter);
  const headers = titres.map(normalizeHeader);
  const col = (names: string[]): number => headers.findIndex((h) => names.includes(h));

  const iNumero = col(["numero", "num", "facture"]);
  const iDate = col(["dateemission", "date", "dateemise", "emisele"]);
  const iClient = col(["clientnom", "client", "raisonsociale", "nom"]);
  const iHt = col(["montantht", "ht", "montanthteur"]);
  const iTtc = col(["montantttc", "ttc", "montantttceur"]);
  const iStatut = col(["statut", "status", "etat"]);
  const iActivite = col(["activite", "activity"]);
  const iRegime = col(["regimetva", "regimedetva"]);

  const missing: string[] = [];
  if (iNumero < 0) missing.push("numero");
  if (iDate < 0) missing.push("date_emission");
  if (iClient < 0) missing.push("client_nom");
  if (iHt < 0) missing.push("montant_ht");
  if (iStatut < 0) missing.push("statut");
  if (missing.length > 0) {
    return { factures: [], erreurs: [`Colonnes manquantes : ${missing.join(", ")}.`] };
  }

  // « Régime » seul, ou « R?gime » d'un fichier non UTF-8 : l'ignorer ferait
  // partir la facture comme assujettie, sans rattrapage possible ensuite.
  if (iRegime < 0) {
    const iProche = headers.findIndex((h) => h.includes("gime"));
    if (iProche >= 0) {
      return {
        factures: [],
        erreurs: [
          `Colonne « ${titres[iProche]} » non reconnue : renommez-la « regime_tva » s'il s'agit du régime de TVA, sinon retirez-la.`,
        ],
      };
    }
  }

  const factures: FactureImport[] = [];
  for (let r = 1; r < lines.length; r++) {
    const rowLine = lines[r];
    if (rowLine === undefined) continue;
    const cells = splitCsvLine(rowLine, delimiter);
    const numero = (cells[iNumero] ?? "").trim();
    const dateEmission = (cells[iDate] ?? "").trim();
    const clientNom = (cells[iClient] ?? "").trim();
    const htCents = euroToCents(cells[iHt] ?? "");
    const statutRaw = (cells[iStatut] ?? "").trim().toLowerCase();

    if (numero === "" || clientNom === "" || dateEmission === "" || htCents === null) {
      erreurs.push(`Ligne ${r + 1} : champ obligatoire manquant ou montant HT invalide.`);
      continue;
    }
    // Bornes du schéma serveur revalidées ici pour NE PAS faire échouer tout le
    // lot sur une seule ligne (le serveur rejette sinon l'import entier).
    if (numero.length < 3 || numero.length > 40) {
      erreurs.push(`Ligne ${r + 1} : numéro « ${numero} » invalide (3 à 40 caractères).`);
      continue;
    }
    if (clientNom.length > 250) {
      erreurs.push(`Ligne ${r + 1} : nom client trop long (250 caractères max).`);
      continue;
    }
    if (statutRaw !== "emise" && statutRaw !== "payee") {
      erreurs.push(`Ligne ${r + 1} : statut « ${statutRaw} » invalide (emise|payee).`);
      continue;
    }

    const facture: FactureImport = {
      numero,
      dateEmission,
      clientNom,
      montantHtCents: htCents,
      statut: statutRaw,
    };
    if (iTtc >= 0) {
      const ttcRaw = cells[iTtc] ?? "";
      const ttc = euroToCents(ttcRaw);
      if (ttc !== null) {
        facture.montantTtcCents = ttc;
      } else if (ttcRaw !== "") {
        erreurs.push(`Ligne ${r + 1} : montant TTC « ${ttcRaw} » invalide.`);
        continue;
      }
    }
    if (iActivite >= 0) {
      const act = (cells[iActivite] ?? "").trim().toLowerCase();
      if ((ACTIVITES as readonly string[]).includes(act)) {
        facture.activite = act as (typeof ACTIVITES)[number];
      }
    }
    const regimeRaw = iRegime >= 0 ? (cells[iRegime] ?? "").trim() : "";
    if (regimeRaw !== "") {
      const cle = regimeRaw
        .normalize("NFD")
        .replace(/\p{Diacritic}/gu, "")
        .toLowerCase();
      const regime = REGIMES_SAISIS.get(cle);
      if (regime === undefined) {
        erreurs.push(
          `Ligne ${r + 1} : régime de TVA « ${regimeRaw} » inconnu (assujetti, exoneration, franchise).`,
        );
        continue;
      }
      // Même règle que le serveur, pour ne pas faire échouer tout le lot.
      if (regime !== "assujetti" && (facture.montantTtcCents ?? htCents) !== htCents) {
        erreurs.push(
          `Ligne ${r + 1} : facture « ${numero} » avec un régime sans TVA, mais le TTC diffère du HT.`,
        );
        continue;
      }
      facture.regimeTva = regime;
    }
    factures.push(facture);
  }

  return { factures, erreurs };
}
