import { Routes } from '@angular/router';
import { authGuard } from './guards/auth.guard';
import { adminGuard } from './guards/admin.guard';
import { guestGuard } from './guards/guest.guard';
import { Login } from './pages/login/login';
import { Inicio } from './pages/inicio/inicio';
import { Vender } from './pages/vender/vender';

export const routes: Routes = [
  { path: '', redirectTo: 'inicio', pathMatch: 'full' },
  {
    path: 'login',
    component: Login,
    canActivate: [guestGuard]
  },
  {
    path: 'inicio',
    component: Inicio,
    canActivate: [authGuard]
  },
  {
    path: 'inventario',
    loadComponent: () => import('./pages/inventario/inventario').then(m => m.Inventario),
    canActivate: [authGuard]
  },
  {
    path: 'vender',
    component: Vender,
    canActivate: [authGuard]
  },
  {
    path: 'fiados',
    loadComponent: () => import('./pages/fiados/fiados').then(m => m.Fiados),
    canActivate: [authGuard]
  },
  {
    path: 'resumen',
    loadComponent: () => import('./pages/resumen/resumen').then(m => m.Resumen),
    canActivate: [authGuard]
  },
  {
    path: 'trazabilidad',
    loadComponent: () => import('./pages/trazabilidad/trazabilidad').then(m => m.Trazabilidad),
    canActivate: [authGuard, adminGuard]
  },
  {
    path: 'comprasmayoristas',
    loadComponent: () => import('./pages/comprasmayoristas/comprasmayoristas').then(m => m.ComprasMayoristas),
    canActivate: [authGuard, adminGuard]
  },
  {
    path: 'usuarios',
    loadComponent: () => import('./pages/usuarios/usuarios').then(m => m.Usuarios),
    canActivate: [authGuard, adminGuard]
  },
  {
    path: 'cuenta',
    loadComponent: () => import('./pages/cuenta/cuenta').then(m => m.Cuenta),
    canActivate: [authGuard]
  },
  { path: '**', redirectTo: 'inicio' }
];