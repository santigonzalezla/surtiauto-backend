// Minimización de datos (Ley 1581): se guarda solo el prefijo de red, no la IP completa.
// IPv4 → 181.52.10.0 · IPv6 → primeros 3 bloques (/48)
export const toIpPrefix = (clientIp: string | undefined): string | null =>
{
    if (!clientIp) return null;
    const cleanIp = clientIp.replace(/^::ffff:/, '');

    if (cleanIp.includes('.')) return `${cleanIp.split('.').slice(0, 3).join('.')}.0`;
    if (cleanIp.includes(':')) return `${cleanIp.split(':').slice(0, 3).join(':')}::`;
    return null;
};
