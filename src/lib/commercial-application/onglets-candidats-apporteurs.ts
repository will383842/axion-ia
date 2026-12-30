// Les onglets de la liste « Candidats apporteurs » et ce qu'ils disent
// (2026-12-07, maquette validée par Will).
//
// Un seul rang d'onglets, une étape = un onglet. « À faire » est l'onglet par
// défaut : il réunit ce qui attend un geste de Will, trié par urgence.
//
// Aucune règle d'étape nouvelle : tout part de `etapeDuSuivi`. Ce module dit
// seulement dans quel onglet range chaque étape, ce qui est urgent, quelle date
// montrer et quel est LE geste suivant. Module PUR (aucun import serveur).

import type { DossierApporteurResume, EtapeSuivi } from "./etape-suivi-apporteur";
import { derniereAction, JOURS_SANS_NOUVELLES } from "./prochaine-etape-apporteur";
import type { SuiviInvitation } from "./relance-invitation";

export type OngletCandidat =
  | "a-faire"
  | "a-appeler"
  | "nouveaux"
  | "lien-envoye"
  | "sans-nouvelles"
  | "echange-reserve"
  | "a-noter"
  | "contrat-a-envoyer"
  | "contrat-envoye"
  | "a-contresigner"
  | "signes"
  | "clos";

/** L'ordre des onglets (un seul rang) et leur libellé. */
export const ONGLETS_CANDIDATS: ReadonlyArray<{
  readonly onglet: OngletCandidat;
  readonly libelle: string;
}> = [
  { onglet: "a-faire", libelle: "À faire" },
  { onglet: "a-appeler", libelle: "À appeler" },
  { onglet: "nouveaux", libelle: "Nouveaux" },
  { onglet: "lien-envoye", libelle: "Lien envoyé" },
  { onglet: "sans-nouvelles", libelle: "Sans nouvelles" },
  { onglet: "echange-reserve", libelle: "Échange réservé" },
  { onglet: "a-noter", libelle: "À noter" },
  { onglet: "contrat-a-envoyer", libelle: "Contrat à envoyer" },
  { onglet: "contrat-envoye", libelle: "Contrat envoyé" },
  { onglet: "a-contresigner", libelle: "À contresigner" },
  { onglet: "signes", libelle: "Signés" },
  { onglet: "clos", libelle: "Clos" },
];

/** L'onglet par défaut. */
export const ONGLET_PAR_DEFAUT: OngletCandidat = "a-faire";

/** Les onglets qui ne sont PAS une étape (« À faire » est une réunion d'étapes). */
export type OngletEtape = Exclude<OngletCandidat, "a-faire" | "a-appeler">;

/** Le contexte d'une ligne : ce que la liste sait de la personne. */
export interface ContexteLigne {
  readonly suivi: SuiviInvitation | null;
  readonly dossier: DossierApporteurResume | null;
  /** Date de la candidature. */
  readonly submittedAt: Date;
  readonly maintenant: Date;
}

const JOUR_MS = 24 * 60 * 60 * 1000;

/** Jours entiers écoulés depuis `d` (jamais négatif). */
function joursDepuis(d: Date, maintenant: Date): number {
  return Math.max(0, Math.floor((maintenant.getTime() - d.getTime()) / JOUR_MS));
}

/** Depuis combien de jours rien n'a bougé après le lien (invitation ou rappel). */
function joursSansNouvelles(
  etape: Extract<EtapeSuivi, { type: "lien-envoye" }>,
  c: ContexteLigne,
): number {
  const dernier = derniereAction(c.suivi, null) ?? etape.le;
  return joursDepuis(dernier, c.maintenant);
}

