// GRILLE DE RÉFÉRENCE des commissions, RÉSERVÉE AUX APPORTEURS (décision de Will, 2026-10-09).
//
// `/apporteur/dossier/<apporteurId>/<jeton>/commissions` : la grille n'est visible qu'avec le lien
// personnel d'un apporteur (même contrôle que son espace, `lireDossierParLien`). Elle était
// publique sous `/fr/apporteur-affaires/commissions` ; cette adresse n'affiche plus qu'un message
// sobre, sans aucun chiffre.
//
// Le contrat (annexe 1, A1.7) renvoie à « la grille de référence que la Société publie » : elle
// est publiée À SES DESTINATAIRES, les apporteurs, produit par produit et datée.
// 🔑 Aucun chiffre écrit ici : tout vient de `grilleDeReference()` (regles.ts + pricing.ts), que
// la garde `la-grille-de-reference-est-celle-du-contrat.spec.ts` compare au contrat.

import { commissionJourneeIaDuContrat } from "@/features/apporteurs-reseau/commission-journee-ia-contrat";
import { contratAuDixDe } from "@/features/apporteurs-reseau/espace-commissions";
import { renvoiJourneeIa } from "@/features/apporteurs-reseau/renvoi-journee-ia";
import { versementMensuelActif } from "@/features/apporteurs-reseau/interrupteur-versement-mensuel";
import type { Metadata } from "next";

import {
  espaceV10Actif,
  espaceV10Pour,
} from "@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10";
import { lireDossierOuAccueil } from "@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil";
import {
  DATE_PUBLICATION_GRILLE,
  depuisLeDeLaLigne,
  grilleDeReference,
} from "@/features/apporteurs-reseau/grille-reference";
import historique from "@/features/apporteurs-reseau/grille-reference-historique.json";
import { GRILLE_RESERVEE } from "@/features/apporteurs-reseau/grille-reservee";
import { ID_DOSSIER_EXEMPLE } from "@/features/apporteurs-reseau/jeton";

import { EcranReserve } from "../_v10/dernieres/EcranReserve";
import { Coquille, EcranEtat } from "../Coquille";
import { VueGrilleV10 } from "../_v10/VueGrilleV10";
import { EspaceCadre } from "../EspaceCadre";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { absolute: "Grille de référence des commissions — Axion-IA.com" },
  robots: { index: false, follow: false, nocache: true },
};

interface PageProps {
  params: Promise<{ id: string; jeton: string }>;
}

/** « 05/10/2026 » depuis « 2026-10-05 ». */
const dateFr = (iso: string) => {
  const [a, m, j] = iso.split("-");
  return `${j}/${m}/${a}`;
};

