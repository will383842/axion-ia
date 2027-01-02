// L'annonce du challenge du MOIS SUIVANT (dès le 20) et le lien vers les règlements passés, comme sur l'accueil
// actuel : la règle publiée seulement, ni barre, ni compte à rebours, ni classement. SERVEUR, aucune donnée
// d'apporteur. Interrupteur des challenges éteint : rien. Vue administrateur : mêmes textes, liens inertes.
import type { VueEncartChallenge } from "@/features/apporteurs-reseau/challenge-donnees";
import { phrasesDeLEncart } from "@/features/apporteurs-reseau/challenge-encart";
import { challengesEspaceActifs } from "@/features/apporteurs-reseau/interrupteur-challenges-espace";

import { LienInerte } from "../../_vues/LienInerte";
import { lienDocument, type ContexteEspace } from "../../_vues/contexte";
import { TEXTES_ACCUEIL_V10 as T } from "../textes-v10/accueil";
import { TEXTES_CHALLENGE_V10 as C } from "../textes-v10/challenge";

const LIEN =
  "text-terracotta-deep focus-visible:outline-terracotta inline-flex min-h-[48px] items-center gap-2 text-[18px] font-bold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid";

function Lien({ href, texte }: { href: string | null; texte: string }) {
  return href ? (
    <a href={href} className={`${LIEN} mt-2`}>
      {texte} →
    </a>
  ) : (
    <p className="mt-2 py-2 text-[18px] font-bold">
      <LienInerte texte={texte} />
    </p>
  );
}

export function AnnonceEtReglements({
  annonce,
  contexte,
}: {
  annonce: VueEncartChallenge | null;
  contexte: ContexteEspace;
}) {
  if (!challengesEspaceActifs()) return null;
  // La première annonce, puis les réservés qui suivent : chacun avec SA date.
  const annonces = annonce ? [annonce, ...(annonce.suivants ?? []).filter((v) => v.reserve)] : [];
  return (
    <>
      {annonces.map((a) => {
        const p = phrasesDeLEncart(a);
        return (
          <section key={a.id} className="mt-3.5" data-annonce-challenge="">
            <div className="sb-bloc" data-fond="jaune">
              <h2 className="font-extrabold">{T.aVenir(a.titre)}</h2>
              <p className="leading-relaxed">{p.principale}</p>
              <p className="leading-relaxed">
                {a.acceptationRequise ? `${C.rassuranceAccord} ${C.accordDemande}` : p.rassurance}
              </p>
              <Lien
                href={lienDocument(contexte, `/challenge/reglement/${a.id}`)}
                texte={T.lireReglement}
              />
            </div>
          </section>
        );
      })}
      <div className="mt-4">
        <Lien href={lienDocument(contexte, "/challenge/reglements")} texte={T.reglementsPasses} />
      </div>
    </>
  );
}