/** L'onglet « étape » d'une étape : exactement un. */
export function ongletDeLEtape(etape: EtapeSuivi, c: ContexteLigne): OngletEtape {
  switch (etape.type) {
    case "candidat":
      return "nouveaux";
    case "lien-envoye":
      return joursSansNouvelles(etape, c) > JOURS_SANS_NOUVELLES ? "sans-nouvelles" : "lien-envoye";
    case "echange-reserve":
      return "echange-reserve";
    case "echange-fait":
    case "absent":
    case "echange-reporte":
      return "a-noter";
    case "retenu":
    case "retenu-sans-contrat":
    case "contrat-demande":
      return "contrat-a-envoyer";
    case "contrat-envoye":
    case "dossier-a-completer":
      return "contrat-envoye";
    case "dossier-signe":
      return "a-contresigner";
    case "contrat-contresigne":
      return "signes";
    case "non-retenu":
    case "dossier-refuse":
    case "contrat-termine":
    case "dossier-classe":
    case "sans-suite":
      return "clos";
  }
}

/**
 * Le rang d'urgence dans « À faire » (0 = le plus urgent), ou `null` si la
 * personne n'y figure pas. À contresigner > Contrat à envoyer > À noter >
 * Nouveaux. « Sans nouvelles » n'y est plus (2026-12-08) : ce n'est pas un geste.
 */
export function rangUrgence(onglet: OngletEtape): number | null {
  switch (onglet) {
    case "a-contresigner":
      return 0;
    case "contrat-a-envoyer":
      return 1;
    case "a-noter":
      return 2;
    case "nouveaux":
      return 3;
    default:
      return null;
  }
}

export function estAFaire(onglet: OngletEtape): boolean {
  return rangUrgence(onglet) !== null;
}

/** Cette personne figure-t-elle dans l'onglet demandé ? */
export function appartientALOnglet(onglet: OngletCandidat, de: OngletEtape): boolean {
  return onglet === "a-faire" ? estAFaire(de) : onglet === de;
}

/** Un « À noter » plus ancien que cela quitte « À faire » (il reste dans son onglet). */
export const JOURS_A_NOTER_DANS_A_FAIRE = 30;

/**
 * Cette ligne figure-t-elle dans « À faire » ? Seules les actions réelles : rang
 * non nul, et pour « À noter » (échange fait, absent, reporté) moins de 30 jours
 * depuis l'échange. Les onglets d'étape, eux, gardent `appartientALOnglet`.
 */
export function ligneDansAFaire(de: OngletEtape, etape: EtapeSuivi, c: ContexteLigne): boolean {
  if (rangUrgence(de) === null) return false;
  if (de !== "a-noter") return true;
  const depuis = c.suivi?.echangeLe ?? dateUtile(etape, c).depuis;
  return joursDepuis(depuis, c.maintenant) < JOURS_A_NOTER_DANS_A_FAIRE;
}

/**
 * La personne a répondu par e-mail et rien n'a suivi : ni invitation, ni rappel, ni décision, ni contrat,
 * ni échange réservé, ni réponse écrite depuis la console, ni appel noté. Elle entre alors dans « À faire ».
 */
export function reponseEnAttente(
  de: OngletEtape,
  c: ContexteLigne,
  gestes: ReadonlyArray<Date | null | undefined>,
): boolean {
  const reponse = c.suivi?.reponse;
  if (!reponse || de === "clos" || de === "signes") return false;
  const suites = [derniereAction(c.suivi, c.dossier), c.suivi?.reservationLe, ...gestes];
  return suites.every((g) => !g || g.getTime() <= reponse.getTime());
}

// ── La date utile ──────────────────────────────────────────────────────────

const JOURS_COURTS = ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."];

function parisParts(d: Date): {
  jour: string;
  mois: string;
  jourSemaine: string;
  h: number;
  min: number;
} {
  const f = new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris",
    day: "2-digit",
    month: "2-digit",
    weekday: "short",
    hour: "numeric",
    minute: "numeric",
    hourCycle: "h23",
  });
  const p = Object.fromEntries(f.formatToParts(d).map((x) => [x.type, x.value]));
  const idx = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"].findIndex(
    (n) => (p["weekday"] ?? "").startsWith(n.slice(0, 3)),
  );
  return {
    jour: p["day"] ?? "",
    mois: p["month"] ?? "",
    jourSemaine: JOURS_COURTS[idx] ?? p["weekday"] ?? "",
    h: Number(p["hour"] ?? 0),
    min: Number(p["minute"] ?? 0),
  };
}

