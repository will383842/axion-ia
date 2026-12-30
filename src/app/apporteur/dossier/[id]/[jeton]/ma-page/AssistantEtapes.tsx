"use client";
// use-client: une seule étape visible à la fois, sans démonter aucun champ.

// Assistant pas à pas de « Ma page web » v2. Toutes les étapes restent DANS le même formulaire natif : on ne fait que
// poser l'attribut `hidden` sur celles qu'on ne regarde pas (les champs gardent leur valeur et partent tous à
// l'envoi, « Enregistrer et continuer plus tard » compris). Sans JavaScript, `<noscript>` rend tout visible.
// Aucun import hors React : le poids du paquet client de la route compte.

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

export interface EtapeAssistant {
  id: string;
  /** Texte court de la pastille. */
  titre: string;
  /** Noms des champs nécessaires à la publication (étape « faite » quand ils sont tous remplis). */
  requis: string[];
  /** Tous les noms de champs de l'étape (étape facultative « faite » dès qu'un seul est rempli). */
  champs: string[];
}

const PASTILLE =
  "inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border px-4 text-[18px] font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid focus-visible:outline-terracotta";
const BOUTON =
  "inline-flex min-h-[52px] flex-1 items-center justify-center rounded-2xl px-6 text-[18px] font-bold focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-solid focus-visible:outline-terracotta sm:flex-none";

function rempli(form: HTMLFormElement, nom: string, dejaPhoto: boolean): boolean {
  const els = Array.from(form.elements).filter(
    (e): e is HTMLInputElement => (e as HTMLInputElement).name === nom,
  );
  return els.some((e) =>
    e.type === "file"
      ? (e.files?.length ?? 0) > 0 || dejaPhoto
      : e.type === "checkbox" || e.type === "radio"
        ? e.checked
        : e.value.trim() !== "",
  );
}

