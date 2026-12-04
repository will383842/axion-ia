// « Mes factures » : les autofactures et les avoirs de l'apporteur, en LECTURE SEULE.
//
// `/apporteur/dossier/<id>/<jeton>/factures` : même lien personnel que l'espace. La page ne
// calcule rien : `lireEspaceCommissions` relit les pièces DÉJÀ écrites en base, et
// `relevesDeLEspace` les relevés mensuels envoyés. Le téléchargement reste la route sœur
// `/factures/<numero>`, qui revérifie tout. Composant SERVEUR.
//
//   · interrupteur éteint, lien faux ou révoqué, dossier non signé, mode restreint → 404 neutre ;
//   · le lien d'EXEMPLE de l'aperçu de la console → l'écran d'exemple, jamais un 404 ;
//   · base en panne → `error.tsx` de l'espace, jamais « 0 € » par défaut.

import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { lireDossierParLien } from "@/features/apporteurs-reseau/donnees";
import { lireEspaceCommissions } from "@/features/apporteurs-reseau/espace-commissions";
import { mesCommissionsActive } from "@/features/apporteurs-reseau/interrupteur-mes-commissions";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";
import { relevesDeLEspace } from "@/features/apporteurs-reseau/releve-mensuel/espace";

import { Coquille, EcranEtat } from "../Coquille";
import { EspaceCadre } from "../EspaceCadre";
import { SectionReleves } from "../mes-commissions/SectionReleves";
import { TEXTES_COMMISSIONS } from "../mes-commissions/textes";
import { TEXTES } from "../textes";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Mes factures — Axion-IA",
  robots: { index: false, follow: false, nocache: true },
  referrer: "same-origin",
};

const TITRE = "Mes factures";

const LIEN =
  "text-terracotta-deep inline-flex min-h-[44px] items-center gap-2 text-[17px] font-bold underline underline-offset-4";

const date = (d: Date) =>
  d.toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Paris",
  });

const PASTILLE = "inline-flex shrink-0 items-center rounded-full px-3 py-1 text-[14px] font-bold";

export default async function FacturesPage({
  params,
}: {
  params: Promise<{ id: string; jeton: string }>;
}) {
  const { id, jeton } = await params;
  if (!mesCommissionsActive()) notFound();
  if (id.toLowerCase() === ID_DOSSIER_EXEMPLE) {
    return (
      <Coquille>
        <EcranEtat
          pastilleTexte={TEXTES.exemplePastille}
          titre={TEXTES.exempleTitre}
          ligne={TEXTES.exempleLigne}
        />
      </Coquille>
    );
  }
  const dossier = await lireDossierParLien(id, jeton);
  if (!dossier || dossier.restreint || etatDeLaPage(dossier.statut) !== "signe") notFound();

  const base = `/apporteur/dossier/${dossier.id}/${jeton}`;
  const vue = await lireEspaceCommissions(
    { id: dossier.id, regimeTva: dossier.regimeTva },
    new Date(),
  );
  const releves = await relevesDeLEspace(dossier.id);

  return (
    <EspaceCadre
      actif="factures"
      base={base}
      id={dossier.id}
      jeton={jeton}
      prenom={dossier.prenom}
      titre={TITRE}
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
          <ul className="mt-2 grid gap-3">
            {vue.pieces.map((p) => (
              <li
                key={p.numero}
                className="bg-paper border-border flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4"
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
                  <p className="mt-1 truncate text-[17px] font-bold">
                    {p.genre === "facture"
                      ? `Facture n° ${p.numero}${p.le ? ` du ${date(p.le)}` : ""}`
                      : `Avoir n° ${p.numero}`}
                  </p>
                </div>
                <a
                  href={`${base}/factures/${p.numero}`}
                  target="_blank"
                  rel="noopener"
                  className={LIEN}
                >
                  Télécharger le PDF
                </a>
              </li>
            ))}
          </ul>
        )}
        {vue.tronque ? (
          <p className="text-fg-soft mt-2 text-[16px]">{TEXTES_COMMISSIONS.borne}</p>
        ) : null}
      </section>

      <SectionReleves base={base} releves={releves} />
    </EspaceCadre>
  );
}
