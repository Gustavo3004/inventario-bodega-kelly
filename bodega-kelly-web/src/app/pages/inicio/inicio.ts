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
    {
      titulo: 'Fiados',
      descripcion: 'Registro, saldos y personas fiadas',
      ruta: '/fiados',
      icono: 'bi-journal-bookmark'
    },
    {
      titulo: 'Inventario',
      descripcion: 'Productos, precios y stock',
      ruta: '/inventario',
      icono: 'bi-box-seam'
    },
    {
      titulo: 'Vender productos',
      descripcion: 'Cobros en efectivo, Yape o fiado',
      ruta: '/vender',
      icono: 'bi-cart-check'
    },
    {
      titulo: 'Ganancias y resumen diario',
      descripcion: 'Utilidad neta y movimiento del día',
      ruta: '/resumen',
      icono: 'bi-graph-up-arrow'
    },
    {
      titulo: 'Trazabilidad',
      descripcion: 'Usuario y rol por venta y fiado',
      ruta: '/trazabilidad',
      icono: 'bi-shield-check',
      soloAdmin: true
    },
    {
      titulo: 'Compras mayoristas',
      descripcion: 'Precios, paquetes y recibos',
      ruta: '/comprasmayoristas',
      icono: 'bi-truck',
      soloAdmin: true
    },
    {
      titulo: 'Gestionar usuarios',
      descripcion: 'Crear cuentas y asignar roles',
      ruta: '/usuarios',
      icono: 'bi-person-plus',
      soloAdmin: true
    }
  ];

  accesos = computed(() => {
    const esAdmin = this.authService.esAdmin();
    return this.todosLosAccesos.filter((item) => !item.soloAdmin || esAdmin);
  });
}