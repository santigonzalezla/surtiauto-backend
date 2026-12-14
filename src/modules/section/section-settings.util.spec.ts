import {isSafeHref, sanitizeSectionSettings} from './section-settings.util.js';

describe('ajustes de una sección', () =>
{
    it('solo acepta enlaces a la tienda o al chat de ventas', () =>
    {
        expect(isSafeHref('/catalogo?volumen=1')).toBe(true);
        expect(isSafeHref('whatsapp')).toBe(true);
        expect(isSafeHref('//otro-sitio.com')).toBe(false);
        expect(isSafeHref('javascript:alert(1)')).toBe(false);
    });

    it('limpia textos y listas y descarta lo que no reconoce', () =>
    {
        expect(sanitizeSectionSettings({
            badge:    '<b>20 – 31 dic</b>',
            sizes:    ['205/55 R16', '', 7],
            link:     {label: 'Ver todo', href: '/catalogo'},
            nested:   {deep: {value: 1}},
            imageUrl: 'http://inseguro.com/foto.jpg',
        })).toEqual({badge: '20 – 31 dic', sizes: ['205/55 R16'], link: {label: 'Ver todo', href: '/catalogo'}});
    });
});