/** « jeu. 12/12 · 14 h » (ou « 14 h 30 »), heure de Paris. */
export function libelleCreneau(d: Date): string {
  const p = parisParts(d);
  const heure = p.min === 0 ? `${p.h} h` : `${p.h} h ${String(p.min).padStart(2, "0")}`;
  return `${p.jourSemaine} ${p.jour}/${p.mois} · ${heure}`;
}

/** « aujourd'hui », « il y a 3 j », « il y a 4 mois ». */
export function ilYA(d: Date, maintenant: Date): string {
  const j = joursDepuis(d, maintenant);
  if (j === 0) return "aujourd'hui";
  if (j <= 90) return `il y a ${j} j`;
  return `il y a ${Math.floor(j / 30)} mois`;
}

export interface DateUtile {
  /** Le texte de la colonne : « Reçu il y a 3 j ». */
  readonly texte: string;
  /** La date qu'il résume (tri « le plus ancien d'abord »), jamais nulle. */
  readonly depuis: Date;
}

/** La date qui compte à CETTE étape ; la date de candidature va en infobulle. */
export function dateUtile(etape: EtapeSuivi, c: ContexteLigne): DateUtile {
  const avec = (prefixe: string, d: Date | null | undefined): DateUtile => ({
    texte: d ? `${prefixe} ${ilYA(d, c.maintenant)}` : prefixe,
    depuis: d ?? c.submittedAt,
  });
  const echangeLe = c.suivi?.echangeLe ?? null;
  switch (etape.type) {
    case "candidat":
      return avec("Reçu", c.submittedAt);
    case "lien-envoye":
      return avec("Lien", derniereAction(c.suivi, null) ?? etape.le);
    case "echange-reserve":
      return etape.le
        ? { texte: `Échange ${libelleCreneau(etape.le)}`, depuis: etape.le }
        : { texte: "Échange réservé", depuis: c.submittedAt };
    case "echange-fait":
      return avec("Échange", echangeLe);
    case "absent": {
      const d = c.suivi?.decision;
      return avec("Absent", d?.type === "absent" && d.le ? d.le : echangeLe);
    }
    case "echange-reporte":
      return avec("Reporté", echangeLe);
    case "retenu":
    case "retenu-sans-contrat": {
      const d = c.suivi?.decision;
      return avec("Retenu", d?.type === "retenu" ? d.le : c.submittedAt);
    }
    case "contrat-demande":
      return avec("Contrat demandé", etape.le);
    case "contrat-envoye":
      return avec("Contrat envoyé", etape.le);
    case "dossier-a-completer":
      return avec("Pièces à compléter", c.dossier?.contratEnvoyeLe ?? null);
    case "dossier-signe":
      // Le dossier ne garde pas la date de la signature du candidat : on ne l'invente pas.
      return { texte: "Signé", depuis: c.dossier?.contratEnvoyeLe ?? c.submittedAt };
    case "contrat-contresigne":
      return avec("Contresigné", etape.le);
    case "non-retenu": {
      const d = c.suivi?.decision;
      return avec("Non retenu", d?.type === "non-retenu" ? d.le : null);
    }
    case "dossier-refuse":
      return avec("Refusé", null);
    case "contrat-termine":
      return avec("Terminé", null);
    case "dossier-classe":
      return avec("Classé", null);
    case "sans-suite":
      return avec("Sans suite", null);
  }
}

// ── La prochaine action : UN bouton ────────────────────────────────────────

/** L'ancre de la fiche où se note l'issue de l'échange et où part le contrat (`#rendez-vous`). */
const ANCRE_ECHANGE_FICHE = "#rendez-vous";

export type ProchaineAction =
  /** Un lien vers un bloc de la fiche. */
  | { readonly type: "fiche"; readonly libelle: string; readonly ancre: string }
  /** Un lien vers le dossier apporteur. */
  | { readonly type: "dossier"; readonly libelle: string }
  /** Le geste qui ouvre l'aperçu puis envoie le contrat (`BoutonContratLigne`). */
  | { readonly type: "ouvrir-contrat"; readonly libelle: string };

