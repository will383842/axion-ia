"use client";
// use-client: état ouvert/fermé, focus et page courante dans le navigateur.
/**
 * Menu déroulant de la barre (« Prestations », « Ressources ») — refonte v5 du 09/12/2026.
 *
 * Modèle « disclosure » (WAI-ARIA APG) et NON `role="menu"` : un `<button>` qui porte `aria-expanded` +
 * `aria-controls`, et un panneau de liens ordinaires. L'ordre de tabulation reste celui du document :
 * bouton → liens du panneau → onglet suivant.
 *
 * Comportement (maquette validée) :
 *   - ouverture au clic (et au clavier, c'est un bouton) ; au survol de la souris avec 150 ms d'intention ;
 *   - fermeture par Échap (le focus revient sur le bouton), clic extérieur, sortie du focus, clic sur un
 *     lien du panneau, et 0,5 s après la sortie de la souris du bouton ET du panneau ;
 *   - d'un panneau à l'autre : un seul ouvert à la fois, sans délai ni animation (`nv-swap`) ;
 *   - panneau fermé = attribut `hidden` : hors de l'ordre de tabulation et de la largeur du document ;
 *   - le bouton porte `aria-current` quand la page courante est dans le groupe.
 *
 * Le contenu (liens, descriptions, prix de la Journée IA lu dans `pricing.ts`) est rendu par le composant
 * serveur `Header` : rien de tout cela n'entre dans le bundle client.
 */
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";

import { usePathname } from "@/i18n/navigation";
import { Ico } from "./NavSprite";
import { estPageCourante } from "./NavLink";

const INTENTION_SURVOL_MS = 150;
const DELAI_FERMETURE_MS = 500;
const EVENEMENT_OUVERTURE = "nv-deroulant-ouvre";

interface HeaderPrestationsMenuProps {
  label: string;
  panelLabel: string;
  /** Panneau plus étroit (« Ressources »). */
  etroit?: boolean;
  /** Pages du groupe : le bouton est « courant » quand l'une d'elles l'est. */
  hrefs?: readonly string[];
  children: ReactNode;
}

export function HeaderPrestationsMenu({
  label,
  panelLabel,
  etroit = false,
  hrefs = [],
  children,
}: HeaderPrestationsMenuProps) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const courant = hrefs.some((h) => estPageCourante(pathname, h));
  const panneauId = useId();
  const zone = useRef<HTMLDivElement>(null);
  const bouton = useRef<HTMLButtonElement>(null);
  const panneau = useRef<HTMLDivElement>(null);
  const minuteur = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const ouvertParSurvol = useRef(false);

  const annuler = useCallback(() => {
    if (minuteur.current) clearTimeout(minuteur.current);
    minuteur.current = undefined;
  }, []);

  const changer = useCallback((ouvrir: boolean) => {
    if (ouvrir) {
      // Dit aux autres déroulants de se fermer ; `nv-swap` coupe l'animation quand on passe de l'un à l'autre.
      const entete = zone.current?.closest("header");
      const autreOuvert =
        !!entete?.querySelector(".nv-dd.nv-on") && !zone.current?.classList.contains("nv-on");
      entete?.classList.toggle("nv-swap", autreOuvert);
      document.dispatchEvent(new CustomEvent(EVENEMENT_OUVERTURE, { detail: zone.current }));
    }
    setOpen(ouvrir);
  }, []);

  const planifier = useCallback(
    (ouvrir: boolean) => {
      annuler();
      minuteur.current = setTimeout(
        () => {
          ouvertParSurvol.current = ouvrir;
          changer(ouvrir);
        },
        ouvrir ? INTENTION_SURVOL_MS : DELAI_FERMETURE_MS,
      );
    },
    [annuler, changer],
  );

  useEffect(() => {
    const surAutreOuvert = (e: Event) => {
      if ((e as CustomEvent).detail !== zone.current) setOpen(false);
    };
    document.addEventListener(EVENEMENT_OUVERTURE, surAutreOuvert);
    return () => document.removeEventListener(EVENEMENT_OUVERTURE, surAutreOuvert);
  }, []);

  useEffect(() => {
    if (!open) return;
    const surTouche = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      bouton.current?.focus();
    };
    const surClicExterieur = (e: PointerEvent) => {
      if (zone.current && !zone.current.contains(e.target as Node)) setOpen(false);
    };
    const surClicLien = (e: MouseEvent) => {
      if ((e.target as HTMLElement).closest("a")) setOpen(false);
    };
    const p = panneau.current;
    document.addEventListener("keydown", surTouche);
    document.addEventListener("pointerdown", surClicExterieur);
    p?.addEventListener("click", surClicLien);
    return () => {
      document.removeEventListener("keydown", surTouche);
      document.removeEventListener("pointerdown", surClicExterieur);
      p?.removeEventListener("click", surClicLien);
    };
  }, [open]);

  useEffect(() => {
    const z = zone.current;
    if (!z) return;
    const surEntree = (e: PointerEvent) => {
      if (e.pointerType === "mouse") planifier(true);
    };
    const surSortie = (e: PointerEvent) => {
      if (e.pointerType === "mouse") planifier(false);
    };
    const surPerteFocus = (e: FocusEvent) => {
      if (!z.contains(e.relatedTarget as Node | null)) {
        annuler();
        setOpen(false);
      }
    };
    z.addEventListener("pointerenter", surEntree);
    z.addEventListener("pointerleave", surSortie);
    z.addEventListener("focusout", surPerteFocus);
    return () => {
      z.removeEventListener("pointerenter", surEntree);
      z.removeEventListener("pointerleave", surSortie);
      z.removeEventListener("focusout", surPerteFocus);
      annuler();
    };
  }, [annuler, planifier]);

  return (
    <div ref={zone} className={open ? "nv-dd nv-on" : "nv-dd"}>
      <button
        ref={bouton}
        type="button"
        aria-expanded={open}
        aria-controls={panneauId}
        aria-current={courant ? "true" : undefined}
        onClick={() => {
          annuler();
          if (open && ouvertParSurvol.current) {
            ouvertParSurvol.current = false;
            return;
          }
          ouvertParSurvol.current = false;
          changer(!open);
        }}
        className="nv-ni nv-rel"
      >
        {label} <Ico n="chev" zone="nv" className="nv-chev" />
      </button>
      <div
        ref={panneau}
        id={panneauId}
        role="region"
        aria-label={panelLabel}
        hidden={!open}
        className={etroit ? "nv-panel nv-small" : "nv-panel"}
      >
        {children}
      </div>
    </div>
  );
}
