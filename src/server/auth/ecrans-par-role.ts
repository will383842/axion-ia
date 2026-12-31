import "server-only";

/**
 * LE MENU LIT LA MÊME RÈGLE QUE LA PAGE.
 *
 * Chaque ligne associe des écrans de la console au PRÉDICAT que leur page appelle. Aucune liste de
 * rôles ici. Le menu et la palette ⌘K retirent ce que `ecransFermes()` rend ; la garde d'accès,
 * elle, reste dans chaque page. Un écart entre les deux fait rougir
 * `src/server/qualiopi/__tests__/ecrans-par-role.spec.ts`, qui appelle les pages une à une.
 */
import { peutVoirLesAppels } from "@/features/admin-calendly/acces";
import { peutVoirLesEchanges } from "@/features/dossier-client/roles-echanges";
import { buildAdminNav, ADMIN_LIENS_EPINGLES } from "@/lib/admin-nav";
import {
  estSuperAdmin,
  peutEcrire,
  peutLireLaSociete,
  peutOuvrirDossierCandidat,
  peutOuvrirLesAvis,
  peutOuvrirRubriqueApporteurs,
  peutVoirEnvoisAVerifier,
  peutVoirSecurite,
} from "@/server/auth/habilitations";

type Predicat = (role: string | null) => boolean;
type Regle = readonly [ecrans: RegExp, ouvert: Predicat];

/** Chemins relatifs à la console (`/avis`), la première règle qui correspond l'emporte. */
const reglesDe = (peutLireLesAlertes: Predicat): ReadonlyArray<Regle> => [
  [/^\/(rendez-vous|contacts\/appels|tunnels\/tour)(\/|\?|$)/, peutVoirLesAppels],
  [/^\/contacts\/candidatures(\/pilotage)?(\?|$)/, peutOuvrirDossierCandidat],
  // Fiches des collaborateurs et demandes laissées sur leurs pages (gardeLectureEchanges).
  [/^\/collaborateurs(\/|\?|$)/, peutVoirLesEchanges],
  // « Société » et ses rubriques ; « Fichiers » reste ouvert à tous.
  [/^\/societe(\/(?!fichiers)[a-z-]+)?(\?|$)/, peutLireLaSociete],
  [/^\/annonces(\/|\?|$)/, peutOuvrirRubriqueApporteurs],
  // Les écrans gardés en `apporteurs_*`. Jamais tout `/apporteurs/…` : Challenges et Pilotage sont
  // en consultation et restent proposés à tous.
  [/^\/apporteurs(\?|$)/, peutOuvrirRubriqueApporteurs],
  [
    /^\/(apporteurs\/(a-traiter|entreprises|commissions|releves|retours)|contacts\/commercial|tunnels\/apporteurs|qr-codes\/cartes-apporteurs)(\/|\?|$)/,
    peutOuvrirRubriqueApporteurs,
  ],
  [/^\/qualiopi\/formateurs\/missions(\?|$)/, peutOuvrirDossierCandidat],
  // Les écrans de création et de dépôt (`gardePage("ecriture")`).
  [
    /^\/(qualiopi\/vente\/new|documents-interventions\/import|image-bank\/upload)(\?|$)/,
    peutEcrire,
  ],
  [/^\/qualiopi\/a-traiter(\?|$)/, peutLireLesAlertes],
  [/^\/securite(\?|$)/, peutVoirSecurite],
  [/^\/contacts\/envois-a-verifier(\?|$)/, peutVoirEnvoisAVerifier],
  [/^\/avis\/(effacement|reglages)(\?|$)/, estSuperAdmin],
  [/^\/(avis|qr-codes\/avis)(\/|\?|$)/, peutOuvrirLesAvis],
];

/**
 * Adresses (`/fr/<préfixe>/…`) du menu que ce rôle ne peut pas ouvrir.
 *
 * `peutLireLesAlertes` est fourni par l'appelant : il vit dans le domaine Qualiopi, que ce module
 * n'importe pas (cloisonnement).
 */
export function ecransFermes(
  adminPrefix: string,
  role: string | null,
  peutLireLesAlertes: Predicat,
): ReadonlySet<string> {
  const regles = reglesDe(peutLireLesAlertes);
  const base = `/fr/${adminPrefix}`;
  const chemins = [
    ...buildAdminNav(adminPrefix, {
      formateursFreelance: true,
      dossiersEtContrats: true,
      entreesFormateurs: { aFaire: true, missions: true, honoraires: true },
      virementsAFaire: true,
      // Toutes les entrées V10 : une entrée éteinte par son interrupteur n'a rien à retirer.
      apporteursV10: { pilotage: true, retours: true, challenges: true },
    }).map((i) => i.href.slice(base.length)),
    ...Object.values(ADMIN_LIENS_EPINGLES),
  ];
  return new Set(
    chemins
      .filter((chemin) => {
        const regle = regles.find(([ecrans]) => ecrans.test(chemin));
        return regle !== undefined && !regle[1](role);
      })
      .map((chemin) => `${base}${chemin}`),
  );
}
