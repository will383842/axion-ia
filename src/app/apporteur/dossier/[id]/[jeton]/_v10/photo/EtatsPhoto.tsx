import { MESSAGE_ACTE_EMPRUNT } from "@/features/apporteurs-reseau/emprunt/message-signature";
import { PHOTO_ACTUELLE_RESTE, texteRefus } from "@/server/equipe/photo-auto/textes";
import type { EtatPhotoEspace, MotifRefusAuto } from "@/server/equipe/photo-auto/etats";

import { Carte } from "../blocs/Carte";
import { TEXTES_PHOTO_V10 as T, TITRE_ETAT } from "../textes-v10/photo";
import type { Note } from "../../_communs/resultat-photo";

/** Message de chacun des 9 états (E-20). Aucun ne parle de validation par une personne : l'examen est automatique. */
export function messageEtat(e: {
  etat: EtatPhotoEspace;
  motif: MotifRefusAuto | null;
  note: Note | null;
  pagePubliee: boolean;
  /** Faux : la personne n'a aucune photo, aucune phrase ne parle d'une « photo actuelle ». */
  aPhoto?: boolean;
}): string {
  const avecReste = (t: string) => (e.aPhoto === false ? t : `${t} ${T.resteEnPlace}`);
  if (e.note === "retour") return T.retourFait;
  if (e.note === "trop_lourde") return T.tropLourde;
  if (e.note === "aucune_precedente") return T.aucunePrecedente;
  if (e.note === "sans_fiche") return T.sansFiche;
  if (e.note === "emprunt") return MESSAGE_ACTE_EMPRUNT;
  switch (e.etat) {
    case "sans_photo":
      return T.sansPhoto;
    case "photo_en_place":
      return T.intro;
    case "verification_en_cours":
      return avecReste(T.verification);
    case "mise_a_jour_partout":
      return e.pagePubliee ? T.partoutAvecPage : T.partoutSansPage;
    case "a_refaire":
      if (!e.motif) return avecReste(T.refusGenerique);
      // Le texte du motif (partagé) finit par la phrase « reste en place » : retirée sans photo.
      return e.aPhoto === false
        ? texteRefus(e.motif).replace(` ${PHOTO_ACTUELLE_RESTE}`, "")
        : texteRefus(e.motif);
    case "limite_du_jour":
      return T.limite;
    case "verification_indisponible":
      return avecReste(T.reessayerPlusTard);
    case "retiree_par_moi":
      return T.retraitFait;
    case "retiree_par_axion":
      return T.retireeParAxion;
  }
}

/** Pastille + mot : jamais la couleur seule. */
export function CarteEtat({
  etat,
  motif,
  note,
  pagePubliee,
  aPhoto = true,
  changementOuvert = true,
}: {
  etat: EtatPhotoEspace;
  motif: MotifRefusAuto | null;
  note: Note | null;
  pagePubliee: boolean;
  aPhoto?: boolean;
  changementOuvert?: boolean;
}) {
  // Changement fermé : un retour d'envoi resté dans l'adresse ne propose rien d'impossible.
  const message =
    !changementOuvert && etat === "retiree_par_axion"
      ? T.retireeParAxionFerme
      : messageEtat({
          etat,
          motif,
          note: changementOuvert ? note : null,
          pagePubliee,
          aPhoto,
        });
  const alerte =
    etat === "a_refaire" || etat === "limite_du_jour" || etat === "verification_indisponible";
  return (
    <Carte>
      <p
        role={alerte ? "alert" : "status"}
        className="text-fg text-[20px] font-extrabold"
        data-etat={etat}
      >
        {TITRE_ETAT[etat]}
      </p>
      <p className="text-fg mt-2 text-[18px]">{message}</p>
      {etat === "verification_en_cours" ? (
        <a
          href="photo"
          className="text-terracotta-deep mt-3 inline-flex min-h-[48px] items-center text-[18px] font-bold underline underline-offset-4"
        >
          {T.actualiser}
        </a>
      ) : null}
      {etat === "mise_a_jour_partout" ? (
        <ul className="text-fg mt-3 flex flex-col gap-1 text-[18px]">
          <li>{T.endroits.espace}</li>
          {pagePubliee ? <li>{T.endroits.page_publique}</li> : null}
          <li>{T.endroits.images_reseaux}</li>
        </ul>
      ) : null}
    </Carte>
  );
}
