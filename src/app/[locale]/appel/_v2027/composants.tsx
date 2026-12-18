/**
 * Composants SERVEUR du parcours de rendez-vous v2027. Aucun `"use client"`, aucun script : les deux portes sont
 * des liens, les créneaux sont des liens, « Jours suivants » est un `<details>` natif.
 */
import Link from "next/link";
import type { ReactNode } from "react";

import type { CalendlyAvailabilityDay } from "@/server/calendly/availability";
import { urlDuFormulaire } from "@/server/calendly/formulaire-reservation";

import {
  AIGUILLAGE,
  CHEMIN_APPEL,
  CHEMIN_PORTE_DIAGNOSTIC,
  ETAPES_AVANT,
  ETAPES_FIL,
  MENTION_RESERVE,
  PORTES,
  SIGNATURE_EQUIPE,
  SIGNATURE_EQUIPE_APPUI,
  type Porte,
} from "./contenu-2027";

/** Fil en trois temps : le visiteur sait combien d'écrans le séparent de la fin. */
export function FilEtapes({ courante }: { courante: 1 | 2 | 3 }) {
  return (
    <ol className="rd-etapes" aria-label="Étapes du rendez-vous">
      {ETAPES_FIL.map((nom, i) => (
        <li
          key={nom}
          aria-current={i + 1 === courante ? "step" : undefined}
          data-fait={i + 1 < courante}
        >
          <span className="rd-etapes-n" aria-hidden="true">
            {i + 1}
          </span>
          {nom}
        </li>
      ))}
    </ol>
  );
}

/** La mention d'accès et l'aiguillage : en haut, avant les portes (décision de Williams, 16/12). */
export function MentionEtAiguillage() {
  return (
    <>
      <p className="rd-reserve">{MENTION_RESERVE}</p>
      <ul className="rd-aiguillage" aria-label="Autres demandes">
        {AIGUILLAGE.map((a) => (
          <li key={a.href}>
            <span>{a.question}</span>{" "}
            <Link href={a.href} prefetch={false}>
              {a.lien}
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

function Picto({ porte }: { porte: Porte }) {
  return porte === "rendez-vous" ? (
    <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true" focusable="false">
      <rect
        x="3.5"
        y="5"
        width="17"
        height="15"
        rx="3"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <path
        d="M3.5 10h17M8 3v4M16 3v4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true" focusable="false">
      <circle cx="10.5" cy="10.5" r="6" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="m15 15 5 5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Les deux portes : se distinguent au premier coup d'œil (titre, phrase, picto). Adresses : `/appel` et sa variante. */
export function Portes({ courante, suite }: { courante: Porte; suite: string }) {
  const hrefs: Record<Porte, string> = {
    "rendez-vous": `/fr${CHEMIN_APPEL}${suite}`,
    "demande-diagnostic": `/fr${CHEMIN_PORTE_DIAGNOSTIC}${suite}`,
  };
  return (
    <nav className="rd-portes" aria-label="Choisir le type d’échange">
      {(["rendez-vous", "demande-diagnostic"] as const).map((p) => (
        <Link
          key={p}
          href={hrefs[p]}
          prefetch={false}
          className="rd-porte"
          data-porte={p}
          aria-current={p === courante ? "page" : undefined}
        >
          <span className="rd-porte-ico">
            <Picto porte={p} />
          </span>
          <span className="rd-porte-etiquette">{PORTES[p].carteEtiquette}</span>
          <span className="rd-porte-titre">{PORTES[p].carte}</span>
          <span className="rd-porte-texte">{PORTES[p].carteTexte}</span>
          <span className="rd-porte-micro">{PORTES[p].carteMicro}</span>
        </Link>
      ))}
    </nav>
  );
}

const FUSEAU = "Europe/Paris";

function jourLisible(dateKey: string): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const t = new Intl.DateTimeFormat("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1)));
  return t.charAt(0).toUpperCase() + t.slice(1);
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
    liste.map((j) => (
      <section key={j.dateKey} className="rd-jour" aria-labelledby={`j-${j.dateKey}`}>
        <h3 id={`j-${j.dateKey}`}>{jourLisible(j.dateKey)}</h3>
        <ul>
          {j.slots.map((s) => (
            <li key={s.startIso}>
              <a
                className="rd-creneau"
                href={urlDuFormulaire(locale, s.startIso, parametres)}
                rel="nofollow"
              >
                {heureLisible(s.startIso)}
              </a>
            </li>
          ))}
        </ul>
      </section>
    ));
  const visibles = jours.slice(0, JOURS_VISIBLES);
  const suivants = jours.slice(JOURS_VISIBLES);
  return (
    <div className="rd-jours">
      {bloc(visibles)}
      {suivants.length > 0 ? (
        <details className="rd-suivants">
          <summary>Jours suivants</summary>
          <div className="rd-jours">{bloc(suivants)}</div>
        </details>
      ) : null}
    </div>
  );
}

/** « Ce qui va se passer » : trois étapes, sans durée ni heure. */
export function CeQuiVaSePasser({ porte }: { porte: Porte }) {
  const etapes = [...ETAPES_AVANT, PORTES[porte].etape3];
  return (
    <>
      <ol className="rd-passe">
        {etapes.map((e, i) => (
          <li key={e.titre}>
            <span className="rd-passe-n" aria-hidden="true">
              {i + 1}
            </span>
            <strong>{e.titre}</strong>
            <span>{e.texte}</span>
          </li>
        ))}
      </ol>
      <p className="rd-signature">
        <strong>{SIGNATURE_EQUIPE}</strong> {SIGNATURE_EQUIPE_APPUI}
      </p>
    </>
  );
}
