/**
 * Composants SERVEUR du parcours de rendez-vous v2027. Aucun `"use client"`, aucun script : les deux portes sont
 * des liens, les créneaux sont des liens, « Jours suivants » est un `<details>` natif.
 */
import Link from "next/link";
import type { ReactNode } from "react";

import type { CalendlyAvailabilityDay } from "@/server/calendly/availability";
import { urlDuFormulaire } from "@/server/calendly/formulaire-reservation";

import {
  AIGUILLE,
  ETAPES_AVANT,
  ETAPES_FIL,
  INDISPONIBLE,
  RAPPEL,
  PICTO_ETAPE_3,
  PORTES,
  PROFILS,
  SIGNATURE_EQUIPE_APPUI,
  type Porte,
} from "./contenu-2027";
import { SPRITE_RDV_2027 } from "./sprite-2027";

/** Pictos et illustrations de la maquette : sprite SVG statique, rendu UNE fois par page (ids uniques). */
export function Sprite() {
  return (
    <svg
      width="0"
      height="0"
      style={{ position: "absolute" }}
      aria-hidden="true"
      focusable="false"
      dangerouslySetInnerHTML={{ __html: SPRITE_RDV_2027 }}
    />
  );
}

/** Un symbole du sprite. `viewBox` : 24 pour les pictos `i-*`, 64 pour les illustrations `il-*`. */
export function Ico({
  nom,
  vue = 24,
  className,
  taille,
}: {
  nom: string;
  vue?: number | string;
  className?: string;
  /** Côté en pixels, quand la feuille de la page n'en donne pas. */
  taille?: number;
}) {
  return (
    <svg
      width={taille}
      height={taille}
      viewBox={typeof vue === "number" ? `0 0 ${vue} ${vue}` : vue}
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <use href={`#${nom}`} />
    </svg>
  );
}

