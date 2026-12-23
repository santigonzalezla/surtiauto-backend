import {stripHtml, trimMultilineText, trimText} from './sanitize.util.js';

describe('sanitize.util', () =>
{
    it('quita etiquetas y scripts pero deja el texto plano tal cual, sin entidades', () =>
    {
        expect(stripHtml('Frenos & más <b>Bosch</b>')).toBe('Frenos & más Bosch');
        expect(stripHtml('Rin 15" para 5 < 6 > 4')).toBe('Rin 15" para 5 < 6 > 4');
        expect(stripHtml('Aceite<script>alert(1)</script> 20W-50')).toBe('Aceite 20W-50');
        // Una etiqueta escrita como entidad tampoco llega a la base
        expect(stripHtml('Filtro &lt;script&gt;alert(1)&lt;/script&gt; aire')).toBe('Filtro  aire');
    });

    it('trimText deja todo en un renglón; trimMultilineText conserva los saltos', () =>
    {
        expect(trimText('  Hola\n\n  mundo  ')).toBe('Hola mundo');
        expect(trimMultilineText('  Pedido {pedido}  \r\n{items}\n\n\n\n   Total:   {total}  ')).toBe('Pedido {pedido}\n{items}\n\nTotal: {total}');
    });
});
