// Vue « Mes commissions » : le CORPS de la page, partagé entre l'espace de l'apporteur et la vue
// administrateur en lecture seule (plan ACCES-ESPACE-APPORTEUR, lot 4). Composant SERVEUR, sans
// lecture ni écriture : les montants arrivent déjà lus par les MÊMES fonctions que l'espace.
// Mode console : aucun jeton, les PDF deviennent du texte non cliquable.

import type {
  CommissionVue,
  EspaceCommissionsVue,
  VirementAVenirVue,
} from "@/features/apporteurs-reseau/espace-commissions-assemblage";
import { argentEnAttente } from "@/features/apporteurs-reseau/gel-affichage";
import { texteVerification } from "@/features/apporteurs-reseau/textes-verification";
import type { ReleveDeLEspace } from "@/features/apporteurs-reseau/releve-mensuel/espace";

import { Coquille } from "../Coquille";
import { EspaceCadre } from "../EspaceCadre";
import { COMMENT_AU_DIX, TEXTES_COMMISSIONS as T, texteEtat } from "../mes-commissions/textes";
import {
  texteEtat as texteEtatSeul,
  texteEtatAvecReste as texteEtatDeclaration,
  TEXTES_DECLARATION,
} from "../textes-declaration";
import { ACCUEIL } from "./textes-accueil";
import { estConsole, lienDocument, lienOnglet, type ContexteEspace } from "./contexte";
import { LienInerte } from "./LienInerte";
import { SectionRelevesVue } from "./SectionRelevesVue";
import { jourEnLettres, jourParisDe } from "@/features/apporteurs-reseau/challenge-regles";

const date = (d: Date): string => jourEnLettres(jourParisDe(d), true);