export function AssistantEtapes({
  etapes,
  initiale,
  dejaPhoto,
  etapeSur,
  precedent,
  suivant,
  faite,
  libelleNav,
  brouillon,
  final,
  children,
}: {
  etapes: EtapeAssistant[];
  initiale: number;
  dejaPhoto: boolean;
  etapeSur: string;
  precedent: string;
  suivant: string;
  faite: string;
  libelleNav: string;
  /** Toujours visible : « Enregistrer et continuer plus tard ». */
  brouillon: ReactNode;
  /** Visible à la dernière étape seulement : « Préparer ma page web ». */
  final: ReactNode;
  children: ReactNode;
}) {
  const racine = useRef<HTMLDivElement>(null);
  const [cur, setCur] = useState(initiale);
  const [faits, setFaits] = useState<boolean[]>(() => etapes.map(() => false));
  const courant = useRef(initiale);
  const suite = useRef<{
    cible?: HTMLElement | null;
    invalide?: HTMLInputElement;
    titre?: boolean;
  }>({});
  const derniere = etapes.length - 1;

  const recalculer = useCallback(() => {
    const form = racine.current?.closest("form");
    if (!form) return;
    setFaits(
      etapes.map((e) =>
        e.requis.length > 0
          ? e.requis.every((n) => rempli(form, n, dejaPhoto))
          : e.champs.some((n) => rempli(form, n, dejaPhoto)),
      ),
    );
  }, [etapes, dejaPhoto]);

  const aller = useCallback(
    (i: number, o: { cible?: HTMLElement | null; invalide?: HTMLInputElement } = {}) => {
      const n = Math.min(Math.max(i, 0), derniere);
      suite.current = { ...o, titre: o.cible === undefined && !o.invalide };
      setCur(n);
      if (n === courant.current) applique(n);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `applique` lit des refs seulement
    [derniere],
  );

  // Pose `hidden` sur les étapes, puis fait ce que la navigation demandait (titre, champ, validation).
  function applique(n: number) {
    courant.current = n;
    racine.current?.querySelectorAll<HTMLElement>("[data-etape]").forEach((el) => {
      el.hidden = el.dataset["etape"] !== etapes[n]?.id;
    });
    const s = suite.current;
    suite.current = {};
    if (s.invalide) s.invalide.reportValidity();
    else if (s.cible) {
      s.cible.scrollIntoView({ block: "center" });
      s.cible.focus({ preventScroll: true });
    } else if (s.titre) {
      const t = document.getElementById(`titre-${etapes[n]?.id}`);
      if (t) {
        t.tabIndex = -1;
        racine.current?.scrollIntoView({ block: "start" });
        t.focus({ preventScroll: true });
      }
    }
    // La rangée seule défile, sur le côté : `scrollIntoView` faisait aussi descendre la page dès l'ouverture.
    const nav = racine.current?.querySelector<HTMLElement>("[data-assistant-nav]");
    const pastille = nav?.querySelector<HTMLElement>("[aria-current]");
    if (nav && pastille)
      nav.scrollLeft = pastille.offsetLeft - (nav.clientWidth - pastille.offsetWidth) / 2;
  }

  useEffect(() => {
    applique(cur);
    recalculer();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- à chaque changement d'étape seulement
  }, [cur]);

  useEffect(() => {
    const form = racine.current?.closest("form");
    // Un champ invalide dans une étape cachée : le navigateur ne peut pas le montrer. On ouvre son étape.
    const surInvalide = (e: Event) => {
      const t = e.target as HTMLInputElement;
      const i = etapes.findIndex(
        (x) => x.id === t.closest<HTMLElement>("[data-etape]")?.dataset["etape"],
      );
      if (i < 0 || i === courant.current) return;
      e.preventDefault();
      aller(i, { invalide: t });
    };
    // Un lien d'ancre (`#q-presentation`) vers un champ d'une étape cachée : on ouvre l'étape, puis on y va.
    const surAncre = () => {
      const cible = document.getElementById(decodeURIComponent(window.location.hash.slice(1)));
      const i = etapes.findIndex(
        (x) => x.id === cible?.closest<HTMLElement>("[data-etape]")?.dataset["etape"],
      );
      if (cible && i >= 0) aller(i, { cible });
    };
    // Entrée dans un champ : « Suivant » (ou « Préparer ma page » à la dernière étape), jamais le brouillon.
    const surEntree = (e: KeyboardEvent) => {
      const t = e.target as HTMLInputElement;
      if (e.key !== "Enter" || t.tagName !== "INPUT" || t.type === "file") return;
      e.preventDefault();
      if (courant.current < derniere) {
        aller(courant.current + 1);
        return;
      }
      const bouton = racine.current?.querySelector<HTMLButtonElement>(
        "[data-assistant-final] button[type=submit]",
      );
      if (form && bouton) form.requestSubmit(bouton);
    };
    form?.addEventListener("keydown", surEntree);
    form?.addEventListener("invalid", surInvalide, true);
    window.addEventListener("hashchange", surAncre);
    if (window.location.hash) surAncre();
    return () => {
      form?.removeEventListener("keydown", surEntree);
      form?.removeEventListener("invalid", surInvalide, true);
      window.removeEventListener("hashchange", surAncre);
    };
  }, [etapes, aller, derniere]);

  return (
    <div ref={racine} onInput={recalculer} onChange={recalculer}>
      <noscript>
        <style>{`[data-etape][hidden],[data-assistant-final][hidden]{display:block!important}[data-assistant-js]{display:none!important}`}</style>
      </noscript>
      <div data-assistant-js="">
        <p aria-live="polite" className="text-[18px] font-bold">
          {etapeSur.replace("{n}", String(cur + 1)).replace("{total}", String(etapes.length))}
        </p>
        <div aria-hidden="true" className="bg-sand mt-2 h-2.5 overflow-hidden rounded-full">
          <div
            className="bg-terracotta h-full rounded-full transition-[width]"
            style={{ width: `${((cur + 1) / etapes.length) * 100}%` }}
          />
        </div>
      </div>
      <nav
        aria-label={libelleNav}
        data-assistant-nav=""
        className="relative -mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-2 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0"
      >
        {etapes.map((e, i) => (
          <a
            key={e.id}
            href={`#groupe-${e.id}`}
            aria-current={i === cur ? "step" : undefined}
            onClick={(ev) => {
              ev.preventDefault();
              aller(i);
            }}
            className={`${PASTILLE} ${
              i === cur
                ? "border-terracotta bg-terracotta-soft text-terracotta-deep"
                : "border-border-strong bg-paper text-fg"
            }`}
          >
            {faits[i] ? (
              <>
                <span aria-hidden="true">✓</span>
                <span className="sr-only">{faite}</span>
              </>
            ) : null}
            {e.titre}
          </a>
        ))}
      </nav>

      <div className="mt-6 grid gap-8">{children}</div>

      <div data-assistant-js="" className="mt-8 flex gap-3">
        {cur > 0 ? (
          <button
            type="button"
            onClick={() => aller(cur - 1)}
            className={`${BOUTON} border-terracotta text-terracotta-deep hover:bg-terracotta-soft border-2`}
          >
            ← {precedent}
          </button>
        ) : null}
        {cur < derniere ? (
          <button
            type="button"
            onClick={() => aller(cur + 1)}
            className={`${BOUTON} bg-terracotta hover:bg-terracotta-deep ml-auto text-white`}
          >
            {suivant} →
          </button>
        ) : null}
      </div>
      <div className="mt-6 grid gap-3">
        {brouillon}
        <div data-assistant-final="" hidden={cur !== derniere} className="grid gap-3">
          {final}
        </div>
      </div>
    </div>
  );
}
