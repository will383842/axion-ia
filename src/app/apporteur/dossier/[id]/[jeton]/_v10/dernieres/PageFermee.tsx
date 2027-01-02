// Lien personnel BON, page fermée : on le dit, on garde le menu, on ramène à l'accueil (G3 de la grande
// vérification). ⛔ Rien de ceci ne sort sans un jeton vérifié : lien faux, expiré ou espace fermé gardent le
// 404 neutre, mot pour mot. Nouvel espace éteint : le 404 d'avant, aussi. Serveur.
import { notFound } from "next/navigation";

import { espaceV10Pour } from "@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10";
import { lireDossierParLien, type DossierVue } from "@/features/apporteurs-reseau/donnees";
import { etatDeLaPage } from "@/features/apporteurs-reseau/signature-regles";

import { EspaceCadre } from "../../EspaceCadre";
import { EcranAcces } from "../acces/EcranAcces";
import { BoutonPrincipal } from "../blocs/BoutonPrincipal";
import type { Onglet } from "../../textes-espace";
import { TEXTES_ACCES } from "../../_communs/textes-acces";

type Dossier = Pick<DossierVue, "id" | "statut" | "restreint" | "prenom" | "signeParSocieteAt">;

const T = TEXTES_ACCES.pageFermee;

/** À la place d'un `notFound()`, une fois le dossier lu par son lien. `rubrique` : l'entrée de menu allumée. */
export function pageFermee(
  jeton: string,
  dossier: Dossier | null | undefined,
  rubrique: Onglet,
): React.JSX.Element {
  if (!dossier || !espaceV10Pour(dossier.id)) notFound();
  const etat = etatDeLaPage(dossier.statut);
  // Espace fermé : le même 404 qu'un lien faux.
  if (!dossier.restreint && etat === "neutre") notFound();
  const accueil = `/apporteur/dossier/${dossier.id}/${encodeURIComponent(jeton)}`;
  // Accès limité ou contrat pas encore signé : l'espace n'a pas de menu.
  if (dossier.restreint || etat !== "signe") {
    return (
      <EcranAcces titre={T.titre} phrase={T.phrase}>
        <BoutonPrincipal href={accueil} variante="safran">
          {T.accueil}
        </BoutonPrincipal>
      </EcranAcces>
    );
  }
  return (
    <EspaceCadre
      actif={rubrique}
      base={accueil}
      id={dossier.id}
      jeton={jeton}
      prenom={dossier.prenom}
      signeLe={dossier.signeParSocieteAt}
      titre={T.titre}
    >
      <p className="mt-4 text-[18px] leading-relaxed">{T.phrase}</p>
      <div className="mt-6">
        <BoutonPrincipal href={accueil}>{T.accueil}</BoutonPrincipal>
      </div>
    </EspaceCadre>
  );
}

/** La même page quand rien n'a encore été lu (rubrique éteinte) : un lien expiré reste un 404. */
export async function pageFermeeParLien(
  id: string,
  jeton: string,
  rubrique: Onglet,
): Promise<React.JSX.Element> {
  if (!espaceV10Pour(id.toLowerCase())) notFound();
  const dossier = await lireDossierParLien(id, jeton).catch(() => null);
  return pageFermee(jeton, dossier, rubrique);
}
