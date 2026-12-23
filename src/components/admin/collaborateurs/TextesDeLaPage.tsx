"use client";
// use-client: zones de texte et boutons de la console (état local, appel d'action serveur).

/**
 * Console (CON-1b) : une zone par section de la page, dans l'ordre de la page, avec toutes les versions
 * d'un texte en lecture seule, puis l'historique des gestes. Will modifie le texte en vigueur ; le texte
 * d'origine n'est jamais écrasé (chaque enregistrement est une ligne nouvelle, écrite côté serveur).
 */
import { usePathname } from "next/navigation";
import { useState, useTransition } from "react";

import { appelSurErreur } from "@/features/apporteurs-reseau/appel-sur";
import { enregistrerTexteDeWill } from "@/server/actions/equipe/textes";

export interface VersionAffichee {
  texte: string;
  /** Date ISO. */
  le: string;
  statut: string;
}

export interface QuestionAffichee {
  id: string;
  versions: {
    origine: VersionAffichee | null;
    personne: VersionAffichee | null;
    amelioree: VersionAffichee | null;
    will: VersionAffichee | null;
  };
  enVigueur: string | null;
}

export interface SectionAffichee {
  id: string;
  titre: string;
  questions: QuestionAffichee[];
}

export interface EvenementAffiche {
  action: string;
  acteur: string;
  /** Date ISO. */
  le: string;
}

const PARIS = { timeZone: "Europe/Paris" } as const;

/** JJ/MM, heure de Paris. */
export function jourMois(iso: string): string {
  return new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "2-digit", ...PARIS }).format(
    new Date(iso),
  );
}

/** JJ/MM HHhMM, heure de Paris. */
export function jourMoisHeure(iso: string): string {
  const h = new Intl.DateTimeFormat("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    ...PARIS,
  }).formatToParts(new Date(iso));
  const p = (t: string) => h.find((x) => x.type === t)?.value ?? "00";
  return `${jourMois(iso)} ${p("hour")}h${p("minute")}`;
}

const LIBELLES_ACTION: Record<string, string> = {
  texte_modifie_par_axion: "Texte modifié par Axion-IA.com",
  apercu_accepte: "Aperçu accepté par la personne",
  reprise_par_apporteur: "L'apporteur a repris sa page pendant la relecture",
  publication: "Mise en ligne",
  depublication: "Page retirée",
  refus: "Fiche refusée",
};

export function libelleAction(action: string): string {
  return LIBELLES_ACTION[action] ?? action;
}

const VERSIONS_LUES: ReadonlyArray<{ cle: keyof QuestionAffichee["versions"]; titre: string }> = [
  { cle: "origine", titre: "Ce qu'il a écrit" },
  { cle: "personne", titre: "Sa correction dans l'aperçu" },
  { cle: "amelioree", titre: "Version améliorée" },
  { cle: "will", titre: "Votre version" },
];

const LIEN_APERCU =
  "text-terracotta-deep inline-flex min-h-[44px] items-center font-semibold underline underline-offset-4";

/** Lien vers l'aperçu réel (nouvel onglet, jamais d'iframe : le site refuse l'affichage en cadre). */
function LienApercu({ href }: { href: string | null }) {
  if (!href) return null;
  return (
    <a href={href} target="_blank" rel="noopener" className={LIEN_APERCU}>
      {"Voir l'aperçu de la page"}
    </a>
  );
}

function ZoneQuestion({
  memberId,
  q,
  apercuHref,
}: {
  memberId: string;
  q: QuestionAffichee;
  apercuHref: string | null;
}) {
  const [texte, setTexte] = useState(q.enVigueur ?? "");
  const [changeLeFond, setChangeLeFond] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; texte: string } | null>(null);
  const [enCours, demarrer] = useTransition();

  const enregistrer = () =>
    demarrer(async () => {
      const r = await appelSurErreur(() =>
        enregistrerTexteDeWill(memberId, q.id, texte, changeLeFond),
      );
      setMessage(
        r.ok
          ? { ok: true, texte: "Texte enregistré. Le texte d'origine est gardé." }
          : { ok: false, texte: r.erreur },
      );
    });

  return (
    <div className="space-y-2 rounded border p-3" data-question={q.id}>
      <label className="flex flex-col gap-1">
        Texte qui sera publié
        <textarea
          rows={5}
          value={texte}
          maxLength={4000}
          onChange={(e) => setTexte(e.target.value)}
        />
      </label>
      {VERSIONS_LUES.map(({ cle, titre }) => {
        const v = q.versions[cle];
        return (
          <details key={cle}>
            <summary>
              {titre}
              {v ? ` (le ${jourMois(v.le)})` : ""}
              {cle === "amelioree" && v?.statut === "proposition"
                ? " (proposition, non publiée)"
                : ""}
            </summary>
            <p className="whitespace-pre-wrap">{v ? v.texte : "—"}</p>
          </details>
        );
      })}
      <label className="flex items-start gap-2">
        <input
          type="checkbox"
          checked={changeLeFond}
          onChange={(e) => setChangeLeFond(e.target.checked)}
        />
        Cette modification change le sens : la page repartira chez la personne pour relecture avant
        toute mise en ligne
      </label>
      <button type="button" disabled={enCours} onClick={enregistrer}>
        Enregistrer ce texte
      </button>
      {message ? <p role={message.ok ? "status" : "alert"}>{message.texte}</p> : null}
      {message?.ok ? <LienApercu href={apercuHref} /> : null}
    </div>
  );
}

export function TextesDeLaPage({
  memberId,
  sections,
  evenements,
}: {
  memberId: string;
  sections: SectionAffichee[];
  evenements: EvenementAffiche[];
}) {
  // `/<locale>/<adminPrefix>/collaborateurs/<id>/apercu`, quelle que soit la page de la console qui l'affiche.
  const racine = /^(\/[^/]+\/[^/]+\/collaborateurs)(?:\/|$)/.exec(usePathname() ?? "")?.[1];
  const apercuHref = racine ? `${racine}/${memberId}/apercu` : null;
  return (
    <div id="textes-de-la-page" className="space-y-6" aria-label="Textes de la page">
      <LienApercu href={apercuHref} />
      {sections.map((s) => (
        <section key={s.id} aria-label={s.titre} className="space-y-3">
          <h3 className="font-semibold">{s.titre}</h3>
          {s.questions.map((q) => (
            <ZoneQuestion key={q.id} memberId={memberId} q={q} apercuHref={apercuHref} />
          ))}
        </section>
      ))}
      <section aria-label="Historique" className="space-y-1">
        <h3 className="font-semibold">Historique</h3>
        <ul className="space-y-1">
          {evenements.map((e, i) => (
            <li key={`${e.le}-${i}`}>
              {jourMoisHeure(e.le)} — {libelleAction(e.action)} — {e.acteur}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
