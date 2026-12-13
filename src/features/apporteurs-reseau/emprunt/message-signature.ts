/**
 * « VOIR EN TANT QUE » — décision de Will (N1, 2026-12-11) : sur un apporteur RÉEL, signer le
 * contrat et répondre à un avenant (accepter OU décliner) sont INTERDITS en emprunt, même après
 * « Agir comme lui » : la preuve de signature engage l'apporteur et porterait l'IP et le navigateur
 * de l'administrateur. Garde : `signatureInterditeEnEmprunt` (`verification.ts`).
 *
 * Module PUR, sans import : lu par les règles de l'avenant « page » (module sans import serveur).
 */
export const MESSAGE_SIGNATURE_EMPRUNT =
  "Signature impossible en « voir en tant que » : signer le contrat ou répondre à un avenant engage l'apporteur lui-même. Il doit le faire depuis son propre lien. Rien n'a été enregistré.";

/** Autres actes réservés à l'apporteur (IBAN, compte bancaire, consentement, retrait de sa page…). */
export const MESSAGE_ACTE_EMPRUNT = "Cette action doit être faite par l'apporteur lui-même.";
