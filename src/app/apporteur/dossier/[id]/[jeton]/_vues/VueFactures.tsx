// Vue « Mes factures » : le CORPS de la page, partagé entre l'espace de l'apporteur et la vue
// administrateur en lecture seule (plan ACCES-ESPACE-APPORTEUR, lot 4). Composant SERVEUR, sans
// lecture : les pièces arrivent déjà lues par les MÊMES fonctions que l'espace.
// Mode console : aucun jeton, les PDF deviennent du texte non cliquable.

import type { EspaceCommissionsVue } from "@/features/apporteurs-reseau/espace-commissions-assemblage";
import type { ReleveDeLEspace } from "@/features/apporteurs-reseau/releve-mensuel/espace";

import { EspaceCadre } from "../EspaceCadre";
import { TEXTES_COMMISSIONS } from "../mes-commissions/textes";
import { lienDocument, type ContexteEspace } from "./contexte";
import { LienInerte } from "./LienInerte";
import { SectionRelevesVue } from "./SectionRelevesVue";
import { jourEnLettres, jourParisDe } from "@/features/apporteurs-reseau/challenge-regles";

const TITRE = "Mes factures";

const LIEN =
  "text-terracotta-deep inline-flex min-h-[44px] items-center gap-2 text-[17px] font-bold underline underline-offset-4";

const date = (d: Date): string => jourEnLettres(jourParisDe(d), true);

const PASTILLE = "inline-flex shrink-0 items-center rounded-full px-3 py-1 text-[14px] font-bold";

export function VueFactures({
  dossier,
  contexte,
  vue,
  releves,
}: {
  dossier: { id: string; prenom: string };
  contexte: ContexteEspace;
  vue: EspaceCommissionsVue;
  releves: readonly ReleveDeLEspace[];
}): React.JSX.Element {
  return (
    <EspaceCadre
      actif="factures"
      base={contexte.base}
      id={dossier.id}
      {...(contexte.mode === "apporteur" ? { jeton: contexte.jeton } : {})}
      prenom={dossier.prenom}
      titre={TITRE}
      contexte={contexte}
    >
      <p className="text-fg-soft mt-2 text-[16px] leading-relaxed">
        Vos autofactures sont émises automatiquement dès que le client a réglé la prestation en
        totalité. Vous les recevez aussi par e-mail.
      </p>

      <section className="mt-5" aria-labelledby="pieces">
        <h2 id="pieces" className="font-serif text-[22px] font-medium">
          Mes factures et mes avoirs
        </h2>
        {vue.pieces.length === 0 ? (
          <p className="text-fg-soft mt-2 text-[16px]">{TEXTES_COMMISSIONS.aucuneFacture}</p>
        ) : (
          <ul className="mt-2 grid grid-cols-[minmax(0,1fr)] gap-3">
            {vue.pieces.map((p) => (
              <li
                key={p.numero}
                className="bg-paper border-border flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-2xl border p-4"
              >
                <div className="min-w-0">
                  <span
                    className={`${PASTILLE} ${
                      p.genre === "facture"
                        ? "bg-terracotta-soft text-terracotta-deep"
                        : "bg-sand text-fg"
                    }`}
                  >
                    {p.genre === "facture" ? "Facture" : "Avoir"}
                  </span>
                  {/* Un avoir peut ne pas porter de date : on n'affiche alors que son numéro. */}
                  <p className="mt-1 text-[17px] font-bold break-words">
                    {p.genre === "facture"
                      ? `Facture n° ${p.numero}${p.le ? ` du ${date(p.le)}` : ""}`
                      : `Avoir n° ${p.numero}`}
                  </p>
                </div>
                {lienDocument(contexte, `/factures/${p.numero}`) === null ? (
                  <LienInerte texte="Télécharger le PDF" />
                ) : (
                  <a
                    href={lienDocument(contexte, `/factures/${p.numero}`)!}
                    target="_blank"
                    rel="noopener"
                    className={LIEN}
                  >
                    Télécharger le PDF
                  </a>
                )}
              </li>
            ))}
          </ul>
        )}
        {vue.tronque ? (
          <p className="text-fg-soft mt-2 text-[16px]">{TEXTES_COMMISSIONS.borne}</p>
        ) : null}
      </section>

      <SectionRelevesVue contexte={contexte} releves={releves} />
    </EspaceCadre>
  );
}