const euros = (cents: number) =>
  `${(cents / 100).toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;

const LIEN =
  "text-terracotta-deep inline-flex min-h-[44px] items-center gap-2 text-[17px] font-bold underline underline-offset-4";

function lienPiece(ctx: ContexteEspace, numero: string, libelle: string) {
  const href = lienDocument(ctx, `/factures/${numero}`);
  if (href === null) return <LienInerte texte={`↓ ${libelle}`} />;
  return (
    <a href={href} target="_blank" rel="noopener" className={LIEN}>
      ↓ {libelle}
    </a>
  );
}

/** `gele` : changement de compte en cours ou illisible, aucune date de versement. */
function Ligne({ c, gele, auDix }: { c: CommissionVue; gele: boolean; auDix?: boolean }) {
  const texte = texteEtat(c.etat, {
    facture: c.numeroFacture,
    factureLe: c.factureLe ? date(c.factureLe) : null,
    echeanceLe: c.echeanceLe && !gele ? date(c.echeanceLe) : null,
    sansDate: gele,
    verseeLe: c.verseeLe ? date(c.verseeLe) : null,
    avoir: c.numeroAvoir,
    montant: c.montantCents !== null ? euros(c.montantCents) : null,
    piecesAttendues: c.piecesAttendues,
    accordPossible: c.accordPossible,
    auDix,
  });
  if (!texte) return null;
  const reprise = c.etat === "reprise_a_deduire" || c.etat === "reprise_deduite";
  return (
    <li className="mt-2 text-[16px]">
      {c.nature ? <p className="text-fg-soft">{c.nature}</p> : null}
      {c.montantCents !== null && !reprise ? (
        <p className="font-bold">
          {c.prime && c.numeroFacture === null
            ? T.prime(euros(c.montantCents))
            : T.commission(euros(c.montantCents))}
        </p>
      ) : null}
      <p>{texte}</p>
      {c.piecesAttendues ? <p>{T.piecesAussi}</p> : null}
      {c.verification ? (
        <p>
          {texteVerification(
            gele && c.verification.phase === "en_cours"
              ? { phase: "en_cours", avantLe: null }
              : c.verification,
            date,
          )}
        </p>
      ) : null}
    </li>
  );
}

function Virement({ v, ctx }: { v: VirementAVenirVue; ctx: ContexteEspace }) {
  const m = v.montants;
  return (
    <div className="bg-paper border-border mt-2 rounded-2xl border p-4 text-[16px]">
      <p className="font-bold">{T.factureDu(v.numero, date(v.factureLe))}</p>
      {m === null ? (
        <p>{T.montantEnVerification}</p>
      ) : (
        <p>
          {v.regime === "assujetti" && m.tvaCents !== null
            ? T.assujetti(euros(m.htCents), euros(m.tvaCents), euros(m.ttcCents))
            : T.franchise(euros(m.htCents))}
        </p>
      )}
      <p className="text-fg-soft">{T.netApresAvoirs}</p>
      <p>{T.echeance(date(v.echeanceLe))}</p>
      {v.versement ? <p>{v.versement}</p> : null}
      {v.factureRecue ? null : lienPiece(ctx, v.numero, T.telechargerFacture(v.numero))}
    </div>
  );
}

export function VueMesCommissions({
  dossier,
  contexte,
  vue,
  releves,
  sousContrat,
  accord,
}: {
  /** Carte « faites la facture de ma prime », en tête ; absente : la page d'avant. */
  accord?: React.ReactNode;
  dossier: { id: string; prenom: string };
  contexte: ContexteEspace;
  vue: EspaceCommissionsVue;
  releves: readonly ReleveDeLEspace[];
  /** Branche signée hors mode restreint : le cadre complet. Un résilié garde la coquille simple. */
  sousContrat: boolean;
}): React.JSX.Element {
  const hrefGrille = lienDocument(contexte, "/commissions");
  // Virements gelés : ni montant annoncé ni date, la phrase d'attente à leur place.
  const gele = !!vue.virementsGeles && argentEnAttente(vue);
  // Changement de compte illisible : on ne sait pas, donc aucune date non plus.
  const illisible = !!vue.gelIllisible && argentEnAttente(vue);
  const contenu = (
    <>
      <a href={lienOnglet(contexte, "")} className={LIEN}>
        {T.retour}
      </a>
      <p className="text-fg-soft mt-2 text-[17px]">{T.sousTitre}</p>
      {accord}

      {gele || illisible || vue.virements.length > 0 ? (
        <section className="mt-6" aria-labelledby="virement">
          <h2 id="virement" className="font-serif text-[22px] font-medium">
            {T.virementTitre}
          </h2>
          {gele || illisible ? (
            <p className="mt-2 text-[17px] font-bold">
              {gele ? ACCUEIL.virementGele : ACCUEIL.virementIndisponible}
            </p>
          ) : (
            <>
              {vue.versementMensuel?.resume.map((l) => (
                <p key={l} className="mt-2 text-[17px] font-bold">
                  {l}
                </p>
              ))}
              {vue.virements.map((v) => (
                <Virement key={v.numero} v={v} ctx={contexte} />
              ))}
            </>
          )}
        </section>
      ) : null}

      <section className="mt-6" aria-labelledby="entreprises">
        <h2 id="entreprises" className="font-serif text-[22px] font-medium">
          {T.entreprisesTitre}
        </h2>
        {vue.entreprises.length === 0 ? (
          <p className="text-fg-soft mt-2 text-[16px]">{T.aucuneEntreprise}</p>
        ) : (
          <ul className="mt-2 grid gap-3">
            {vue.entreprises.map((e) => (
              <li key={e.cle} className="bg-paper border-border min-w-0 rounded-2xl border p-4">
                <h3 className="text-[18px] font-bold [overflow-wrap:anywhere]">{e.denomination}</h3>
                <p className="text-fg-soft text-[16px]">{T.presentee(date(e.presenteeLe))}</p>
                <p className="text-[16px]">
                  {e.valideeLe && e.etat !== "validee" ? `${T.validee(date(e.valideeLe))} · ` : ""}
                  {e.droitGarde
                    ? TEXTES_DECLARATION.droitGarde
                    : e.etat === "reservee"
                      ? texteEtatDeclaration(
                          e.etat,
                          e.jusquAu,
                          e.joursRestants,
                          date,
                          e.rendezVousPris,
                        )
                      : texteEtatSeul(e.etat, e.jusquAu, date, e.valideeLe)}
                </p>
                {e.commissions.length > 0 ? (
                  <ul>
                    {e.commissions.map((c) => (
                      <Ligne
                        key={c.cle}
                        c={c}
                        gele={gele || illisible}
                        auDix={!!vue.versementMensuel?.auDix}
                      />
                    ))}
                  </ul>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      {vue.horsEntreprise.length > 0 ? (
        <section className="mt-6" aria-labelledby="hors-entreprise">
          <h2 id="hors-entreprise" className="font-serif text-[22px] font-medium">
            {T.horsEntrepriseTitre}
          </h2>
          <ul className="mt-2 grid gap-2">
            {vue.horsEntreprise.map((c) => (
              <li key={c.cle} className="bg-paper border-border rounded-2xl border p-4 text-[16px]">
                {c.nature === "Parrainage" ? (
                  <p>
                    {T.parrainage(
                      c.numeroFacture ?? "",
                      c.montantCents !== null ? euros(c.montantCents) : null,
                      c.verseeLe ? `Réglée le ${date(c.verseeLe)}` : "Commission due",
                    )}
                  </p>
                ) : (
                  <ul>
                    <Ligne c={c} gele={gele || illisible} auDix={!!vue.versementMensuel?.auDix} />
                  </ul>
                )}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="mt-6" aria-labelledby="pieces">
        <h2 id="pieces" className="font-serif text-[22px] font-medium">
          {T.piecesTitre}
        </h2>
        {vue.pieces.length === 0 ? (
          <p className="text-fg-soft mt-2 text-[16px]">{T.aucuneFacture}</p>
        ) : (
          <ul className="mt-2 grid gap-1">
            {vue.pieces.map((p) => (
              <li key={p.numero} className="text-[16px]">
                <p>
                  {p.genre === "facture" ? T.factureDu(p.numero, date(p.le!)) : T.avoirDu(p.numero)}
                </p>
                {lienPiece(
                  contexte,
                  p.numero,
                  p.genre === "facture"
                    ? T.telechargerFacture(p.numero)
                    : T.telechargerAvoir(p.numero),
                )}
              </li>
            ))}
          </ul>
        )}
        {vue.tronque ? <p className="text-fg-soft mt-2 text-[16px]">{T.borne}</p> : null}
      </section>

      <SectionRelevesVue contexte={contexte} releves={releves} />

      <section className="mt-6" aria-labelledby="comment">
        <h2 id="comment" className="font-serif text-[22px] font-medium">
          {T.commentTitre}
        </h2>
        {(vue.versementMensuel?.auDix ? COMMENT_AU_DIX : T.comment).map((l) => (
          <p key={l} className="mt-1 text-[16px]">
            {l}
          </p>
        ))}
        {releves.length > 0 ? <p className="mt-1 text-[16px]">{T.relevesPhrase}</p> : null}
        {hrefGrille === null ? (
          <p className="mt-2 text-[16px]">
            <LienInerte texte={`${T.grille} →`} />
          </p>
        ) : (
          <a href={hrefGrille} className={`${LIEN} mt-2`}>
            {T.grille} →
          </a>
        )}
      </section>
    </>
  );

  // Console : toujours le cadre en lecture seule (la coquille simple porte un lien d'aide actif).
  return sousContrat || estConsole(contexte) ? (
    <EspaceCadre
      actif="commissions"
      base={contexte.base}
      id={dossier.id}
      {...(contexte.mode === "apporteur" ? { jeton: contexte.jeton } : {})}
      prenom={dossier.prenom}
      titre={T.titre}
      contexte={contexte}
    >
      {contenu}
    </EspaceCadre>
  ) : (
    <Coquille titre={T.titre}>{contenu}</Coquille>
  );
}
