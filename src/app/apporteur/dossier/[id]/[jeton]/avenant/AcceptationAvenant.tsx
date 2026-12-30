"use client";
// use-client: les 2 cases de l'article 7 de l'avenant, et les deux boutons « J'accepte » /
// « Je préfère garder ma version actuelle ». Le serveur revérifie tout.

import { useState, useSyncExternalStore, useTransition } from "react";
import { useRouter } from "next/navigation";

import {
  CASES_AVENANT,
  casesCompletesAvenant,
  casesConnuesAvenant,
  casesConnuesDe,
  obligatoiresCochees,
  type CaseAvenantListe,
} from "@/features/apporteurs-reseau/avenant/acceptation-regles";

import { RetourEspace } from "../RetourEspace";
import { accepterAvenantAction, declinerAvenantAction, type Resultat } from "./actions";

/** Identifiant de la liste de cases de l'avenant n° 2 : sert à relire l'état réel des cases au montage. */
const ID_CASES_AVENANT = "cases-avenant-liste";

/**
 * Les cases DÉJÀ cochées dans la page rendue par le serveur, avant que React ne reprenne la main (réseau lent : la
 * personne a pu cocher avant l'hydratation). Lu pendant le premier rendu, avant que React ne remette les cases à leur
 * état initial. Côté serveur, ou sans la liste dans la page (navigation côté client) : aucune.
 */
function casesDejaCochees(): string[] {
  if (typeof document === "undefined") return [];
  const liste = document.getElementById(ID_CASES_AVENANT);
  if (!liste) return [];
  return Array.from(liste.querySelectorAll<HTMLInputElement>('input[type="checkbox"]:checked')).map(
    (c) => c.value,
  );
}

/** Abonnement sans objet : `useSyncExternalStore` ne sert ici qu'à distinguer le rendu serveur du montage. */
const sAbonnerSansRien = () => () => undefined;

const carte = "bg-paper shadow-card rounded-2xl p-4 sm:p-5";
const boutonPrincipal =
  "bg-terracotta hover:bg-terracotta-deep focus-visible:outline-terracotta inline-flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl px-6 text-[18px] font-bold text-white focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-solid disabled:bg-sand-deep disabled:text-fg-soft disabled:cursor-not-allowed";
const boutonSecondaire =
  "border-border-strong text-fg hover:bg-sand inline-flex min-h-[56px] items-center justify-center rounded-2xl border px-5 text-[17px] font-semibold";

function Erreur({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p
      role="alert"
      className="bg-terracotta-soft text-error mt-4 rounded-xl p-3 text-[16px] font-semibold"
    >
      {message}
    </p>
  );
}