export default async function GrilleDesCommissionsPage({ params }: PageProps) {
  const { id, jeton } = await params;
  // Seul un vrai lien personnel, valide, d'une fiche dans le réseau ouvre la grille. Sinon (lien
  // d'exemple de l'aperçu, lien invalide ou périmé, fiche retirée) : le message sobre, sans aucun
  // chiffre et sans 404 brutal (décision de Will, 09/10).
  const dossier =
    id.toLowerCase() === ID_DOSSIER_EXEMPLE ? null : await lireDossierOuAccueil(id, jeton);
  if (!dossier || dossier.restreint) {
    if (espaceV10Actif())
      return (
        <EcranReserve
          id={id}
          jeton={jeton}
          pastille="Réservé"
          titre={GRILLE_RESERVEE.titre}
          ligne={GRILLE_RESERVEE.texte}
          lienMort={!dossier}
        />
      );
    return (
      <Coquille>
        <EcranEtat
          pastilleTexte="Réservé"
          titre={GRILLE_RESERVEE.titre}
          ligne={GRILLE_RESERVEE.texte}
        />
      </Coquille>
    );
  }
  const grille = grilleDeReference();
  const base = `/apporteur/dossier/${dossier.id}/${jeton}`;
  // Le CADRE (menu de l'espace) n'ouvre que la branche SIGNÉE hors mode restreint ; les autres
  // branches gardent la coquille, qui porte alors le titre de la page.
  const sousContrat = !dossier.restreint && dossier.statut === "signe";

  if (espaceV10Pour(dossier.id)) {
    const auDix = versementMensuelActif() && (await contratAuDixDe(dossier.id));
    return (
      <VueGrilleV10
        auDix={auDix}
        journeeIa={await commissionJourneeIaDuContrat(dossier.id)}
        dossier={dossier}
        contexte={{ mode: "apporteur", id: dossier.id, jeton, base }}
        sousContrat={sousContrat}
      />
    );
  }

  const contenu = (
    <>
      <p className="text-fg-soft mt-5 text-[16px] leading-relaxed">
        Produits créés après la signature de votre contrat :{" "}
        {dossier.articleProduitsNouveaux ?? "annexe 1"}. Les produits de votre contrat gardent la
        commission qui y figure.
      </p>
      <p className="text-fg-soft mt-2 text-[16px] leading-relaxed">{renvoiJourneeIa(dossier)}</p>
      <p className="text-fg-muted mt-2 text-[14px]">
        Montants hors taxes. Une commission est due dans les conditions de votre contrat. Grille
        publiée le {dateFr(DATE_PUBLICATION_GRILLE)} ; chaque ligne indique depuis quand son montant
        s&apos;applique.
      </p>

      <div className="mt-6 grid gap-8">
        {grille.map((t) => (
          <section
            key={t.cle}
            className="min-w-0"
            aria-labelledby={`grille-${t.cle.replace(/\s/g, "-")}`}
          >
            <h2
              id={`grille-${t.cle.replace(/\s/g, "-")}`}
              className="font-serif text-[22px] font-medium"
            >
              {t.titre}
            </h2>
            <p className="text-fg-soft mt-1 text-[14px]">{t.regle}</p>
            <div
              tabIndex={0}
              role="region"
              aria-labelledby={`grille-${t.cle.replace(/\s/g, "-")}`}
              className="border-border bg-paper focus-visible:outline-terracotta mt-3 overflow-x-auto rounded-2xl border focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-solid"
            >
              <table className="w-full text-left text-[14px]">
                <thead className="bg-sand text-fg">
                  <tr>
                    {t.colonnes.map((c) => (
                      <th key={c} scope="col" className="px-3 py-2 font-semibold">
                        {c}
                      </th>
                    ))}
                    <th scope="col" className="px-3 py-2 font-semibold">
                      Depuis le
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {t.lignes.map((l) => (
                    <tr key={l.cellules.join("|")} className="border-border border-t">
                      {l.cellules.map((c, i) => (
                        <td
                          key={`${i}-${c}`}
                          className={
                            i === l.cellules.length - 1
                              ? "text-terracotta-deep px-3 py-2 font-semibold"
                              : "px-3 py-2"
                          }
                        >
                          {c}
                        </td>
                      ))}
                      <td className="text-fg-muted px-3 py-2 whitespace-nowrap">
                        {(() => {
                          const d = depuisLeDeLaLigne(t, l, historique);
                          return d ? dateFr(d) : "—";
                        })()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ))}
      </div>

      <a
        href={base}
        className="text-terracotta-deep mt-8 inline-flex min-h-[48px] items-center gap-2 text-[17px] font-bold underline underline-offset-4"
      >
        ← Retour à mon espace
      </a>
    </>
  );

  return sousContrat ? (
    <EspaceCadre
      actif="documents"
      base={base}
      id={dossier.id}
      jeton={jeton}
      prenom={dossier.prenom}
      signeLe={dossier.signeParSocieteAt}
      titre="Grille de référence des commissions"
    >
      {contenu}
    </EspaceCadre>
  ) : (
    <Coquille titre="Grille de référence des commissions">{contenu}</Coquille>
  );
}
