// Vue de la carte « appel réel » : tout ce que la carte affiche, calculé ici, sans base ni horloge
// (`maintenant` est un paramètre). Pur : aucune importation serveur.
import { dureeCourte, hhmm, jjmm, jourRelatif, numeroJourParis } from "../format";
import {
  ETATS_APPEL,
  type AppelEspace,
  type CoordonneesAppel,
  type EtatAppel,
  type ResultatCarte,
  type SuiteContact,
  estCodeFait,
  estCodeRefusPage,
} from "./contrat-appel";
import { TEXTES_APPEL } from "./textes-appel";

export interface VueAppel {
  /** État EFFECTIF à `maintenant` (la base peut dire « offre » alors que l'heure est passée). */
  etat: EtatAppel;
  /** Vrai pour offre, pris, essai : états où l'on peut encore agir. */
  actif: boolean;
  principal: "prendre" | "contact" | null;
  lien: { appeler: string | null; ecrire: string | null; essai: boolean; message: boolean };
  /** Vrai : l'entreprise n'a pas donné son accord pour le téléphone (inconnu = vrai). */
  sansTelephone: boolean;
  coordonnees: CoordonneesAppel | null;
  /** Faits de l'entreprise (registre) : secteur, effectif, département. Jamais le besoin. */
  faits: string[];
  /** Sujet choisi par le client dans le formulaire (valeur fermée), ou `null`. Venu du client, pas du registre. */
  besoin: string | null;
  delai: { jusqua: string; dans: string } | null;
  /** « 18 h » le jour même, sinon « demain 11 h ». Pour pris et essai. */
  fin: string | null;
  finInitiale: string | null;
  essai: "premier_avant" | "premier_apres" | "second" | null;
  messageEnvoyeLe: string | null;
  rendezVous: string | null;
  contact: { suite: SuiteContact; faitLe: string; jusqua: string | null } | null;
  /** Trop tard sur une demande qui avait été prise : on propose d'écrire. */
  avaitEtePris: boolean;
  test: boolean;
}

const valide = (d: Date | null | undefined): d is Date =>
  d instanceof Date && !Number.isNaN(d.getTime());
const texte = (s: string | null | undefined): string | null => {
  const t = typeof s === "string" ? s.trim() : "";
  return t === "" ? null : t;
};

/** « 17/02/2027 » (Paris). Copie locale : `garde-vue` tire le dépôt serveur. */
function dateCourte(d: Date): string {
  const an = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", year: "numeric" }).format(
    d,
  );
  return `${jjmm(d)}/${an}`;
}

/** « 18 h » ou « 18 h 05 ». */
export function heureCourte(d: Date): string {
  const h = hhmm(d);
  return h.endsWith("\u00a000") ? h.slice(0, -3) : h;
}

/** « aujourd'hui 18 h », « demain 11 h », « lundi 11 h ». */
export function quand(fin: Date, maintenant: Date): string {
  const jour =
    numeroJourParis(fin) === numeroJourParis(maintenant)
      ? "aujourd'hui"
      : jourRelatif(fin, maintenant);
  return `${jour} ${heureCourte(fin)}`;
}

/** Même jour : « 18 h » ; sinon « demain 11 h ». */
export function heureOuJour(fin: Date, maintenant: Date): string {
  return numeroJourParis(fin) === numeroJourParis(maintenant)
    ? heureCourte(fin)
    : quand(fin, maintenant);
}

/** Numéro lu à l'écran : « 06 00 00 00 00 », « +33 6 00 00 00 00 ». Forme inconnue : tel quel. Le lien `tel:` n'en dépend pas. */
export function numeroGroupe(tel: string): string {
  const net = tel.replace(/[\s.\-()]/g, "");
  const fr = /^0(\d{9})$/.exec(net);
  if (fr) return net.replace(/(\d{2})(?=\d)/g, "$1 ");
  const inter = /^\+33(\d)(\d{8})$/.exec(net);
  if (inter) return `+33 ${inter[1]} ${inter[2]!.replace(/(\d{2})(?=\d)/g, "$1 ")}`;
  return tel;
}

