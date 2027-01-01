// E-mails à l'APPORTEUR — avenant 2.8 (lot S4 de l'issue #2512) : proposé, relance, acceptation
// enregistrée. Expéditeur : contact@ (expéditeur transactionnel par défaut, aucun réglage propre).
//
// ⛔ Livrés au worker SANS ÉMETTEUR : aucun code de l'application n'enfile ces trois gabarits avant
// le lot S3. Ils doivent être en ligne sur le worker AVANT l'application qui les émet (AGENTS.md,
// « RÈGLE SYMÉTRIQUE » et `gabaritRepli`).
//
// Règles de texte : français simple, vouvoiement, aucun prix, aucune pression, aucune mention de
// la règle du rendez-vous ni de la bascule des présentations (verrouillé par
// `apporteur-avenant.spec.tsx`). Un champ inattendu de la charge n'est jamais rendu.
//
// Gabarit PROPRE `apporteur-avenant-appel-enregistre` : la notification de l'article 15.1 de l'avenant d'appel,
// qui CONTIENT la copie de l'avenant accepté (`texteAvenant`). Sans copie lisible, le rendu ÉCHOUE (le job échoue,
// aucun « envoyé » n'est journalisé, donc l'avenant ne prend pas effet) : un e-mail qui prétendrait joindre une
// copie absente ne part pas. C'est le NOM du gabarit, écrit au journal par le worker au moment de l'envoi, qui
// marque l'e-mail : un worker qui ne le connaît pas échoue au lieu d'envoyer un autre texte. Ce gabarit est donc
// émis SANS `gabaritRepli` (aucun gabarit ancien ne contient la copie de l'avenant).
//
// `gabaritRepli` : tout émetteur de l'un des trois noms ci-dessous DOIT poser dans sa charge
// `gabaritRepli: GABARIT_REPLI_AVENANT`, avec `lien` = le lien personnel de l'espace et
// `origine: "console"` (le texte du repli ne dit alors rien de faux : « Voici le lien de votre
// espace d'apporteur Axion-IA »). Un worker antérieur à ce lot reporte le job, puis rend ce repli.

import { Fragment, type ReactNode } from "react";
import { Text } from "@react-email/components";

import { SITE_URL } from "@/lib/site-url";
import { salutation } from "../salutation";
import { EmailLayout, emailStyles } from "./_layout";
import type { Locale } from "../../../../prisma/generated/client";

/** Gabarit ancien et sûr rendu par un worker qui ne connaît pas encore les trois noms ci-dessous. */
export const GABARIT_REPLI_AVENANT = "apporteur-lien-espace" as const;

interface Payload {
  prenom?: string;
  /** Version du contrat que l'apporteur a signée (« 2.6 »). */
  versionSignee?: string;
  /** Lien personnel de la page d'acceptation de l'avenant. */
  lienAvenant?: string;
  /** Acceptation enregistrée : date d'effet, déjà en toutes lettres. */
  dateEffet?: string;
  /**
   * Version que l'avenant met en place (avenant n° 2 : « 2.11 »). Absente (charges d'avant) : « 2.8 », texte
   * inchangé. Seule une version lisible est rendue.
   */
  versionCible?: string;
  /** Gabarit `apporteur-avenant-appel-enregistre` seulement : le texte REMPLI de l'avenant accepté (copie). */
  texteAvenant?: string;
}

/** La version proposée : celle de la charge si elle est lisible, sinon « 2.8 » (comme avant). */
function cibleDe(p: Partial<Payload>): string {
  return versionSure(p.versionCible) || "2.8";
}

/** Taille maximale de la copie rendue (caractères) ; au-delà, le rendu échoue. */
export const TAILLE_MAX_COPIE_AVENANT_APPEL = 80_000;

/** La copie de l'avenant, en paragraphes ; LÈVE si elle est absente, vide, trop longue ou d'un autre texte. */
export function copieAvenantAppel(v: unknown): string[] {
  if (typeof v !== "string" || v.length > TAILLE_MAX_COPIE_AVENANT_APPEL) {
    throw new Error("copie de l'avenant d'appel illisible");
  }
  const t = v.replace(/\r\n?/g, "\n");
  if (!t.includes("Version du texte : `option-appel-v1`") || t.includes("{{")) {
    throw new Error("copie de l'avenant d'appel illisible");
  }
  return t
    .split(/\n\s*\n/)
    .map((x) => x.trim())
    .filter((x) => x !== "");
}

