// G9-11 (PR-3) : appels à l'API Claude avec PLAFOND DE DÉPENSE EN DUR.
//
// Avant chaque appel, le coût maximal possible est réservé : si la dépense faite,
// plus les réservations en cours, plus ce maximum dépasse le plafond, l'appel
// n'est pas lancé. Après l'appel, le coût réel (`usage`) remplace la réservation.
// Aucune clé n'est jamais journalisée.

import { attendre, ecrireJson, lireJson } from "./commun.mjs";

export const MODELE_SONNET = "claude-sonnet-5-5";
export const MODELE_OPUS = "claude-opus-5-5";

/** Plafond dur de la campagne : aucune option ne peut le relever. */
export const PLAFOND_DUR_USD = 90;

/** Dollars par million de jetons (src/server/clients/claude-search.ts). */
export const TARIFS = {
  [MODELE_SONNET]: { entree: 2, sortie: 10 },
  [MODELE_OPUS]: { entree: 4, sortie: 20 },
};

const URL_API = "https://api.anthropic.com/v1/messages";
const VERSION_API = "2023-06-01";
/** Majorant des jetons d'une image (le modèle la réduit au-delà). */
const JETONS_IMAGE = 6000;
const ESSAIS = 3;
const ATTENTES_MS = [5_000, 20_000, 60_000];
const DELAI_APPEL_MS = 300_000;
const COMPTE_A_SEC = /credit balance|usage limit|spend limit/i;

export class PlafondAtteint extends Error {
  constructor(message) {
    super(message);
    this.name = "PlafondAtteint";
  }
}

export function plafondEffectif(demande) {
  if (demande === undefined || demande === "") return PLAFOND_DUR_USD;
  const n = Number(demande);
  if (!Number.isFinite(n) || n <= 0) throw new Error(`Plafond illisible : ${demande}`);
  return Math.min(n, PLAFOND_DUR_USD);
}

/** Le plafond de la campagne moins ce que les runs précédents ont déjà dépensé. */
export function plafondRestant(demande, deja) {
  const n = deja === undefined || deja === "" ? NaN : Number(deja);
  if (!Number.isFinite(n) || n < 0) throw new Error("Dépense antérieure inconnue : refus");
  const plafond = plafondEffectif(demande);
  if (n >= plafond) {
    throw new PlafondAtteint(`Plafond de ${plafond} $ déjà atteint : ${n.toFixed(2)} $ dépensés`);
  }
  return plafond - n;
}

export function coutReel(modele, usage) {
  const t = TARIFS[modele];
  if (!t || !usage) throw new Error(`Coût impossible à calculer pour ${modele}`);
  const entree =
    (usage.input_tokens ?? 0) +
    (usage.cache_creation_input_tokens ?? 0) * 1.25 +
    (usage.cache_read_input_tokens ?? 0) * 0.1;
  return (entree * t.entree + (usage.output_tokens ?? 0) * t.sortie) / 1_000_000;
}

/** Coût maximal d'un appel, réservé avant de le lancer. */
export function coutMaximal(modele, { system, contenu, maxTokens }) {
  const t = TARIFS[modele];
  if (!t) throw new Error(`Modèle non autorisé : ${modele}`);
  const jetons = contenu.reduce(
    (somme, bloc) => somme + (bloc.type === "image" ? JETONS_IMAGE : bloc.text.length / 2),
    system.length / 2,
  );
  return (jetons * t.entree * 1.25 + maxTokens * t.sortie) / 1_000_000;
}

/** La dépense cumulée, écrite sur disque après chaque appel (reprise sans l'oublier). */
export class Compteur {
  constructor(plafond, fichier = null) {
    this.plafond = plafondEffectif(plafond);
    this.fichier = fichier;
    const deja = fichier ? lireJson(fichier) : null;
    this.total = deja?.total_usd ?? 0;
    this.appels = deja?.appels ?? 0;
    // Cumul des runs précédents, reporté tel quel (écrit par budget.mjs).
    this.anterieur = deja?.anterieur_usd;
    this.reserve = 0;
  }

