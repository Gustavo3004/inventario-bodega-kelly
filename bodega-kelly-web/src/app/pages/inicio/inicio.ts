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
    {
      titulo: 'Compras mayoristas',
      descripcion: 'Gasto, boletas, ganancia y pérdida',
      ruta: '/comprasmayoristas',
      icono: 'bi-truck',
      soloAdmin: true,
      principal: true
    },
    {
      titulo: 'Fiados',
      descripcion: 'Personas fiadas, deudas y pagos',
      ruta: '/fiados',
      icono: 'bi-journal-bookmark',
      principal: true
    },
    {
      titulo: 'Ganancias y resumen diario',
      descripcion: 'Gasto, cobros y movimiento del día',
      ruta: '/resumen',
      icono: 'bi-graph-up-arrow',
      principal: true
    },
    {
      titulo: 'Inventario',
      descripcion: 'Referencia de productos y precios',
      ruta: '/inventario',
      icono: 'bi-box-seam',
      principal: true
    },
    {
      titulo: 'Vender productos',
      descripcion: 'Cobro rápido en efectivo, Yape o fiado',
      ruta: '/vender',
      icono: 'bi-cart-check'
    },
    {
      titulo: 'Trazabilidad',
      descripcion: 'Usuario y rol por venta y fiado',
      ruta: '/trazabilidad',
      icono: 'bi-shield-check',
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