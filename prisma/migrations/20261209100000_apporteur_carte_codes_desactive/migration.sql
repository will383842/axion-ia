-- Cartes de visite : désactivation d'un QR depuis la console. ADDITIVE : une colonne nullable, sans défaut.
ALTER TABLE "apporteur_carte_codes" ADD COLUMN IF NOT EXISTS "desactive_le" TIMESTAMPTZ(3);