/**
 * LE geste suivant, ou `null` quand il n'y a rien à faire (on attend). Mêmes
 * règles que le bandeau de la fiche (`prochaineEtape`) : l'envoi du contrat
 * exige un administrateur ET un échange rattaché.
 */
export function prochaineAction(
  etape: EtapeSuivi,
  c: ContexteLigne,
  droits: { readonly peutEngager: boolean; readonly aUnEchange: boolean },
): ProchaineAction | null {
  switch (etape.type) {
    case "candidat":
      return { type: "fiche", libelle: "Envoyer le lien", ancre: "#invitation" };
    case "lien-envoye":
      return ongletDeLEtape(etape, c) === "sans-nouvelles"
        ? { type: "fiche", libelle: "Relancer", ancre: "#invitation" }
        : null;
    case "echange-fait":
    case "absent":
      return { type: "fiche", libelle: "Noter l'échange", ancre: "#rendez-vous" };
    case "echange-reporte":
      return { type: "fiche", libelle: "Voir l'échange", ancre: "#rendez-vous" };
    case "retenu-sans-contrat":
      return droits.peutEngager && droits.aUnEchange
        ? { type: "ouvrir-contrat", libelle: "Envoyer le contrat" }
        : null;
    case "contrat-demande":
      // Même geste que « retenu sans contrat » : l'envoi part d'un échange rattaché. Sans échange (ou sans
      // droit), un lien vers la fiche : la demande d'un candidat ne se perd jamais dans une ligne muette.
      return droits.peutEngager && droits.aUnEchange
        ? { type: "ouvrir-contrat", libelle: "Envoyer le contrat" }
        : { type: "fiche", libelle: "Ouvrir la fiche", ancre: ANCRE_ECHANGE_FICHE };
    case "retenu":
      return { type: "dossier", libelle: "Envoyer le lien" };
    case "contrat-envoye":
    case "dossier-a-completer":
      return { type: "dossier", libelle: "Voir le dossier" };
    case "dossier-signe":
      return { type: "dossier", libelle: "Contresigner" };
    case "echange-reserve":
    case "contrat-contresigne":
    case "non-retenu":
    case "dossier-refuse":
    case "contrat-termine":
    case "dossier-classe":
    case "sans-suite":
      return null;
  }
}

// ── Le tri ─────────────────────────────────────────────────────────────────

/**
 * Compare deux lignes de l'onglet « À faire » : par rang d'urgence, puis le plus
 * ancien d'abord (celui qui attend depuis le plus longtemps).
 */
/** « À appeler » s'intercale entre « Contrat à envoyer » (1) et « À noter » (2), sans renuméroter. */
const RANG_A_APPELER = 1.5;
/** Une réponse reçue passe après le contrat à envoyer et avant les appels. */
const RANG_A_REPONDU = 1.25;

export function comparerAFaire(
  a: {
    readonly onglet: OngletEtape;
    readonly depuis: Date;
    readonly aAppeler?: boolean;
    readonly aRepondu?: boolean;
  },
  b: typeof a,
): number {
  const rang = (x: typeof a): number => {
    const etape = x.aAppeler ? RANG_A_APPELER : (rangUrgence(x.onglet) ?? Number.MAX_SAFE_INTEGER);
    return x.aRepondu ? Math.min(etape, RANG_A_REPONDU) : etape;
  };
  const ra = rang(a);
  const rb = rang(b);
  return ra - rb || a.depuis.getTime() - b.depuis.getTime();
}

/** Le texte de la colonne « Date utile » d'une ligne « À appeler ». */
export function texteAppel(e: {
  readonly jour: string;
  readonly motif: "premier" | "rappel" | "verification" | "rouvert";
}): string {
  const jjmm = `${e.jour.slice(8, 10)}/${e.jour.slice(5, 7)}`;
  if (e.motif === "rappel") return `Rappel prévu le ${jjmm}`;
  if (e.motif === "verification") return `Vérification le ${jjmm}`;
  return `À appeler depuis le ${jjmm}`;
}