/** « 19/12 » + « 10 h 05 » pour le titre. */
export function jourEtHeure(d: Date): { jour: string; heure: string } {
  return { jour: jjmm(d), heure: heureCourte(d) };
}

export function dateEtHeure(d: Date): string {
  return `${jjmm(d)} à ${heureCourte(d)}`;
}

function fermee(etat: EtatAppel, test: boolean, extra: Partial<VueAppel> = {}): VueAppel {
  return {
    etat,
    actif: false,
    principal: null,
    lien: { appeler: null, ecrire: null, essai: false, message: false },
    sansTelephone: false,
    coordonnees: null,
    faits: [],
    besoin: null,
    delai: null,
    fin: null,
    finInitiale: null,
    essai: null,
    messageEnvoyeLe: null,
    rendezVous: null,
    contact: null,
    avaitEtePris: false,
    test,
    ...extra,
  };
}

/**
 * Coordonnées montrées : sans accord du client pour être rappelé (faux ou inconnu), le numéro n'entre pas dans la vue,
 * quel que soit l'état de la carte (prise, essai, contact noté).
 */
function coordonneesSelonAccord(appel: AppelEspace): VueAppel["coordonnees"] {
  const c = appel.coordonnees ?? null;
  if (!c || appel.rappelSouhaite === true) return c;
  return { ...c, telephone: null };
}

function href(tel: string | null): string | null {
  if (!tel) return null;
  const net = tel.replace(/[^\d+]/g, "");
  return /\d{6,}/.test(net) ? `tel:${net}` : null;
}

function hrefEcrire(courriel: string | null): string | null {
  return courriel && /^[^\s@<>"]+@[^\s@<>"]+$/.test(courriel) ? `mailto:${courriel}` : null;
}

