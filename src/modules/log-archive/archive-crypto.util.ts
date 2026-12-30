import {createCipheriv, createDecipheriv, randomBytes} from 'node:crypto';

// AES-256-GCM: cifra y además detecta si el archivo se alteró (auth tag).
// Formato: SAE1 (4 bytes) | iv (12) | auth tag (16) | contenido cifrado
const FORMAT_HEADER = Buffer.from('SAE1');
const IV_LENGTH     = 12;
const TAG_LENGTH    = 16;
const ALGORITHM     = 'aes-256-gcm';

const toKeyBuffer = (hexKey: string): Buffer =>
{
    const keyBuffer = Buffer.from(hexKey, 'hex');
    if (keyBuffer.length !== 32) throw new Error('LOG_ARCHIVE_KEY debe tener 32 bytes en hex (64 caracteres)');
    return keyBuffer;
};

export const encryptArchive = (plainBody: Buffer, hexKey: string): Buffer =>
{
    const initializationVector = randomBytes(IV_LENGTH);
    const cipher               = createCipheriv(ALGORITHM, toKeyBuffer(hexKey), initializationVector);
    const encryptedBody        = Buffer.concat([cipher.update(plainBody), cipher.final()]);

    return Buffer.concat([FORMAT_HEADER, initializationVector, cipher.getAuthTag(), encryptedBody]);
};

// Para leer un archivo descargado de R2 (script logs:fetch). Falla si la llave no es la correcta o si el archivo cambió.
export const decryptArchive = (archiveBody: Buffer, hexKey: string): Buffer =>
{
    if (!archiveBody.subarray(0, FORMAT_HEADER.length).equals(FORMAT_HEADER)) throw new Error('El archivo no tiene el formato SAE1');

    const ivStart              = FORMAT_HEADER.length;
    const tagStart             = ivStart + IV_LENGTH;
    const bodyStart            = tagStart + TAG_LENGTH;
    const decipher             = createDecipheriv(ALGORITHM, toKeyBuffer(hexKey), archiveBody.subarray(ivStart, tagStart));

    decipher.setAuthTag(archiveBody.subarray(tagStart, bodyStart));
    return Buffer.concat([decipher.update(archiveBody.subarray(bodyStart)), decipher.final()]);
};