/** Chemin exact de la page de l'avenant : `/apporteur/dossier/<id>/<jeton>/avenant`. */
const CHEMIN_AVENANT = /^\/apporteur\/dossier\/[A-Za-z0-9_-]+\/[A-Za-z0-9_.-]+\/avenant$/;

export const COPY_AVENANT = {
  propose: {
    subject: "Une mise à jour de votre contrat",
    title: "Une mise à jour de votre contrat vous est proposée",
    preview: "Rien d'autre à faire que d'ouvrir votre lien personnel.",
  },
  relance: {
    subject: "Rappel : la mise à jour de votre contrat",
    title: "Un rappel au sujet de la mise à jour de votre contrat",
    preview: "Pour mémoire : une mise à jour de votre contrat vous est proposée.",
    pourMemoire: "Simple rappel : la mise à jour de votre contrat vous attend dans votre espace.",
  },
  commun: {
    miseAJour: (version: string, cible = "2.8") =>
      version
        ? `Une mise à jour de votre contrat d'apporteur vous est proposée : vous avez signé la version ${version}, et nous vous proposons la version ${cible}.`
        : `Une mise à jour de votre contrat d'apporteur vous est proposée : nous vous proposons la version ${cible}.`,
    lien: "Vous la trouverez sur votre lien personnel, avec le texte complet.",
    rien: "Il n'y a rien d'autre à faire.",
    garder:
      "Vous pouvez aussi garder votre version actuelle : cela n'a aucune conséquence pour vous.",
    /** Avenant n° 4 (version 2.13) : un refus a une conséquence, et une seule (article 8.3). */
    garderQuatre:
      "Vous pouvez aussi garder votre version actuelle : ce n'est pas une faute. La seule conséquence : les challenges publiés après votre refus ne s'appliquent pas à vous (article 8.3 de l'avenant).",
    cta: "Voir la mise à jour",
  },
  enregistreAppel: {
    subject: "Acceptation de l'avenant enregistrée",
    title: "Votre acceptation est enregistrée",
    preview: "L'avenant « option d'appel » prend effet aujourd'hui. Sa copie est dans ce message.",
    merci:
      "Nous avons bien enregistré votre acceptation de l'avenant « Demandes reçues par votre page : option d'appel ».",
    effet:
      "Il prend effet aujourd'hui, avec ce message. Il s'applique aux demandes reçues après ce message.",
    copie: "Voici la copie de l'avenant que vous avez accepté :",
  },
  enregistre: {
    subject: "Votre acceptation est enregistrée",
    title: "Votre acceptation est enregistrée",
    preview: "La version 2.8 de votre contrat s'applique à partir de la date indiquée.",
    previewVersion: (cible: string) =>
      `La version ${cible} de votre contrat s'applique à partir de la date indiquée.`,
    merci: "Nous avons bien enregistré votre acceptation de la mise à jour de votre contrat.",
    effet: (date: string, cible = "2.8") =>
      date
        ? `La version ${cible} s'applique à partir du ${date}.`
        : `La version ${cible} s'applique à partir de la date d'effet indiquée dans l'avenant.`,
    documents: "Vous trouvez ci-joint l'avenant, le contrat 2.8 et la preuve de votre acceptation.",
    documentsVersion: (cible: string) =>
      `Vous trouvez ci-joint l'avenant, le contrat ${cible} et la preuve de votre acceptation.`,
    /** Avenant n° 4 : la fiche des commissions est la quatrième pièce jointe. */
    documentsQuatre:
      "Vous trouvez ci-joint l'avenant, le contrat 2.13, la preuve de votre acceptation et la fiche des commissions.",
    retrouver: "Vous les retrouvez aussi à tout moment dans « Mes documents », sur votre espace.",
  },
} as const;