export function AcceptationAvenant({
  id,
  jeton,
  empreinteLue,
  ficheLue,
  version,
  cases: liste,
  nouveau,
}: {
  id: string;
  jeton: string;
  /** SHA-256 du texte de l'avenant affiché : renvoyé tel quel à l'acceptation. */
  empreinteLue: string;
  /** Avenant n° 4 : SHA-256 de la fiche des commissions jointe, telle qu'affichée. */
  ficheLue?: string;
  /** Version cible de l'avenant (celle de la ligne en base). */
  version: string;
  /**
   * Avenant n° 2 : ses cases (`CASES_AVENANT_2_11`), passées par le serveur, dont une FACULTATIVE. Absent : les
   * deux cases de l'avenant n° 1, écran inchangé.
   */
  cases?: readonly CaseAvenantListe[];
  /** Nouvel espace : les écrans de réponse rendus par le serveur ; la boîte de réponse change de dessin. */
  nouveau?: { accepte: React.ReactNode; decline: React.ReactNode };
}) {
  const router = useRouter();
  // Le premier rendu reste celui du serveur (aucune case) : pas d'écart d'hydratation. L'état réel des cases est relu
  // pendant ce premier rendu, puis repris dès le montage, avant toute peinture.
  const [dejaCochees] = useState<string[]>(() => (liste ? casesDejaCochees() : []));
  const monte = useSyncExternalStore(
    sAbonnerSansRien,
    () => true,
    () => false,
  );
  const [choix, setChoix] = useState<string[] | null>(null);
  const cases = choix ?? (monte ? dejaCochees : []);
  const [enCours, demarrer] = useTransition();
  const [erreur, setErreur] = useState<string | null>(null);
  const [fini, setFini] = useState<"accepte" | "decline" | null>(null);
  const [confirmeRefus, setConfirmeRefus] = useState(false);

  const cochees = liste ? casesConnuesDe(liste, cases) : casesConnuesAvenant(cases);
  const completes = liste ? obligatoiresCochees(liste, cases) : casesCompletesAvenant(cases);

  function basculer(cle: string) {
    setErreur(null);
    setChoix((c) => {
      const base = c ?? dejaCochees;
      return base.includes(cle) ? base.filter((x) => x !== cle) : [...base, cle];
    });
  }

  function envoyer(action: (fd: FormData) => Promise<Resultat>, decision: "accepte" | "decline") {
    setErreur(null);
    const fd = new FormData();
    fd.set("id", id);
    fd.set("jeton", jeton);
    fd.set("empreinteLue", empreinteLue);
    if (ficheLue) fd.set("ficheLue", ficheLue);
    for (const c of cochees) fd.append("cases", c);
    demarrer(async () => {
      try {
        const r = await action(fd);
        if (r.ok) {
          setFini(decision);
          router.refresh();
        } else {
          setErreur(r.message);
        }
      } catch {
        // Les cases restent cochées à l'écran.
        setErreur("Connexion perdue. Réessayez dans un instant.");
      }
    });
  }

  if (nouveau && fini) return <>{fini === "accepte" ? nouveau.accepte : nouveau.decline}</>;

  if (fini === "accepte") {
    // L'acceptation vient d'être reçue : l'enregistrement (et donc la date d'effet) est
    // postérieur. Ne jamais afficher « enregistrée » ici.
    return (
      <>
        <section
          aria-labelledby="avenant-accepte"
          className="bg-paper bg-halo-warm shadow-card rounded-3xl p-6 text-center sm:p-8"
        >
          <h2
            id="avenant-accepte"
            className="font-serif text-[26px] leading-tight font-medium tracking-tight"
          >
            Votre acceptation est bien reçue
          </h2>
          <p className="text-fg-soft mt-3 text-[18px] leading-relaxed">
            Merci. La version {version} s&apos;appliquera à partir de la date d&apos;effet
            qu&apos;Axion-IA.com vous indiquera par e-mail.
          </p>
        </section>
        <RetourEspace id={id} jeton={jeton} />
      </>
    );
  }

  if (fini === "decline") {
    return (
      <>
        <section
          aria-labelledby="avenant-decline"
          className="bg-paper bg-halo-warm shadow-card rounded-3xl p-6 text-center sm:p-8"
        >
          <h2
            id="avenant-decline"
            className="font-serif text-[26px] leading-tight font-medium tracking-tight"
          >
            Vous gardez votre version actuelle
          </h2>
          <p className="text-fg-soft mt-3 text-[18px] leading-relaxed">
            C&apos;est noté : votre contrat continue de s&apos;appliquer sans changement
            {version === "2.13"
              ? ". La seule conséquence : les challenges publiés après votre refus ne s'appliquent pas à vous."
              : ", et cela n'a aucune conséquence pour vous."}{" "}
            Si vous changez d&apos;avis, répondez simplement à notre e-mail : nous vous proposerons
            à nouveau la mise à jour.
          </p>
        </section>
        <RetourEspace id={id} jeton={jeton} />
      </>
    );
  }

  // Avenant n° 2 : une case facultative ; avenant n° 3 : deux cases, toutes obligatoires.
  const toutObligatoire = liste?.every((c) => c.obligatoire) ?? false;

  const casesListe = liste ? (
    <fieldset id={ID_CASES_AVENANT} className="mt-1">
      <legend className="text-fg-soft text-[15px]">
        {toutObligatoire
          ? "Les deux cases doivent être cochées pour accepter la mise à jour."
          : "Les trois premières cases sont obligatoires pour accepter. La quatrième est facultative : si vous ne la cochez pas, cela ne change rien à la mise à jour."}
      </legend>
      {liste.map((c) => (
        <label
          key={c.cle}
          className={
            nouveau ? "" : `${carte} hover:bg-sand mt-4 flex cursor-pointer items-start gap-3`
          }
        >
          <input
            type="checkbox"
            name="cases"
            value={c.cle}
            checked={cochees.includes(c.cle)}
            onChange={() => basculer(c.cle)}
            className="accent-terracotta mt-1 h-6 w-6 shrink-0"
          />
          <span className="text-[16px] leading-snug">
            {c.libelle}
            {c.obligatoire ? null : (
              <span className="text-fg-soft mt-1 block text-[15px]">Facultatif</span>
            )}
          </span>
        </label>
      ))}
    </fieldset>
  ) : null;

  return (
    <section aria-labelledby="avenant-cases" className={nouveau ? "sb-reponse" : undefined}>
      <h2 id="avenant-cases" className="font-serif text-[22px] font-medium">
        Votre choix
      </h2>
      {liste ? (
        casesListe
      ) : (
        <p className="text-fg-soft mt-1 text-[15px]">
          Les deux cases doivent être cochées pour accepter la mise à jour.
        </p>
      )}
      {liste
        ? null
        : CASES_AVENANT.map((c) => (
            <label
              key={c.cle}
              className={
                nouveau ? "" : `${carte} hover:bg-sand mt-4 flex cursor-pointer items-start gap-3`
              }
            >
              <input
                type="checkbox"
                checked={cochees.includes(c.cle)}
                onChange={() => basculer(c.cle)}
                className="accent-terracotta mt-1 h-6 w-6 shrink-0"
              />
              <span className="text-[16px] leading-snug">{c.texte}</span>
            </label>
          ))}
      {!completes ? (
        <p className="text-fg-soft mt-4 text-[15px]">
          {liste && !toutObligatoire
            ? "Cochez les trois cases obligatoires avant d'accepter."
            : "Cochez les deux cases avant d'accepter."}
        </p>
      ) : null}
      {liste && enCours ? (
        <p className="text-fg-soft mt-4 text-[15px]" role="status">
          Envoi de votre réponse…
        </p>
      ) : null}
      <Erreur message={erreur} />
      {confirmeRefus ? (
        <div className="mt-5 grid gap-3">
          <p className="text-fg-soft text-[15px]" role="status">
            Vous garderez alors votre version actuelle, sans changement.
            {version === "2.13"
              ? " Les challenges publiés après votre refus ne s'appliqueront pas à vous."
              : null}{" "}
            Confirmez-vous votre refus ?
          </p>
          <button
            type="button"
            className={boutonSecondaire}
            disabled={enCours}
            onClick={() => envoyer(declinerAvenantAction, "decline")}
          >
            Oui, je refuse
          </button>
          <button
            type="button"
            className={boutonSecondaire}
            disabled={enCours}
            onClick={() => setConfirmeRefus(false)}
          >
            Annuler
          </button>
        </div>
      ) : (
        <>
          <div className="mt-5 scroll-mb-28">
            <button
              type="button"
              className={boutonSecondaire}
              disabled={enCours}
              onClick={() => {
                setErreur(null);
                setConfirmeRefus(true);
              }}
            >
              Je préfère garder ma version actuelle
            </button>
          </div>
          {/* Réserve de place : la barre fixe ne cache jamais la fin de la page. */}
          <div aria-hidden="true" className={nouveau ? "hidden" : "h-24"} />
          {/* Barre collante : « Accepter » reste à portée du pouce, sans descendre tout le texte. */}
          <div
            data-barre-avenant=""
            className={
              nouveau
                ? "flex flex-wrap gap-3"
                : "bg-paper border-border fixed inset-x-0 bottom-0 z-40 flex gap-3 border-t px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
            }
          >
            <button
              type="button"
              className={`${boutonPrincipal} flex-1`}
              disabled={enCours || !completes}
              onClick={() => envoyer(accepterAvenantAction, "accepte")}
            >
              Accepter
            </button>
            <a href={`/apporteur/dossier/${id}/${jeton}`} className={`${boutonSecondaire} flex-1`}>
              Plus tard
            </a>
          </div>
        </>
      )}
    </section>
  );
}
