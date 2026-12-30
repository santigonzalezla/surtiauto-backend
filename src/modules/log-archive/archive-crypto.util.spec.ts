import {randomBytes} from 'node:crypto';
import {gunzipSync, gzipSync} from 'node:zlib';
import {decryptArchive, encryptArchive} from './archive-crypto.util.js';

const archiveKey = randomBytes(32).toString('hex');

describe('archive-crypto.util', () =>
{
    it('cifra y descifra el mismo contenido', () =>
    {
        const plainBody     = gzipSync('{"id":"a","ipPrefix":"181.50.12.0"}\n');
        const encryptedBody = encryptArchive(plainBody, archiveKey);

        expect(encryptedBody.includes(plainBody)).toBe(false);
        expect(gunzipSync(decryptArchive(encryptedBody, archiveKey)).toString()).toContain('181.50.12.0');
    });

    it('usa un iv distinto en cada archivo', () =>
    {
        const plainBody = Buffer.from('mismo contenido');
        expect(encryptArchive(plainBody, archiveKey).equals(encryptArchive(plainBody, archiveKey))).toBe(false);
    });

    it('rechaza otra llave', () =>
    {
        const encryptedBody = encryptArchive(Buffer.from('dato'), archiveKey);
        expect(() => decryptArchive(encryptedBody, randomBytes(32).toString('hex'))).toThrow();
    });

    it('detecta un archivo alterado', () =>
    {
        const encryptedBody = encryptArchive(Buffer.from('dato sensible'), archiveKey);
        encryptedBody[encryptedBody.length - 1] ^= 0xff;
        expect(() => decryptArchive(encryptedBody, archiveKey)).toThrow();
    });

    it('rechaza una llave que no mide 32 bytes', () =>
    {
        expect(() => encryptArchive(Buffer.from('dato'), 'abc')).toThrow('LOG_ARCHIVE_KEY');
    });
});