export const apporteurAvenantProposeSubject = (): string => COPY_AVENANT.propose.subject;
export const apporteurAvenantRelanceSubject = (): string => COPY_AVENANT.relance.subject;
export const apporteurAvenantEnregistreSubject = (): string => COPY_AVENANT.enregistre.subject;
export const apporteurAvenantAppelEnregistreSubject = (): string =>
  COPY_AVENANT.enregistreAppel.subject;

const texte = (v: unknown): string => (typeof v === "string" ? v.trim() : "");

/** Version affichée : seulement « 2.6 »-like (chiffres et points), sinon rien. */
function versionSure(v: unknown): string {
  const t = texte(v);
  return /^\d{1,2}(\.\d{1,2}){0,2}$/.test(t) ? t : "";
}

/** Lien rendu seulement en `https://`, sur l'origine du site, au chemin exact de la page de l'avenant. */
function lienAvenantSur(v: unknown): string | null {
  if (typeof v !== "string") return null;
  try {
    const u = new URL(v.trim());
    const ok =
      u.protocol === "https:" &&
      u.host === new URL(SITE_URL).host &&
      u.username === "" &&
      u.password === "" &&
      u.search === "" &&
      u.hash === "" &&
      CHEMIN_AVENANT.test(u.pathname);
    return ok ? u.href : null;
  } catch {
    return null;
  }
}

function Proposition({
  locale,
  payload,
  relance,
}: {
  locale: Locale;
  payload: Record<string, unknown>;
  relance: boolean;
}) {
  const p = payload as Partial<Payload>;
  const prenom = texte(p.prenom);
  const lien = lienAvenantSur(p.lienAvenant);
  const copie = relance ? COPY_AVENANT.relance : COPY_AVENANT.propose;
  return (
    <EmailLayout
      famille="B"
      preview={copie.preview}
      title={copie.title}
      locale={locale === "fr" ? "fr" : "en"}
      {...(lien ? { cta: { label: COPY_AVENANT.commun.cta, href: lien }, ctaSecret: true } : {})}
      sansReseauxSociaux
      signature="fondateur-court"
    >
      <Text style={emailStyles.paragraphStyle}>
        {salutation({ prenom }, locale)}{" "}
        {COPY_AVENANT.commun.miseAJour(versionSure(p.versionSignee), cibleDe(p))}
      </Text>
      {relance ? (
        <Text style={emailStyles.paragraphStyle}>{COPY_AVENANT.relance.pourMemoire}</Text>
      ) : null}
      <Text style={emailStyles.paragraphStyle}>
        {COPY_AVENANT.commun.lien} {COPY_AVENANT.commun.rien}
      </Text>
      <Text style={emailStyles.paragraphStyle}>
        {cibleDe(p) === "2.13" ? COPY_AVENANT.commun.garderQuatre : COPY_AVENANT.commun.garder}
      </Text>
    </EmailLayout>
  );
}

type Props = { locale: Locale; payload: Record<string, unknown> };

export const ApporteurAvenantProposeEmail = (props: Props) => (
  <Proposition {...props} relance={false} />
);
export const ApporteurAvenantRelanceEmail = (props: Props) => <Proposition {...props} relance />;

/**
 * Paragraphe de la copie de l'avenant : tous les MOTS du texte signé, dans l'ordre ; seuls les signes de
 * mise en forme (« ## », « ** », « - », « | ») deviennent des titres, du gras, des puces. Une empreinte de
 * 64 caractères n'a pas de point de coupure : sans ces règles, la page débordait à 375 et à 600 px.
 */
const PARAGRAPHE_COPIE = {
  ...emailStyles.paragraphStyle,
  whiteSpace: "pre-line",
  overflowWrap: "anywhere",
  wordBreak: "break-word",
} as const;

/**
 * Outlook pour Windows ignore `overflow-wrap` : `<wbr />` tous les 16 caractères dans l'empreinte, à
 * l'affichage seulement. Aucun caractère n'est ajouté : ni le texte de l'avenant ni la version texte
 * brut ne changent.
 */
function avecPointsDeCoupure(paragraphe: string): ReactNode {
  const morceaux = paragraphe.split(/(\b[0-9a-f]{64}\b)/i);
  if (morceaux.length === 1) return paragraphe;
  return morceaux.map((m, i) =>
    i % 2 === 0
      ? m
      : (m.match(/.{16}/g) ?? [m]).map((bloc, j) => (
          <Fragment key={`${i}-${j}`}>
            {j > 0 ? <wbr /> : null}
            {bloc}
          </Fragment>
        )),
  );
}

