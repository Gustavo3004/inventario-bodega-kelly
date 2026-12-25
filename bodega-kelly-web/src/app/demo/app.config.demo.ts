import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideRouter, withHashLocation } from '@angular/router';
import { routes } from '../app.routes';
import { authInterceptor } from '../interceptors/auth.interceptor';
import { TiempoRealService } from '../services/tiempo-real.service';
import { TiempoRealDemo, apiDemoInterceptor } from './api-demo';
import { USUARIO_DEMO } from './datos-demo';

// La demo entra directo, con un usuario administrador de mentira.
try {
  localStorage.setItem('bk_jwt_token', 'demo');
  localStorage.setItem('bk_auth_usuario', JSON.stringify(USUARIO_DEMO));
} catch {
  // Sin almacenamiento, la demo pide iniciar sesión y acepta cualquier dato.
}

export const appConfigDemo: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withHashLocation()),
    provideHttpClient(withInterceptors([authInterceptor, apiDemoInterceptor])),
    { provide: TiempoRealService, useClass: TiempoRealDemo }
  ]
};
