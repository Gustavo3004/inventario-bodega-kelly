const TUNEL_BACKEND_URL = 'https://ping-variety-randy-keeping.trycloudflare.com';

const esTunelCloudflare =
  typeof window !== 'undefined' &&
  window.location.hostname.endsWith('.trycloudflare.com');

export const environment = {
  production: false,
  apiUrl: esTunelCloudflare
    ? TUNEL_BACKEND_URL
    : `http://${window.location.hostname}:8080`
};