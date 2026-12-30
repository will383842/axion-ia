"use client";
// use-client: la confirmation vit au niveau de la page, donc survit au retrait de la carte.

// Quand une réponse est envoyée, l'action rafraîchit la liste et la carte quitte l'onglet « À traiter » :
// un message écrit DANS la carte disparaîtrait avec elle. Le fournisseur garde le dernier message,
// la zone `role="status"` (toujours présente, vide au départ) l'affiche au-dessus de la liste.
// Changer d'onglet (`onglet`) remet le message à zéro. Le fournisseur porte la boîte de la page.

import {
  createContext,
  useActionState,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from "react";

/** Un geste proposé avec l'annonce (ex. renvoyer l'e-mail qui n'est pas parti). Rend le nouveau message. */
export type GesteDeConfirmation = {
  libelle: string;
  agir: () => Promise<{ ok: boolean; message: string }>;
};

type Confirmation = {
  annoncer: (texte: string, geste?: GesteDeConfirmation) => void;
  texte: string;
  geste: GesteDeConfirmation | null;
  version: number;
};

const Contexte = createContext<Confirmation | null>(null);

export function FournisseurConfirmation({
  onglet,
  className,
  children,
}: {
  onglet: string;
  className?: string;
  children: ReactNode;
}) {
  const [etat, setEtat] = useState<{
    texte: string;
    geste: GesteDeConfirmation | null;
    version: number;
  }>({ texte: "", geste: null, version: 0 });
  const [ongletVu, setOngletVu] = useState(onglet);
  if (ongletVu !== onglet) {
    setOngletVu(onglet);
    setEtat({ texte: "", geste: null, version: 0 });
  }
  // `version` change à chaque annonce, même texte identique : le focus revient à chaque confirmation.
  const annoncer = useMemo(
    () => (texte: string, geste?: GesteDeConfirmation) =>
      setEtat((e) => ({ texte, geste: geste ?? null, version: e.version + 1 })),
    [],
  );
  const valeur = useMemo<Confirmation>(
    () => ({ annoncer, texte: etat.texte, geste: etat.geste, version: etat.version }),
    [annoncer, etat],
  );
  return (
    <Contexte.Provider value={valeur}>
      <div className={className}>{children}</div>
    </Contexte.Provider>
  );
}

/** `null` hors fournisseur (tests isolés) : le composant garde alors son affichage dans la carte. */
export function useConfirmation(): Confirmation | null {
  return useContext(Contexte);
}

/**
 * Pour un formulaire qui confirme son résultat : l'annonce part dans la zone de la page (qui survit au rafraîchissement
 * de la liste) et la fonction rend `true` ; le formulaire n'affiche alors rien lui-même. Hors fournisseur : `false`,
 * le formulaire garde son message à l'endroit du clic.
 */
export function useAnnonceDuResultat(etat: { etat: string; message?: string }): boolean {
  const c = useContext(Contexte);
  const annoncer = c?.annoncer;
  const message = etat.etat === "ok" ? (etat.message ?? "") : "";
  useEffect(() => {
    if (message && annoncer) annoncer(message);
  }, [message, annoncer, etat]);
  return c !== null;
}

/**
 * `useActionState`, plus l'annonce faite dès le retour du serveur. Un geste réussi peut retirer son
 * formulaire, ou sa carte, dans le même rendu : un effet de ce formulaire ne partirait jamais.
 */
export function useActionAnnoncee<E extends { etat: string; message?: string }>(
  action: (prec: E, fd: FormData) => Promise<E>,
  initial: Awaited<E>,
) {
  const annoncer = useContext(Contexte)?.annoncer;
  return useActionState<E, FormData>(async (prec, fd) => {
    const r = await action(prec, fd);
    if (r.etat === "ok" && r.message) annoncer?.(r.message);
    return r;
  }, initial);
}

/** Zone toujours présente, vide au départ ; reçoit le focus à chaque nouvelle confirmation. */
export function ZoneConfirmation() {
  const c = useContext(Contexte);
  const ref = useRef<HTMLParagraphElement>(null);
  const version = c?.version ?? 0;
  const geste = c?.geste ?? null;
  const annoncer = c?.annoncer;
  const [enCours, demarrer] = useTransition();
  useEffect(() => {
    if (version === 0) return;
    ref.current?.focus();
    ref.current?.scrollIntoView?.({ block: "nearest" });
  }, [version]);
  return (
    <>
      <p
        ref={ref}
        role="status"
        tabIndex={-1}
        // Un geste à faire = avertissement, jamais une réussite.
        className={`${geste ? "text-[color:var(--color-admin-warning)]" : "text-[color:var(--color-admin-success)]"} empty:sr-only`}
      >
        {c?.texte ?? ""}
      </p>
      {geste ? (
        <p>
          <button
            type="button"
            className="admin-button-secondary"
            disabled={enCours}
            onClick={() =>
              demarrer(async () => {
                const r = await geste.agir();
                // Raté : le bouton reste, avec le nouveau motif.
                annoncer?.(r.message, r.ok ? undefined : geste);
              })
            }
          >
            {geste.libelle}
          </button>
        </p>
      ) : null}
    </>
  );
}
