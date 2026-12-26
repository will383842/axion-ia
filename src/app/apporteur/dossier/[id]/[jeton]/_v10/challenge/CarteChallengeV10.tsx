// La carte d'UN challenge (lots 5-E5 et 5-E6) : la règle publiée, puis ce qui est déjà arrivé à cet apporteur.
// Chaque montant est un total « en tout » lu tel quel : rien n'est additionné, promis ni déduit ici. Une marche
// non atteinte reste neutre, quelle que soit sa distance. « Prime enregistrée » : seulement quand la prime existe.
import { phrasesDeLEncart } from "@/features/apporteurs-reseau/challenge-encart";
import {
  jourEnLettres,
  montantEnLettres,
  periodeEnLettres,
} from "@/features/apporteurs-reseau/challenge-regles";

import { LienInerte } from "../../_vues/LienInerte";
import { lienDocument, type ContexteEspace } from "../../_vues/contexte";
import { Carte } from "../blocs/Carte";
import { premierDuMois, TEXTES_CHALLENGE_V10 as T } from "../textes-v10/challenge";
import type { MarcheAvancement } from "./avancement";
import type { ChallengeVu } from "./lecture";
import { RelevePersonnel } from "./RelevePersonnel";

const LIEN =
  "text-terracotta-deep focus-visible:outline-terracotta inline-flex min-h-[48px] items-center gap-2 text-[18px] font-bold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid";

const enJour = (j: string) => jourEnLettres(j, true);

function datePrime(m: MarcheAvancement): string | null {
  if (m.etat === "versee") return m.verseeLe ? T.versee(enJour(m.verseeLe)) : null;
  return m.verseeAuPlusTardLe ? T.aVerser(enJour(m.verseeAuPlusTardLe)) : null;
}

export function CarteChallengeV10({ c, contexte }: { c: ChallengeVu; contexte: ContexteEspace }) {
  const { vue, paliers, avancement, acceptation } = c;
  const titre = `titre-challenge-${vue.id}`;
  const href = lienDocument(contexte, `/challenge/reglement/${vue.id}`);
  const moment = c.arreteLe
    ? T.arrete(enJour(c.arreteLe))
    : c.moment === "fini"
      ? T.fini(enJour(vue.finLe))
      : c.moment === "a_venir"
        ? T.aVenir
        : T.enCours;
  const aAccepter = acceptation.demandee && acceptation.accepteLe === null;
  const lien = (texte: string) =>
    href ? (
      <a href={href} className={LIEN}>
        {texte} →
      </a>
    ) : (
      <p className="py-2 text-[18px] font-bold">
        <LienInerte texte={texte} />
      </p>
    );
  return (
    <Carte>
      <section aria-labelledby={titre} data-challenge={vue.id}>
        <p className="text-fg-soft text-[18px]">{moment}</p>
        <h3 id={titre} className="text-fg text-[22px] leading-tight font-extrabold">
          {vue.titre}
        </h3>
        {paliers ? (
          <>
            <p className="text-fg-soft mt-2 text-[18px]">
              {T.periode(periodeEnLettres(vue.debutLe, vue.finLe))}
            </p>
            <ol className="mt-3 grid gap-2">
              {paliers.map((p) => {
                const atteinte = avancement?.marches.find((m) => m.rang === p.marche) ?? null;
                const date = atteinte ? datePrime(atteinte) : null;
                return (
                  <li
                    key={p.marche}
                    data-marche={atteinte ? atteinte.etat : "neutre"}
                    className={`rounded-xl border p-3 text-[18px] ${atteinte ? "border-success text-fg border-2" : "border-border text-fg-soft"}`}
                  >
                    <span>{T.palier(p.seuil, montantEnLettres(p.montantHtCents))}</span>
                    {atteinte ? (
                      <span className="block font-bold">
                        ✓ {T.primeEnregistree}
                        {date ? <span className="block font-normal">{date}</span> : null}
                      </span>
                    ) : null}
                  </li>
                );
              })}
            </ol>
          </>
        ) : (
          <p className="text-fg mt-2 text-[18px] leading-relaxed">
            {premierDuMois(phrasesDeLEncart(vue).principale)}
          </p>
        )}
        {avancement && avancement.totalHtCents !== null ? (
          <p className="text-fg mt-3 text-[18px] font-bold">
            {T.total(montantEnLettres(avancement.totalHtCents))}
          </p>
        ) : null}
        {avancement?.primeRefusee ? (
          <p className="text-fg mt-3 text-[18px] font-bold">
            {T.refusee}
            {avancement.primeRefusee.motif ? ` : ${avancement.primeRefusee.motif}` : null}
          </p>
        ) : null}
        {avancement && c.moment !== "a_venir" ? (
          <>
            <RelevePersonnel
              journees={avancement.journees}
              debutLe={vue.debutLe}
              finLe={vue.finLe}
            />
            {avancement.majLe ? (
              <p className="text-fg-soft mt-2 text-[18px]">{T.maj(enJour(avancement.majLe))}</p>
            ) : null}
          </>
        ) : null}
        {acceptation.demandee && acceptation.accepteLe ? (
          <p className="text-fg-soft mt-3 text-[18px]">
            {T.accepte(
              acceptation.accepteLe.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" }),
            )}
          </p>
        ) : null}
        {aAccepter ? <p className="text-fg mt-3 text-[18px]">{T.accordDemande}</p> : null}
        <div className="mt-2">{lien(aAccepter ? T.accepter : T.lireReglement)}</div>
      </section>
    </Carte>
  );
}
