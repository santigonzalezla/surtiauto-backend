import type {Response} from 'supertest';

// El rate limit cuenta por IP real (X-Forwarded-For con trust proxy). Cada login usa una IP distinta
// para que un test no consuma el cupo de otro; los tests del throttler fijan la suya a propósito.
let clientIpCounter = 0;
export const nextClientIp = (): string =>
{
    clientIpCounter += 1;
    return `10.${Math.floor(clientIpCounter / 65_536) % 256}.${Math.floor(clientIpCounter / 256) % 256}.${clientIpCounter % 256}`;
};

export const ALLOWED_ORIGIN = 'http://localhost:3000';

// Todo error de la API tiene la misma forma: status, código del catálogo y mensaje en español, sin stack
export function expectApiError(response: Response, expectedStatus: number, expectedCode: string): void
{
    expect({status: response.status, code: response.body.code}).toEqual({status: expectedStatus, code: expectedCode});
    expect(response.body).toMatchObject({statusCode: expectedStatus, message: expect.any(String), timestamp: expect.any(String), path: expect.stringMatching(/^\/api\//)});
    expect(response.body).not.toHaveProperty('stack');
}

// Valor único por corrida para SKU, nombres y correos (la base se comparte entre archivos)
let uniqueCounter = 0;
export const uniqueSuffix = (): string =>
{
    uniqueCounter += 1;
    return `${Date.now().toString(36)}${uniqueCounter}`.toUpperCase();
};
