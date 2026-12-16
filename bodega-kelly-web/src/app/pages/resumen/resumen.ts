import { Component, OnInit, OnDestroy, inject, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Subscription, merge, debounceTime } from 'rxjs';
import { BodegaApiService } from '../../services/bodega-api.service';
import { TiempoRealService } from '../../services/tiempo-real.service';

@Component({
  selector: 'app-resumen',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './resumen.html',
  styleUrl: './resumen.css'
})
export class Resumen implements OnInit, OnDestroy {
  private api = inject(BodegaApiService);
  private tiempoReal = inject(TiempoRealService);
  public cdr = inject(ChangeDetectorRef);
  private sseSub?: Subscription;

  resumen: any = {
    ventasHoy: 0,
    gananciaNetaHoy: 0,
    totalFiadosPorCobrar: 0,
    cantidadProductosStockBajo: 0
  };
  productosStockBajo: any[] = [];
  ventasHoy: any[] = [];
  actualizando: boolean = false;
  mostrarPopupProveedor: boolean = false;

  private intervaloActualizacion: ReturnType<typeof setInterval> | null = null;
  private cicloCargaActual = 0;

  ngOnInit(): void {
    this.cargarDatos();

    this.sseSub = merge(
      this.tiempoReal.escuchar('ventas'),
      this.tiempoReal.escuchar('productos'),
      this.tiempoReal.escuchar('fiados'),
      this.tiempoReal.escuchar('compras')
    )
      .pipe(debounceTime(250))
      .subscribe(() => {
        if (!this.actualizando && !this.mostrarPopupProveedor) {
          this.cargarDatos();
        }
      });

    this.intervaloActualizacion = setInterval(() => {
      if (!this.actualizando && !this.mostrarPopupProveedor) {
        this.cargarDatos();
      }
    }, 10000);
  }

  ngOnDestroy(): void {
    this.sseSub?.unsubscribe();
    if (this.intervaloActualizacion) {
      clearInterval(this.intervaloActualizacion);
      this.intervaloActualizacion = null;
    }
  }

  trackByVentaId(_index: number, item: any): any {
    return item?.id ?? _index;
  }

  trackByProductoBajoId(_index: number, item: any): any {
    return item?.id ?? _index;
  }

  obtenerClaseStock(stock: any): string {
    const cantidad = Number(stock ?? 0);
    if (cantidad <= 0) return 'stock-cero';
    if (cantidad <= 5) return 'stock-bajo';
    if (cantidad <= 20) return 'stock-medio';
    return 'stock-alto';
  }

  obtenerIconoStock(stock: any): string {
    const cantidad = Number(stock ?? 0);
    if (cantidad <= 0) return 'bi-x-circle-fill';
    if (cantidad <= 5) return 'bi-exclamation-triangle-fill';
    return 'bi-box2-fill';
  }

  formatearMetodo(metodo: string): string {
    if (!metodo) return 'CONTADO';
    if (metodo === 'YAPE_PLIN' || metodo === 'YAPE') return 'Yape / Plin';
    if (metodo === 'EFECTIVO') return 'Efectivo';
    if (metodo === 'FIADO') return 'Fiado';
    return metodo;
  }

  obtenerIconoMetodo(metodo: string): string {
    if (metodo === 'YAPE_PLIN' || metodo === 'YAPE') return 'bi-phone-vibrate-fill';
    if (metodo === 'EFECTIVO') return 'bi-cash-coin';
    if (metodo === 'FIADO') return 'bi-journal-bookmark-fill';
    return 'bi-check-circle-fill';
  }

  cargarDatos(): void {
    const ciclo = ++this.cicloCargaActual;
    this.actualizando = true;
    this.cdr.detectChanges();

    let pendientes = 3;
    const alTerminar = () => {
      if (ciclo !== this.cicloCargaActual) return;
      pendientes -= 1;
      if (pendientes <= 0) {
        this.actualizando = false;
      }
      this.cdr.detectChanges();
    };

    this.api.obtenerResumenHoy().subscribe({
      next: (data) => {
        if (ciclo === this.cicloCargaActual && data) {
          this.resumen = {
            ventasHoy: Number(data.ventasHoy ?? 0),
            gananciaNetaHoy: Number(data.gananciaNetaHoy ?? 0),
            totalFiadosPorCobrar: Number(data.totalFiadosPorCobrar ?? 0),
            cantidadProductosStockBajo: Number(data.cantidadProductosStockBajo ?? 0)
          };
        }
        alTerminar();
      },
      error: () => alTerminar()
    });

    this.api.listarStockBajo().subscribe({
      next: (data) => {
        if (ciclo === this.cicloCargaActual) {
          this.productosStockBajo = Array.isArray(data) ? data : [];
        }
        alTerminar();
      },
      error: () => alTerminar()
    });

    this.api.listarVentasHoy().subscribe({
      next: (data) => {
        if (ciclo === this.cicloCargaActual) {
          this.ventasHoy = Array.isArray(data) ? data : [];
        }
        alTerminar();
      },
      error: () => alTerminar()
    });
  }
}