const TITRE_COPIE = { ...PARAGRAPHE_COPIE, fontWeight: 700 } as const;

/** Une ligne de la copie : gras et accents graves lus, jamais montrés. */
function enLigne(ligne: string): ReactNode {
  return ligne
    .replace(/`/g, "")
    .split(/\*\*(.+?)\*\*/)
    .map((m, i) =>
      i % 2 === 1 ? (
        <strong key={i}>{avecPointsDeCoupure(m)}</strong>
      ) : (
        <Fragment key={i}>{avecPointsDeCoupure(m)}</Fragment>
      ),
    );
}

/** Les cases du texte signé sont celles que la personne a cochées pour accepter. */
const PUCE = /^- (?:\[[ x]\] )?/;

/** Un paragraphe de la copie, ligne par ligne : titre, puce, ligne de tableau ou texte. */
function blocCopie(paragraphe: string, cle: number): ReactNode {
  if (/^-{3,}$/.test(paragraphe)) return null;
  return paragraphe.split("\n").map((ligne, i) => {
    const l = ligne.trim();
    // Ligne « |---|---| » : le trait sous l'en-tête d'un tableau, aucun mot.
    if (/^\|[\s|:-]+\|$/.test(l)) return null;
    const titre = /^#{1,6} (.+)$/.exec(l);
    if (titre)
      return (
        <Text key={`${cle}-${i}`} style={TITRE_COPIE}>
          {enLigne(titre[1] ?? "")}
        </Text>
      );
    const cellules = /^\|(.+)\|$/.exec(l);
    const lu = cellules
      ? (cellules[1] ?? "")
          .split("|")
          .map((c) => c.trim())
          .join(" : ")
      : PUCE.test(l)
        ? `• ${l.replace(PUCE, "")}`
        : l;
    return (
      <Text key={`${cle}-${i}`} style={PARAGRAPHE_COPIE}>
        {enLigne(lu)}
      </Text>
    );
  });
}

export function ApporteurAvenantAppelEnregistreEmail({ locale, payload }: Props) {
  const p = payload as Partial<Payload>;
  const prenom = texte(p.prenom);
  const c = COPY_AVENANT.enregistreAppel;
  // Lève sans copie lisible : l'e-mail ne part pas, l'avenant ne prend pas effet.
  const paragraphes = copieAvenantAppel(p.texteAvenant);
  return (
    <EmailLayout
      famille="B"
      preview={c.preview}
      title={c.title}
      locale={locale === "fr" ? "fr" : "en"}
      sansReseauxSociaux
      signature="fondateur-court"
    >
      <Text style={emailStyles.paragraphStyle}>
        {salutation({ prenom }, locale)} {c.merci}
      </Text>
      <Text style={emailStyles.paragraphStyle}>{c.effet}</Text>
      <Text style={emailStyles.paragraphStyle}>{c.copie}</Text>
      {paragraphes.map(blocCopie)}
    </EmailLayout>
  );
}

export function ApporteurAvenantEnregistreEmail({ locale, payload }: Props) {
  const p = payload as Partial<Payload>;
  const prenom = texte(p.prenom);
  const c = COPY_AVENANT.enregistre;
  const cible = cibleDe(p);
  return (
    <EmailLayout
      famille="B"
      preview={cible === "2.8" ? c.preview : c.previewVersion(cible)}
      title={c.title}
      locale={locale === "fr" ? "fr" : "en"}
      sansReseauxSociaux
      signature="fondateur-court"
    >
      <Text style={emailStyles.paragraphStyle}>
        {salutation({ prenom }, locale)} {c.merci}
      </Text>
      <Text style={emailStyles.paragraphStyle}>{c.effet(texte(p.dateEffet), cible)}</Text>
      <Text style={emailStyles.paragraphStyle}>
        {cible === "2.8"
          ? c.documents
          : cible === "2.13"
            ? c.documentsQuatre
            : c.documentsVersion(cible)}{" "}
        {c.retrouver}
      </Text>
    </EmailLayout>
  );
}
