const TUNEL_BACKEND_URL = 'https://bodegakelly.gustavosystem.com';

const esDominioPersonal =
  typeof window !== 'undefined' &&
  window.location.hostname.endsWith('.gustavosystem.com');

const esTunelCloudflare =
  typeof window !== 'undefined' &&
  (window.location.hostname.endsWith('.trycloudflare.com') || esDominioPersonal);

export const environment = {
  production: esDominioPersonal,
  apiUrl: esTunelCloudflare
    ? TUNEL_BACKEND_URL
    : typeof window !== 'undefined'
      ? `http://${window.location.hostname}:8080`
      : 'http://localhost:8080'
};