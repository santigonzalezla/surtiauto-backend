import {Transform} from 'class-transformer';
import sanitizeHtml from 'sanitize-html';

// ─── SANITIZACIÓN DE ENTRADAS ──────────────────────────────────────────────────
// Todo string de un DTO lleva @PlainText() o @RichText(). React ya escapa al pintar;
// esto evita guardar HTML o scripts en la base de datos desde el origen.

export const trimText = (value: unknown): unknown =>
    (typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : value);

// Igual que trimText pero conserva los saltos de línea (plantillas de mensajes): limpia cada renglón
// y deja como máximo un renglón vacío seguido
export const trimMultilineText = (value: unknown): unknown =>
    (typeof value === 'string'
        ? value.split(/\r?\n/).map(textLine => textLine.trim().replace(/[^\S\n]+/g, ' ')).join('\n').replace(/\n{3,}/g, '\n\n').trim()
        : value);

// sanitize-html devuelve HTML escapado ("Frenos &amp; más"). Lo guardado es texto plano que React escapa al pintar,
// así que se deshace el escape (una sola vez, &amp; al final) para no mostrar "&amp;" en la tienda ni en WhatsApp.
const ESCAPED_CHARACTERS: [string, string][] = [['&lt;', '<'], ['&gt;', '>'], ['&quot;', '"'], ['&#39;', "'"], ['&#x27;', "'"], ['&amp;', '&']];
const unescapeHtml = (text: string): string =>
    ESCAPED_CHARACTERS.reduce((unescapedText, [entity, character]) => unescapedText.replaceAll(entity, character), text);

const MAX_STRIP_PASSES = 3;

// Quita toda etiqueta (y el contenido de <script>/<style>) y devuelve texto plano. Se repite hasta que el texto
// no cambia: "&lt;script&gt;" escrito a mano se vuelve etiqueta al deshacer el escape y la siguiente pasada la quita.
export const stripHtml = (value: unknown): unknown =>
{
    if (typeof value !== 'string') return value;
    let plainText = value;
    for (let pass = 0; pass < MAX_STRIP_PASSES; pass += 1)
    {
        const strippedText = unescapeHtml(sanitizeHtml(plainText, {allowedTags: [], allowedAttributes: {}}));
        if (strippedText === plainText) break;
        plainText = strippedText;
    }
    return plainText.trim();
};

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
export const PlainText = () => Transform(({value}) => trimText(stripHtml(value)));   // espacios al final: quitar una etiqueta puede dejar dos seguidos
export const RichText  = () => Transform(({value}) => sanitizeRichText(value));
