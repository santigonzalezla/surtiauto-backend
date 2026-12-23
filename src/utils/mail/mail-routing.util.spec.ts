import {escapeHtml, routeMail} from './mail-routing.util.js';

describe('mail-routing.util', () =>
{
    it('sin redirección va al destinatario real', () =>
    {
        expect(routeMail('ana@surtiauto.co', 'Tu acceso', '')).toEqual({to: 'ana@surtiauto.co', subject: 'Tu acceso'});
    });

    it('con redirección va al buzón de pruebas y el asunto dice para quién era', () =>
    {
        expect(routeMail('ana@surtiauto.co', 'Tu acceso', 'pruebas@correo.co')).toEqual({to: 'pruebas@correo.co', subject: '[para ana@surtiauto.co] Tu acceso'});
    });

    it('escapa el HTML de los nombres', () =>
    {
        expect(escapeHtml('<b>Ana</b> & "Co"')).toBe('&lt;b&gt;Ana&lt;/b&gt; &amp; &quot;Co&quot;');
    });
});
