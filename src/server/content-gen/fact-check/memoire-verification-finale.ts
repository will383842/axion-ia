/**
 * Mémoire de la vérification finale : le résultat d'un lot déjà payé est gardé dans le JSON du job
 * (`ContentGenJob.outputJsonRaw`, colonne existante) dès qu'il est obtenu. Si la file relance le job
 * avant l'écriture finale, le lot n'est pas repayé.
 *
 * Réutilisé seulement si l'empreinte est identique (`empreinteVerificationFinale` : texte, lot et tout
 * ce qui change le verdict). Un appel en échec ou une réponse incomplète lève : il n'arrive jamais ici.
 * Module PUR : aucune base. Tout JSON de forme inattendue vaut « rien en mémoire » (on repaie).
 */
import type {
  DossierPreuves,
  PhraseVerifiee,
  Preuve,
  ResultatVerificationFinale,
} from "./verificateur-deux-phases";

/** Clé du JSON du job. Retirée de la sortie reprise : jamais dans l'article final. */
export const CLE_VERIFICATION_PAYEE = "verificationFinalePayee";

export interface LotVerifie {
  readonly empreinte: string;
  readonly resultat: ResultatVerificationFinale;
}

export interface MemoireVerification {
  readonly version: 1;
  /** Dossier qui a servi : il entre dans l'empreinte, la relance doit donc repartir du même. */
  readonly dossier: DossierPreuves | null;
  readonly lots: ReadonlyArray<LotVerifie>;
}

export interface PortMemoireVerification {
  readonly lire: () => MemoireVerification | null;
  /** Au mieux : un échec d'écriture ne change jamais le verdict. */
  readonly enregistrer: (memoire: MemoireVerification) => Promise<unknown>;
}

type Objet = Record<string, unknown>;
const objet = (v: unknown): Objet | null =>
  typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Objet) : null;
const texte = (v: unknown): v is string => typeof v === "string";
const montant = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0;

function sourcesValides(v: unknown): v is ReadonlyArray<{ url: string; title: string }> {
  return Array.isArray(v) && v.every((s) => texte(objet(s)?.["url"]) && texte(objet(s)?.["title"]));
}

function preuveValide(v: unknown): v is Preuve {
  const p = objet(v);
  return (
    p !== null &&
    ["affirmation", "url", "titreSource", "extrait", "consulteLe", "expireLe"].every((k) =>
      texte(p[k]),
    ) &&
    (p["chiffre"] === null || texte(p["chiffre"]))
  );
}

function dossierValide(v: unknown): v is DossierPreuves {
  const d = objet(v);
  return (
    d !== null &&
    Array.isArray(d["preuves"]) &&
    d["preuves"].every(preuveValide) &&
    montant(d["refusees"]) &&
    montant(d["recherches"]) &&
    montant(d["coutUsd"]) &&
    sourcesValides(d["sources"])
  );
}

function phraseValide(v: unknown): v is PhraseVerifiee {
  const p = objet(v);
  if (p === null || !texte(p["phrase"]) || !texte(p["note"])) return false;
  if (p["statut"] === "a_retirer") return true;
  // Une phrase confirmée porte toujours sa source.
  return (
    p["statut"] === "confirmee" &&
    texte(p["url"]) &&
    p["url"] !== "" &&
    (p["via"] === "dossier" || p["via"] === "lecture")
  );
}

function lotValide(v: unknown): LotVerifie | null {
  const l = objet(v);
  const r = objet(l?.["resultat"]);
  if (l === null || r === null || !texte(l["empreinte"])) return null;
  const phrases = r["phrases"];
  if (!Array.isArray(phrases) || phrases.length === 0 || !phrases.every(phraseValide)) return null;
  if (!montant(r["recherches"]) || !montant(r["lectures"]) || !montant(r["coutUsd"])) return null;
  if (!sourcesValides(r["sources"])) return null;
  return {
    empreinte: l["empreinte"],
    resultat: {
      phrases,
      // Recalculé, jamais cru sur parole : une phrase non confirmée reste à retirer.
      aRetirer: phrases.filter((p) => p.statut === "a_retirer").map((p) => p.phrase),
      recherches: r["recherches"],
      lectures: r["lectures"],
      coutUsd: r["coutUsd"],
      sources: r["sources"],
    },
  };
}

/** Mémoire rangée dans le JSON du job ; `null` si absente, vide ou de forme inattendue. */
export function lireMemoireVerification(sortie: unknown): MemoireVerification | null {
  const m = objet(objet(sortie)?.[CLE_VERIFICATION_PAYEE]);
  if (m === null || m["version"] !== 1 || !Array.isArray(m["lots"])) return null;
  const lots = m["lots"].map(lotValide).filter((l): l is LotVerifie => l !== null);
  if (lots.length === 0) return null;
  const dossier = m["dossier"];
  if (dossier !== null && !dossierValide(dossier)) return null;
  return { version: 1, dossier, lots };
}

/** Le même JSON sans la mémoire. */
export function sansMemoireVerification(sortie: Objet): Objet {
  const { [CLE_VERIFICATION_PAYEE]: _memoire, ...reste } = sortie;
  void _memoire;
  return reste;
}

/** Résultat déjà payé pour cette empreinte ET ces phrases exactes, sinon `null`. */
export function resultatDejaPaye(
  memoire: MemoireVerification | null,
  empreinte: string,
  phrases: ReadonlyArray<string>,
): ResultatVerificationFinale | null {
  const lot = memoire?.lots.find((l) => l.empreinte === empreinte);
  if (!lot || lot.resultat.phrases.length !== phrases.length) return null;
  return lot.resultat.phrases.every((p, i) => p.phrase === phrases[i]) ? lot.resultat : null;
}
