export type Config = {
  port: number;
  databaseUrl: string;
  partnerApiKey: string;
  gatewayDelayScale: number;
};

export function loadConfig(env: NodeJS.ProcessEnv): Config {
  const databaseUrl = env.DATABASE_URL;
  if (!databaseUrl) throw new Error('DATABASE_URL não configurada');

  const port = Number(env.PORT || 3000);
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('PORT inválida');

  const gatewayDelayScale = Number(env.GATEWAY_DELAY_SCALE || 1);
  if (!Number.isFinite(gatewayDelayScale) || gatewayDelayScale < 0) {
    throw new Error('GATEWAY_DELAY_SCALE inválida');
  }

  return {
    port,
    databaseUrl,
    partnerApiKey: env.PARTNER_API_KEY || 'catraca-parceiro-dev-key',
    gatewayDelayScale,
  };
}
