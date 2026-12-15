import { Injectable, NgZone, OnDestroy, inject } from '@angular/core';
import { Observable, Subject, filter } from 'rxjs';
import { environment } from '../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class TiempoRealService implements OnDestroy {
  private zone = inject(NgZone);
  private eventSource: EventSource | null = null;
  private eventos$ = new Subject<string>();
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private destruido = false;

  private readonly onVisibilityChange = () => {
    if (
      !this.destruido &&
      typeof document !== 'undefined' &&
      document.visibilityState === 'visible' &&
      (!this.eventSource || this.eventSource.readyState === EventSource.CLOSED)
    ) {
      this.limpiarReconexion();
      this.conectar();
    }
  };

  constructor() {
    this.conectar();
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.onVisibilityChange);
    }
  }

  private resolverStreamUrl(): string {
    const baseConfigurada = (environment?.apiUrl || '').trim().replace(/\/+$/, '');

    if (environment?.production && baseConfigurada) {
      const apiBase = baseConfigurada.endsWith('/api') ? baseConfigurada : `${baseConfigurada}/api`;
      return `${apiBase}/sse/stream`;
    }

    if (typeof window !== 'undefined') {
      const { protocol, hostname } = window.location;
      const esLocal = hostname === 'localhost' || hostname === '127.0.0.1';

      if (!esLocal && protocol === 'https:') {
        return `${window.location.origin}/api/sse/stream`;
      }

      return `http://${hostname}:8080/api/sse/stream`;
    }

    return 'http://localhost:8080/api/sse/stream';
  }

  private limpiarReconexion(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private conectar(): void {
    if (this.destruido || typeof window === 'undefined' || typeof EventSource === 'undefined') {
      return;
    }

    if (this.eventSource) {
      this.eventSource.close();
      this.eventSource = null;
    }

    const url = this.resolverStreamUrl();
    const source = new EventSource(url);
    this.eventSource = source;

    const canales = ['usuarios', 'ventas', 'productos', 'fiados', 'compras'];
    for (const canal of canales) {
      source.addEventListener(canal, () => {
        this.zone.run(() => this.eventos$.next(canal));
      });
    }

    source.onopen = () => {
      this.limpiarReconexion();
    };

    source.onerror = () => {
      if (this.destruido || this.reconnectTimer) {
        return;
      }
      this.eventSource?.close();
      this.eventSource = null;
      this.reconnectTimer = setTimeout(() => {
        this.reconnectTimer = null;
        this.conectar();
      }, 3000);
    };
  }

  escuchar(canal: string): Observable<string> {
    return this.eventos$.asObservable().pipe(filter((ev) => ev === canal));
  }

  ngOnDestroy(): void {
    this.destruido = true;
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibilityChange);
    }
    this.limpiarReconexion();
    this.eventSource?.close();
    this.eventSource = null;
    this.eventos$.complete();
  }
}