-- Bloques propios de la página del inicio (catálogo, lo más pedido, "Surte tu negocio", categorías).
-- Van en una migración aparte: Postgres no deja usar un valor nuevo del enum en la misma transacción.
ALTER TYPE "SectionType" ADD VALUE 'CATALOG';
ALTER TYPE "SectionType" ADD VALUE 'TOP_ORDERED';
ALTER TYPE "SectionType" ADD VALUE 'BULK_SHOWCASE';
ALTER TYPE "SectionType" ADD VALUE 'CATEGORIES';
