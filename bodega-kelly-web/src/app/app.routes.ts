import { Routes } from '@angular/router';
import { authGuard } from './guards/auth.guard';
import { adminGuard } from './guards/admin.guard';
import { guestGuard } from './guards/guest.guard';
import { Login } from './pages/login/login';
import { Inicio } from './pages/inicio/inicio';
import { Inventario } from './pages/inventario/inventario';
import { Vender } from './pages/vender/vender';
import { Fiados } from './pages/fiados/fiados';
import { Resumen } from './pages/resumen/resumen';
import { Trazabilidad } from './pages/trazabilidad/trazabilidad';
import { ComprasMayoristas } from './pages/comprasmayoristas/comprasmayoristas';
import { Usuarios } from './pages/usuarios/usuarios';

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
    component: Inventario,
    canActivate: [authGuard]
  },
  {
    path: 'vender',
    component: Vender,
    canActivate: [authGuard]
  },
  {
    path: 'fiados',
    component: Fiados,
    canActivate: [authGuard]
  },
  {
    path: 'resumen',
    component: Resumen,
    canActivate: [authGuard]
  },
  {
    path: 'trazabilidad',
    component: Trazabilidad,
    canActivate: [authGuard, adminGuard]
  },
  {
    path: 'comprasmayoristas',
    component: ComprasMayoristas,
    canActivate: [authGuard, adminGuard]
  },
  {
    path: 'usuarios',
    component: Usuarios,
    canActivate: [authGuard, adminGuard]
  },
  { path: '**', redirectTo: 'inicio' }
];