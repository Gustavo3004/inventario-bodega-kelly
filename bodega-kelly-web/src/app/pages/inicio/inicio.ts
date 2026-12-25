import { Component, computed, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth.service';

interface AccesoInicio {
  titulo: string;
  descripcion: string;
  ruta: string;
  icono: string;
  soloAdmin?: boolean;
  principal?: boolean;
}

@Component({
  selector: 'app-inicio',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './inicio.html',
  styleUrl: './inicio.css'
})
export class Inicio {
  private authService = inject(AuthService);

  private readonly todosLosAccesos: AccesoInicio[] = [
    { titulo: 'Fiados', descripcion: 'Quién debe, fiar y cobrar', ruta: '/fiados', icono: 'bi-journal-bookmark', principal: true },
    { titulo: 'Compras a proveedores', descripcion: 'Boletas, gasto y precios', ruta: '/comprasmayoristas', icono: 'bi-truck', soloAdmin: true, principal: true },
    { titulo: 'Resumen', descripcion: 'Deudas y movimiento del día', ruta: '/resumen', icono: 'bi-bar-chart-line', principal: true },
    { titulo: 'Precios e inventario', descripcion: 'Busca cuánto cuesta', ruta: '/inventario', icono: 'bi-box-seam' },
    { titulo: 'Vender', descripcion: 'Opcional: cobro en caja', ruta: '/vender', icono: 'bi-cart3' },
    { titulo: 'Trazabilidad', descripcion: 'Quién registró cada cosa', ruta: '/trazabilidad', icono: 'bi-shield-check', soloAdmin: true },
    { titulo: 'Usuarios', descripcion: 'Cuentas y roles', ruta: '/usuarios', icono: 'bi-person-plus', soloAdmin: true }
  ];

  secundariosAbiertos = false;

  accesos = computed(() => {
    const esAdmin = this.authService.esAdmin();
    return this.todosLosAccesos.filter((item) => !item.soloAdmin || esAdmin);
  });

  accesosPrincipales = computed(() => this.accesos().filter((a) => a.principal));
  accesosSecundarios = computed(() => this.accesos().filter((a) => !a.principal));

  // Si queda una tarjeta chica sola en la última fila, va al medio.
  centrarUltimo = computed(() => this.accesosSecundarios().length % 2 === 1);
}