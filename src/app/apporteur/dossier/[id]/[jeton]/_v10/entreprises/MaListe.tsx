// « MA LISTE » (E-04d, maquette v5) : la liste des personnes à contacter aujourd'hui, en colonnes.
// Règle visuelle IMP-15 : UN SEUL bouton « Appeler » plein sur tout l'écran (le premier de la première colonne) ;
// tous les autres sont en contour. Aucun bleu. Présentation seule, serveur, sans JavaScript : la liste vient de
// la phase CRM (onglets « Ma liste » non rendus tant que l'interrupteur de cette phase est éteint).

export interface ContactListe {
  readonly id: string;
  readonly nom: string;
  readonly detail: string;
  /** Lien `tel:` déjà formé par l'appelant ; absent : pas de bouton. */
  readonly telHref?: string;
}

export interface ColonneListe {
  readonly titre: string;
  readonly contacts: readonly ContactListe[];
}

const PLEIN =
  "bg-terracotta inline-flex min-h-[48px] items-center rounded-full px-5 text-[18px] font-bold text-paper";
const CONTOUR =
  "text-terracotta-deep border-terracotta-deep inline-flex min-h-[48px] items-center rounded-full border-2 bg-transparent px-5 text-[18px] font-bold";

export function MaListe({ colonnes }: { colonnes: readonly ColonneListe[] }): React.JSX.Element {
  // Le seul bouton plein : le premier contact qui a un numéro, dans l'ordre de lecture.
  const idPlein = colonnes.flatMap((c) => c.contacts).find((c) => c.telHref !== undefined)?.id;
  return (
    <div className="mt-4 grid gap-6 md:grid-cols-3">
      {colonnes.map((col) => (
        <section key={col.titre} aria-label={col.titre}>
          <h2 className="text-[20px] font-extrabold">{col.titre}</h2>
          <ul className="mt-3 space-y-3">
            {col.contacts.map((c) => {
              const estPlein = c.id === idPlein;
              return (
                <li key={c.id} className="bg-sand rounded-2xl p-4">
                  <p className="text-[18px] font-bold">{c.nom}</p>
                  <p className="text-fg-soft text-[18px]">{c.detail}</p>
                  {c.telHref !== undefined ? (
                    <a
                      href={c.telHref}
                      data-bouton-appeler={estPlein ? "plein" : "contour"}
                      className={`mt-3 ${estPlein ? PLEIN : CONTOUR}`}
                    >
                      Appeler
                    </a>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