/** Soulignement tracé à la main sous le mot d'accent du titre (identique à la maquette). */
export function Soulignement() {
  return (
    <svg viewBox="0 0 300 12" preserveAspectRatio="none" aria-hidden="true">
      <path
        d="M2 8 C 40 1, 70 12, 110 6 S 190 2, 230 8 S 280 4, 298 6"
        fill="none"
        stroke="var(--color-pep-safran)"
        strokeWidth="5"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Titre de l'écran : un seul H1, mot d'accent en italique souligné. */
export function TitreRdv({
  texte,
  id,
  court = false,
}: {
  texte: { readonly avant: string; readonly accent: string; readonly apres: string };
  id: string;
  court?: boolean;
}) {
  return (
    <h1 className={court ? "h1 m" : "h1"} id={id} data-focus tabIndex={-1}>
      {texte.avant}
      <span className="soul">
        <em className="acc">{texte.accent}</em>
        <Soulignement />
      </span>
      {texte.apres}
    </h1>
  );
}

/** Fil en trois temps : le visiteur sait combien d'écrans le séparent de la fin. */
export function FilEtapes({
  courante,
  termine = false,
}: {
  courante: 1 | 2 | 3;
  termine?: boolean;
}) {
  return (
    <ol
      className="steps"
      aria-label={termine ? "Avancement : terminé" : `Avancement : étape ${courante} sur 3`}
    >
      {ETAPES_FIL.map((nom, i) => {
        const n = i + 1;
        const fait = termine || n < courante;
        const classe = [
          fait ? "done" : n === courante ? "cur" : "",
          termine && n === 3 ? "fin" : "",
        ]
          .filter(Boolean)
          .join(" ");
        return (
          <li
            key={nom}
            className={classe || undefined}
            aria-current={!termine && n === courante ? "step" : undefined}
          >
            <i>{fait ? <Ico nom="i-coche" /> : n}</i>
            <span>{nom}</span>
          </li>
        );
      })}
    </ol>
  );
}

/** La pastille sous le titre (rendez-vous privés : lieu et durée). */
export function Mention({ picto, texte }: { picto: string; texte: string }) {
  return (
    <p className="mention">
      <Ico nom={picto} />
      <span>{texte}</span>
    </p>
  );
}

/**
 * « Vous êtes… » : cinq liens, aucun script. Le CSS `:target` ouvre le panneau choisi ; « Journaliste »
 * va droit à la page presse.
 * Aucune classe de statistiques sur ces liens.
 */
export function ChoixProfil() {
  return (
    <nav className="profils" id="profils" aria-labelledby="t-profils">
      <h2 id="t-profils">{AIGUILLE.question}</h2>
      {PROFILS.map((p) =>
        p.profil === "client" ? (
          <a key={p.profil} className="profil-client" href={`#${p.ancre}`}>
            <b>{p.libelle}</b>
            <span>{p.texte}</span>
            <span className="appel">
              {p.appel} <Ico nom="i-fl" />
            </span>
          </a>
        ) : "href" in p ? (
          <Link key={p.profil} className="profil" href={p.href} prefetch={false}>
            {p.libelle}
          </Link>
        ) : (
          <a key={p.profil} className="profil" href={`#${p.ancre}`}>
            {p.libelle}
          </a>
        ),
      )}
    </nav>
  );
}

/** La réponse à un choix qui n'ouvre pas le calendrier : ni créneau, ni rappel. */
export function PanneauProfil({
  profil,
}: {
  profil: Exclude<(typeof PROFILS)[number], { profil: "client" | "presse" }>;
}) {
  const titre = `t-${profil.ancre}`;
  return (
    <section className="carte panneau" id={profil.ancre} tabIndex={-1} aria-labelledby={titre}>
      <h2 className="h2" id={titre}>
        {profil.libelle}
      </h2>
      <p>{AIGUILLE.reserve}</p>
      <p>{profil.texte}</p>
      <p className="panneau-liens">
        {profil.liens.map((l, i) => (
          <Link key={l.href} className={i === 0 ? "btn-p" : "btn-s"} href={l.href} prefetch={false}>
            {l.libelle}
          </Link>
        ))}
      </p>
      <p>
        <a className="retour" href="#profils">
          {AIGUILLE.retour}
        </a>
      </p>
    </section>
  );
}

const FUSEAU = "Europe/Paris";

/** « Jeudi 17 décembre » en trois morceaux : le numéro du jour est mis en avant (maquette). */
function jourEnParties(dateKey: string): { semaine: string; jour: string; mois: string } {
  const [y, m, d] = dateKey.split("-").map(Number);
  const parties = new Intl.DateTimeFormat("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).formatToParts(new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1)));
  const de = (t: string): string => parties.find((p) => p.type === t)?.value ?? "";
  const semaine = de("weekday");
  return {
    semaine: semaine.charAt(0).toUpperCase() + semaine.slice(1),
    jour: de("day"),
    mois: de("month"),
  };
}

/** « 09 h 30 », heure de Paris (jamais l'heure du serveur, qui tourne en UTC). */
export function heureLisible(iso: string): string {
  const [h, mn] = new Intl.DateTimeFormat("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: FUSEAU,
  })
    .format(new Date(iso))
    .split(":");
  return `${h} h ${mn}`;
}

/** « Jeudi 17 décembre, 10 h » : l'écran 2 rappelle le créneau choisi. */
export function creneauLisible2027(debut: Date): string {
  const jour = new Intl.DateTimeFormat("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: FUSEAU,
  }).format(debut);
  const heure = heureLisible(debut.toISOString()).replace(" h 00", "\u00a0h");
  return `${jour.charAt(0).toUpperCase()}${jour.slice(1)}, ${heure}`;
}

const JOURS_VISIBLES = 4;

/** Les créneaux, lus côté serveur : chaque heure est un lien vers NOTRE formulaire. Aucune iframe, aucun appel du navigateur à Calendly. */
export function Creneaux({
  jours,
  parametres,
  locale,
}: {
  jours: readonly CalendlyAvailabilityDay[];
  parametres: string;
  locale: string;
}) {
  const bloc = (liste: readonly CalendlyAvailabilityDay[]): ReactNode =>
    liste.map((j) => {
      const t = jourEnParties(j.dateKey);
      return (
        <section key={j.dateKey} className="jour" aria-labelledby={`j-${j.dateKey}`}>
          <h3 id={`j-${j.dateKey}`}>
            {t.semaine} <b className="jn">{t.jour}</b> {t.mois}
          </h3>
          <div className="hres">
            {j.slots.map((s) => (
              <a
                key={s.startIso}
                className="hre"
                href={urlDuFormulaire(locale, s.startIso, parametres)}
                rel="nofollow"
              >
                {heureLisible(s.startIso)}
              </a>
            ))}
          </div>
        </section>
      );
    });
  const visibles = jours.slice(0, JOURS_VISIBLES);
  const suivants = jours.slice(JOURS_VISIBLES);
  return (
    <>
      <div className="jours">{bloc(visibles)}</div>
      {suivants.length > 0 ? (
        <details className="suivants">
          <summary className="plus">
            Jours suivants <Ico nom="i-fl" />
          </summary>
          <div className="jours">{bloc(suivants)}</div>
        </details>
      ) : null}
    </>
  );
}

/** La carte des créneaux, commune à tous les rendez-vous ; sans créneau, le lien « Nous écrire ». `children` : pied de carte. */
export function CarteCreneaux({
  surtitre,
  duree,
  jours,
  parametres,
  locale,
  sansCreneau,
  panneau,
  children,
}: {
  surtitre: string;
  /** « 30 min », lue chez Calendly : rendez-vous privés seulement (jamais de durée sur la page publique). */
  duree?: string | null;
  jours: readonly CalendlyAvailabilityDay[] | null;
  parametres: string;
  locale: string;
  /** Ce qui remplace « Nous écrire » quand aucun créneau ne s'affiche (« On vous rappelle »). */
  sansCreneau?: ReactNode;
  /** Page PUBLIQUE seulement : la carte est fermée tant que « Vous êtes… » ne l'ouvre pas. */
  panneau?: { readonly heure: string; readonly indisponible?: string | undefined };
  children?: ReactNode;
}) {
  const avecCreneaux = jours !== null && jours.length > 0;
  return (
    <section
      className={
        panneau
          ? panneau.indisponible
            ? "carte panneau-creneaux ouvert"
            : "carte panneau-creneaux"
          : "carte"
      }
      aria-labelledby="t-creneaux"
      id="creneaux"
      {...(panneau ? { tabIndex: -1 } : {})}
    >
      <div className="cbande">
        <Ico nom="i-agenda" />
        {surtitre}
      </div>
      <h2 className="h2" id="t-creneaux">
        {avecCreneaux || !sansCreneau ? "Choisissez un créneau" : RAPPEL.titre}
      </h2>
      {panneau?.indisponible ? (
        <p className="bandeau e" role="status">
          {panneau.indisponible}
        </p>
      ) : null}
      {avecCreneaux ? (
        <>
          <p className={panneau ? "tz tz-vue" : "tz"}>
            {panneau?.heure ?? (duree ? `${duree} · heure de Paris` : "Heure de Paris")}
          </p>
          <Creneaux jours={jours} parametres={parametres} locale={locale} />
        </>
      ) : (
        (sansCreneau ?? (
          <>
            <div className="vide" role="status">
              <Ico nom="i-agenda" />
              <div>
                <b>{INDISPONIBLE.titre}</b>
                <br />
                {INDISPONIBLE.texte}
              </div>
            </div>
            <p className="vide-lien">
              <Link className="btn-p" href={INDISPONIBLE.href} prefetch={false}>
                {INDISPONIBLE.lien} <Ico nom="i-fl" />
              </Link>
            </p>
          </>
        ))
      )}
      {children}
    </section>
  );
}

/** « Ce qui va se passer » : trois étapes illustrées (libellé court au téléphone), sans durée ni heure. */
export function CeQuiVaSePasser({ porte }: { porte: Porte }) {
  return (
    <ListeEtapes etapes={[...ETAPES_AVANT, { ...PORTES[porte].etape3, picto: PICTO_ETAPE_3 }]} />
  );
}

export interface EtapeIllustree {
  readonly titre: string;
  readonly court: string;
  readonly texte: string;
  readonly picto: string;
}

/** `texteAuTelephone` : le texte de l'étape reste lisible au téléphone (rendez-vous privés : il n'est écrit nulle part ailleurs). */
export function ListeEtapes({
  etapes,
  texteAuTelephone = false,
}: {
  etapes: readonly EtapeIllustree[];
  texteAuTelephone?: boolean;
}) {
  return (
    <>
      {/* Au téléphone, la feuille range les étapes en trois tuiles étroites : avec leur texte, elles s'empilent. */}
      <ol
        className="how"
        aria-label="Ce qui va se passer"
        style={texteAuTelephone ? { gridTemplateColumns: "minmax(0, 1fr)" } : undefined}
      >
        {etapes.map((e, i) => (
          <li
            key={e.titre}
            style={
              texteAuTelephone && i === etapes.length - 1 ? { paddingBottom: "12px" } : undefined
            }
          >
            <span className="pic">
              <Ico nom={e.picto} vue={64} />
            </span>
            <span>
              <b>
                <span className="d-l">{e.titre}</span>
                <span className="d-c">{e.court}</span>
              </b>
              <span className={texteAuTelephone ? "d" : "d d-l"}>{e.texte}</span>
            </span>
          </li>
        ))}
      </ol>
    </>
  );
}

/** La carte de l'équipe (avatars de la maquette) : sous « Ce qui va se passer ». */
export function CarteEquipe({ appui = SIGNATURE_EQUIPE_APPUI }: { appui?: string }) {
  return (
    <div className="equipe">
      <Ico nom="equipe-av" vue="0 0 100 46" />
      <p>
        Un membre de l’équipe <span className="nb">Axion-IA.com</span> vous répond.
        <span>{appui}</span>
      </p>
    </div>
  );
}
