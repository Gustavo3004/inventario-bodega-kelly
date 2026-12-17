import { Component, OnInit, OnDestroy, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Subscription, merge, debounceTime } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { BodegaApiService } from '../../services/bodega-api.service';
import { TiempoRealService } from '../../services/tiempo-real.service';

@Component({
  selector: 'app-resumen',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './resumen.html',
  styleUrl: './resumen.css'
})
export class Resumen implements OnInit, OnDestroy {
  private api = inject(BodegaApiService);
  private auth = inject(AuthService);
  private tiempoReal = inject(TiempoRealService);
  private sseSub?: Subscription;

  readonly esAdmin = this.auth.esAdmin();

  porCobrar = signal<number | null>(null);
  movimientos = signal<any[] | null>(null);
  compras = signal<any[] | null>(null);
  error = signal(false);

  fiadoHoy = computed(() => this.sumar(this.movimientos(), m => m.tipo === 'CARGO'));
  cobradoHoy = computed(() => this.sumar(this.movimientos(), m => m.tipo === 'ABONO'));

  comprasDelMes = computed(() => {
    const hoy = new Date();
    const mes = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}`;
    const delMes = this.compras()?.filter(c => String(c.fechaCompra ?? '').startsWith(mes)) ?? [];
    return {
      cantidad: delMes.length,
      total: delMes.reduce((suma, c) => suma + Number(c.totalCompra ?? 0), 0)
    };
  });

  ngOnInit(): void {
    this.cargarDatos();
    this.sseSub = merge(this.tiempoReal.escuchar('fiados'), this.tiempoReal.escuchar('ventas'), this.tiempoReal.escuchar('compras'))
      .pipe(debounceTime(250))
      .subscribe(() => this.cargarDatos());
  }

  ngOnDestroy(): void {
    this.sseSub?.unsubscribe();
  }

  cargarDatos(): void {
    this.error.set(false);
    const fallo = () => this.error.set(true);
    this.api.obtenerResumenHoy().subscribe({
      next: r => this.porCobrar.set(Number(r?.totalFiadosPorCobrar ?? 0)),
      error: fallo
    });
    this.api.listarMovimientosHoy().subscribe({ next: m => this.movimientos.set(m ?? []), error: fallo });
    if (this.esAdmin) {
      this.api.listarComprasMayoristas().subscribe({ next: c => this.compras.set(c ?? []), error: fallo });
    }
  }

  private sumar(lista: any[] | null, filtro: (m: any) => boolean): number {
    return (lista ?? []).filter(filtro).reduce((suma, m) => suma + Number(m.monto ?? 0), 0);
  }
}
