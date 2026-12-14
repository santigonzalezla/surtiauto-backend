-- Crea una vez cada bloque propio de la página y deja todas las secciones en el orden en que
-- el inicio las mostraba hasta ahora (antes el orden lo fijaba el tipo; ahora lo fija el admin).
INSERT INTO "SECTION" ("UID_SECTION", "STR_TYPE_SECTION", "STR_TITLE_SECTION", "NUM_SORT_ORDER_SECTION", "BOOL_IS_ACTIVE_SECTION", "DTM_CREATED_AT", "DTM_UPDATED_AT")
SELECT gen_random_uuid(), builtin."type"::"SectionType", builtin."title", 0, TRUE, NOW(), NOW()
FROM (VALUES
    ('CATALOG',       'Catálogo'),
    ('TOP_ORDERED',   'Más pedidos'),
    ('BULK_SHOWCASE', 'Surte tu negocio'),
    ('CATEGORIES',    'Categorías y ayuda')
) AS builtin("type", "title")
WHERE NOT EXISTS (
    SELECT 1 FROM "SECTION" existing
    WHERE existing."STR_TYPE_SECTION" = builtin."type"::"SectionType" AND existing."DTM_DELETED_AT_SECTION" IS NULL
);

WITH ranked AS (
    SELECT "UID_SECTION", ROW_NUMBER() OVER (
        ORDER BY CASE "STR_TYPE_SECTION"
            WHEN 'PRODUCT_RAIL'  THEN 0
            WHEN 'FLASH_SALE'    THEN 1
            WHEN 'VOLUME_DEAL'   THEN 2
            WHEN 'LAST_UNITS'    THEN 3
            WHEN 'CATALOG'       THEN 4
            WHEN 'TOP_ORDERED'   THEN 5
            WHEN 'KIT'           THEN 6
            WHEN 'BULK_SHOWCASE' THEN 7
            WHEN 'SHOP_BY_SIZE'  THEN 8
            WHEN 'BANNER'        THEN 9
            ELSE 10
        END, "NUM_SORT_ORDER_SECTION", "DTM_CREATED_AT"
    ) - 1 AS "position"
    FROM "SECTION"
    WHERE "DTM_DELETED_AT_SECTION" IS NULL
)
UPDATE "SECTION" section
SET "NUM_SORT_ORDER_SECTION" = ranked."position"
FROM ranked
WHERE section."UID_SECTION" = ranked."UID_SECTION";