export function vueCarteAppel(appel: AppelEspace, maintenant: Date, peutAgir: boolean): VueAppel {
  const test = appel?.test === true;
  if (!appel || !valide(maintenant)) return fermee("inconnu", test);
  const etatBase: EtatAppel = (ETATS_APPEL as readonly string[]).includes(appel.etat)
    ? appel.etat
    : "inconnu";
  const m = maintenant.getTime();
  const avaitCoordonnees = appel.coordonnees !== null && appel.coordonnees !== undefined;

  switch (etatBase) {
    case "offre": {
      if (!valide(appel.fin)) return fermee("inconnu", test);
      if (m >= appel.fin.getTime()) return fermee("trop_tard", test);
      const f = appel.faits ?? { secteur: null, effectif: null, departement: null, besoin: null };
      return fermee("offre", test, {
        actif: true,
        principal: peutAgir ? "prendre" : null,
        faits: [f.secteur, f.effectif, f.departement]
          .map(texte)
          .filter((x): x is string => x !== null),
        besoin: texte(f.besoin),
        delai: {
          jusqua: quand(appel.fin, maintenant),
          dans: dureeCourte(Math.ceil((appel.fin.getTime() - m) / 60_000)),
        },
      });
    }
    case "pris":
    case "essai": {
      const essai = etatBase === "essai";
      if (!valide(appel.fin)) return fermee("inconnu", test);
      if (essai && appel.prolongations !== 1 && appel.prolongations !== 2)
        return fermee("inconnu", test);
      if (m >= appel.fin.getTime()) return fermee("trop_tard", test, { avaitEtePris: true });
      const finInitiale = valide(appel.finInitiale) ? appel.finInitiale : null;
      // Comme le moteur : le 2e essai s'ouvre à la minute SUIVANT la limite (comparaison à la minute).
      const ouvertureEssai =
        finInitiale !== null ? Math.floor(finInitiale.getTime() / 60_000) * 60_000 + 60_000 : null;
      const premierApres =
        essai && appel.prolongations === 1 && ouvertureEssai !== null && m >= ouvertureEssai;
      const messageAt = valide(appel.messageClientAt) ? appel.messageClientAt : null;
      const tel = texte(appel.coordonnees?.telephone);
      const accord = appel.rappelSouhaite === true;
      const courriel = texte(appel.coordonnees?.email);
      return fermee(etatBase, test, {
        actif: true,
        principal: peutAgir ? "contact" : null,
        coordonnees: coordonneesSelonAccord(appel),
        lien: {
          appeler: peutAgir && accord ? href(tel) : null,
          ecrire: peutAgir && !accord ? hrefEcrire(courriel) : null,
          essai: peutAgir && (!essai || premierApres),
          message: peutAgir && essai && messageAt === null,
        },
        sansTelephone: !accord,
        delai: {
          jusqua: quand(appel.fin, maintenant),
          dans: dureeCourte(Math.ceil((appel.fin.getTime() - m) / 60_000)),
        },
        fin: heureOuJour(appel.fin, maintenant),
        finInitiale: finInitiale ? heureOuJour(finInitiale, maintenant) : null,
        essai: !essai
          ? null
          : appel.prolongations === 2
            ? "second"
            : premierApres
              ? "premier_apres"
              : "premier_avant",
        messageEnvoyeLe: essai && messageAt ? jjmm(messageAt) : null,
        rendezVous: valide(appel.rendezVousAt) ? dateEtHeure(appel.rendezVousAt) : null,
      });
    }
    case "contact": {
      const c = appel.contact;
      if (!c || !valide(c.faitAt)) return fermee("inconnu", test);
      const reservee = c.suite === "reservee" && valide(c.reserveeJusqua);
      // Coordonnées : celles que la construction a laissées (règle unique `coordonneesMasquees` : contact noté = visibles,
      // sauf reprise par l'équipe). La carte ne recopie pas la règle.
      const suite = reservee
        ? "reservee"
        : c.suite === "fiche_a_completer"
          ? "fiche_a_completer"
          : "a_trancher";
      return fermee("contact", test, {
        coordonnees: coordonneesSelonAccord(appel),
        sansTelephone: appel.rappelSouhaite !== true,
        contact: {
          suite,
          faitLe: jjmm(c.faitAt),
          jusqua: reservee && valide(c.reserveeJusqua) ? dateCourte(c.reserveeJusqua) : null,
        },
      });
    }
    case "attribuee": {
      // Aucun geste : la suite est la fiche de l'entreprise (lien posé par la carte). Le numéro ne sort qu'avec l'accord du client.
      const tel = texte(appel.coordonnees?.telephone);
      const accord = appel.rappelSouhaite === true;
      const courriel = texte(appel.coordonnees?.email);
      return fermee("attribuee", test, {
        coordonnees: coordonneesSelonAccord(appel),
        sansTelephone: !accord,
        lien: {
          appeler: peutAgir && accord ? href(tel) : null,
          ecrire: peutAgir && !accord ? hrefEcrire(courriel) : null,
          essai: false,
          message: false,
        },
      });
    }
    case "trop_tard":
      return fermee("trop_tard", test, {
        avaitEtePris: avaitCoordonnees || (appel.prolongations ?? 0) > 0,
      });
    default:
      return fermee(etatBase, test);
  }
}

/**
 * En-tête de la rubrique quand des demandes ont la carte « appel » : `"actif"` si au moins une carte propose encore d'agir
 * (la phrase « Je prends » est alors vraie), `"aucun"` si toutes sont fermées (aucune consigne : elle serait fausse),
 * `null` si aucune demande n'a de carte (en-tête habituel).
 */
export function enteteAppel(
  demandes: ReadonlyArray<{ appel?: AppelEspace | undefined }>,
  maintenant: Date,
): "actif" | "aucun" | null {
  const cartes = demandes.filter((d) => d.appel);
  if (cartes.length === 0) return null;
  return cartes.some((d) => vueCarteAppel(d.appel!, maintenant, true).actif) ? "actif" : "aucun";
}

/** Texte de l'état fermé (aussi repris par le bandeau de refus). */
export function texteEtatFerme(etat: EtatAppel): string | null {
  switch (etat) {
    case "trop_tard":
      return TEXTES_APPEL.tropTard;
    case "reprise_equipe":
    case "inconnu":
      return TEXTES_APPEL.repriseEquipe;
    case "deja_prise":
      return TEXTES_APPEL.dejaPrise;
    case "pause":
      return TEXTES_APPEL.pause;
    case "non_prenable":
      return TEXTES_APPEL.nonPrenable;
    case "plus_disponible":
      return TEXTES_APPEL.plusDisponible;
    default:
      return null;
  }
}

