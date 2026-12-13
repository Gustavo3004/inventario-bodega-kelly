import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../services/auth.service';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(AuthService);
  const router = inject(Router);
  const esLogin = req.url.includes('/api/auth/login');
  const esApiLocal = req.url.includes(':8080/api/') || req.url.includes('/api/');
  const token = authService.obtenerToken();

  const peticionConAuth =
    token && !esLogin && esApiLocal
      ? req.clone({
          setHeaders: {
            Authorization: `Bearer ${token}`
          }
        })
      : req;

  return next(peticionConAuth).pipe(
    catchError((error: HttpErrorResponse) => {
      if (!esLogin && error.status === 401) {
        authService.cerrarSesion(true);
        router.navigate(['/login'], { queryParams: { expired: '1' } });
      }
      return throwError(() => error);
    })
  );
};