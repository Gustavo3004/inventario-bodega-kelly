import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../services/auth.service';
import { SesionAvisoService } from '../services/sesion-aviso.service';

let mostrandoAvisoSesionExpirada = false;

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(AuthService);
  const sesionAviso = inject(SesionAvisoService);
  const router = inject(Router);

  const esLogin = req.url.includes('/api/auth/login');
  const esApiLocal = (() => {
    try {
      const urlDestino = new URL(req.url, window.location.origin);
      return urlDestino.hostname === window.location.hostname && req.url.includes('/api/');
    } catch {
      return req.url.startsWith('/api/');
    }
  })();
  const token = authService.obtenerToken();

  const peticionConAuth =
    token && !esLogin && esApiLocal && !req.headers.has('Authorization')
      ? req.clone({
          setHeaders: {
            Authorization: `Bearer ${token}`
          }
        })
      : req;

  return next(peticionConAuth).pipe(
    catchError((error: HttpErrorResponse) => {
      const sesionExpirada = !esLogin && (error.status === 401 || error.status === 403);

      if (sesionExpirada && !mostrandoAvisoSesionExpirada) {
        mostrandoAvisoSesionExpirada = true;

        authService.cerrarSesion(false);
        sesionAviso.mostrar('Sesión expirada, vuelva a iniciar sesión.', 'Sesión expirada');

        router.navigate(['/login'], { queryParams: { expired: '1' } }).finally(() => {
          setTimeout(() => {
            mostrandoAvisoSesionExpirada = false;
          }, 500);
        });
      }

      return throwError(() => error);
    })
  );
};