export interface BandeauResultat {
  role: "status" | "alert";
  texte: string;
}

/**
 * Le bandeau de résultat ne s'affiche que s'il est cohérent avec l'état réel de la carte
 * (ex. « pris » sur une carte reprise : rien). Un code inconnu est ignoré.
 */
export function bandeauResultat(r: ResultatCarte | undefined, v: VueAppel): BandeauResultat | null {
  if (!r || typeof r !== "object") return null;
  const ouvert = v.etat === "offre" || v.etat === "pris" || v.etat === "essai";
  if ("fait" in r) {
    if (!estCodeFait(r.fait)) return null;
    switch (r.fait) {
      case "pris":
        return v.etat === "pris" ? { role: "status", texte: TEXTES_APPEL.fait.pris } : null;
      case "essai":
        return v.etat === "essai" && v.fin
          ? { role: "status", texte: TEXTES_APPEL.fait.essai(v.fin) }
          : null;
      case "contact":
        return v.etat === "contact" ? { role: "status", texte: TEXTES_APPEL.fait.contact } : null;
      case "message":
        return v.etat === "essai" ? { role: "status", texte: TEXTES_APPEL.fait.message } : null;
      case "deja":
        return v.etat === "pris" || v.etat === "essai" || v.etat === "contact"
          ? { role: "status", texte: TEXTES_APPEL.fait.deja }
          : null;
    }
  }
  if ("refus" in r) {
    if (!estCodeRefusPage(r.refus)) return null;
    // Trop de clics : le même texte sur toute carte, quel que soit son état (rien n'a été tenté).
    const refus = r.refus;
    if (refus === "debit") return { role: "alert", texte: TEXTES_APPEL.refus.debit };
    const alerte = (texte: string | null): BandeauResultat | null =>
      texte ? { role: "alert", texte } : null;
    // Tout refus valide se voit : à défaut d'un texte propre à l'état, le texte de l'état fermé, sinon « pas enregistré ».
    const reserve = () => alerte(texteEtatFerme(v.etat) ?? TEXTES_APPEL.refus.indisponible);
    const precis = (): BandeauResultat | null => {
      switch (refus) {
        case "trop_tard":
        case "deja_prise":
        case "non_prenable":
          return v.etat === refus ? alerte(texteEtatFerme(v.etat)) : null;
        case "reprise_equipe":
          return v.etat === "reprise_equipe" || v.etat === "inconnu" || v.etat === "plus_disponible"
            ? alerte(texteEtatFerme(v.etat))
            : null;
        case "conflit":
          if (v.etat === "contact" && v.contact?.suite === "a_trancher")
            return alerte(TEXTES_APPEL.refus.conflit);
          // Hors contact : l'écran n'était plus à jour (autre onglet, autre appareil) ; rien n'a été écrit.
          return ouvert ? alerte(TEXTES_APPEL.refus.pageEnRetard) : null;
        case "essai_trop_tot":
          return (v.essai === "premier_avant" || v.essai === "premier_apres") && v.finInitiale
            ? alerte(TEXTES_APPEL.refus.essaiTropTot(v.finInitiale))
            : null;
        case "essais_epuises":
          return v.essai === "second" && v.fin
            ? alerte(TEXTES_APPEL.refus.essaisEpuises(v.fin))
            : null;
        case "saisie":
          return v.etat === "pris" || v.etat === "essai" ? alerte(TEXTES_APPEL.refus.saisie) : null;
        case "emprunt":
          return ouvert ? alerte(TEXTES_APPEL.refus.emprunt) : null;
        case "indisponible":
        case "refus":
          return ouvert ? alerte(TEXTES_APPEL.refus.indisponible) : null;
      }
    };
    return precis() ?? reserve();
  }
  return null;
}