  reserver(montant) {
    if (this.total + this.reserve + montant > this.plafond) {
      throw new PlafondAtteint(
        `Plafond de ${this.plafond} $ : ${this.total.toFixed(2)} $ dépensés, appel non lancé`,
      );
    }
    this.reserve += montant;
  }

  solder(reserve, reel) {
    this.reserve -= reserve;
    this.total += reel;
    if (reel > 0) this.appels++;
    if (this.fichier) {
      ecrireJson(this.fichier, {
        total_usd: this.total,
        appels: this.appels,
        anterieur_usd: this.anterieur,
      });
    }
  }
}

/** Le corps envoyé : jamais de `temperature` (les modèles 5.5 la refusent). */
export function corpsRequete({ modele, system, contenu, maxTokens, effort }) {
  return {
    model: modele,
    max_tokens: maxTokens,
    // La réflexion compte dans `max_tokens` : effort borné pour laisser la place au texte.
    output_config: { effort },
    system: [{ type: "text", text: system, cache_control: { type: "ephemeral" } }],
    messages: [{ role: "user", content: contenu }],
  };
}

/**
 * Renvoie `appeler(requete)` → `{ texte, coutUsd }`. `cles` : la clé du compte B
 * puis celle du compte A, utilisée seulement si la première est à sec.
 */
export function creerClient({ cles, compteur, fetchImpl = fetch, patienter = attendre }) {
  const valides = cles.filter(Boolean);
  if (valides.length === 0) throw new Error("Aucune clé d'API dans l'environnement");
  let rang = 0;

  return async function appeler(requete) {
    const maximum = coutMaximal(requete.modele, requete);
    let derniere = null;
    for (let essai = 0; essai < ESSAIS; essai++) {
      compteur.reserver(maximum);
      const cle = valides[rang];
      let reponse;
      try {
        reponse = await fetchImpl(URL_API, {
          method: "POST",
          headers: {
            "x-api-key": cle,
            "anthropic-version": VERSION_API,
            "content-type": "application/json",
          },
          body: JSON.stringify(corpsRequete(requete)),
          signal: AbortSignal.timeout(DELAI_APPEL_MS),
        });
        if (reponse.ok) {
          const donnees = await reponse.json();
          const coutUsd = coutReel(requete.modele, donnees.usage);
          compteur.solder(maximum, coutUsd);
          if (donnees.stop_reason === "max_tokens") {
            throw Object.assign(new Error("Réponse coupée (max_tokens)"), {
              solde: true,
              coupee: true,
            });
          }
          const texte = (donnees.content ?? [])
            .filter((b) => b.type === "text")
            .map((b) => b.text)
            .join("\n");
          return { texte, coutUsd };
        }
      } catch (erreur) {
        // Requête partie sans réponse lisible : peut-être facturée, comptée au maximum.
        // Réponse coupée : déjà comptée, et la redemander coûterait la même chose.
        if (erreur.solde) throw erreur;
        compteur.solder(maximum, maximum);
        derniere = erreur;
        await patienter(ATTENTES_MS[essai]);
        continue;
      }
      compteur.solder(maximum, 0);
      const message = (await reponse.text()).slice(0, 300);
      derniere = new Error(`API ${reponse.status} : ${message}`);
      // Un appel parallèle a pu changer de compte entre-temps : on rejoue alors.
      if (COMPTE_A_SEC.test(message) && (valides[rang] !== cle || valides[rang + 1])) {
        if (valides[rang] === cle) rang++;
        console.warn("Compte API à sec : passage sur le compte de repli.");
        essai--;
        continue;
      }
      if (reponse.status !== 429 && reponse.status < 500) break;
      await patienter(ATTENTES_MS[essai]);
    }
    throw derniere ?? new Error("Appel API impossible");
  };
}
