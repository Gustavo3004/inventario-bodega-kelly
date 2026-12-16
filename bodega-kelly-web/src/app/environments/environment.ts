const TUNEL_BACKEND_URL = 'https://bodegakelly.gustavosystem.com';
const LAN_HOST_IP = '192.168.1.111';
const BACKEND_PORT = '8080';

const hostname = typeof window !== 'undefined' ? window.location.hostname : '';

const esDominioPersonal = hostname.endsWith('.gustavosystem.com');
const esTunelCloudflare = hostname.endsWith('.trycloudflare.com') || esDominioPersonal;
const esRedLocal =
  hostname === 'localhost' ||
  hostname === '127.0.0.1' ||
  hostname === LAN_HOST_IP ||
  /^192\.168\.\d+\.\d+$/.test(hostname) ||
  /^10\.\d+\.\d+\.\d+$/.test(hostname);

export const environment = {
  production: esDominioPersonal,
  apiUrl: esTunelCloudflare
    ? TUNEL_BACKEND_URL
    : esRedLocal
      ? `http://${hostname}:${BACKEND_PORT}`
      : `http://${LAN_HOST_IP}:${BACKEND_PORT}`
};