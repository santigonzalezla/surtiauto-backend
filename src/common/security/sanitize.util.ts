import {Transform} from 'class-transformer';
import sanitizeHtml from 'sanitize-html';

// ─── SANITIZACIÓN DE ENTRADAS ──────────────────────────────────────────────────
// Todo string de un DTO lleva @PlainText() o @RichText(). React ya escapa al pintar;
// esto evita guardar HTML o scripts en la base de datos desde el origen.

export const trimText = (value: unknown): unknown =>
    (typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : value);

export const stripHtml = (value: unknown): unknown =>
    (typeof value === 'string' ? sanitizeHtml(value, {allowedTags: [], allowedAttributes: {}}).trim() : value);

// Formato básico para descripciones del admin. Los enlaces salen con rel seguro.
const RICH_TEXT_OPTIONS: sanitizeHtml.IOptions = {
    allowedTags:       ['p', 'br', 'strong', 'em', 'ul', 'ol', 'li', 'h3', 'h4', 'a'],
    allowedAttributes: {a: ['href', 'rel', 'target']},
    allowedSchemes:    ['https', 'mailto'],
    transformTags:     {a: sanitizeHtml.simpleTransform('a', {rel: 'noopener noreferrer nofollow'})},
};

export const sanitizeRichText = (value: unknown): unknown =>
    (typeof value === 'string' ? sanitizeHtml(value, RICH_TEXT_OPTIONS).trim() : value);

// Decoradores para no repetir @Transform en cada DTO
export const PlainText = () => Transform(({value}) => stripHtml(trimText(value)));
export const RichText  = () => Transform(({value}) => sanitizeRichText(value));
