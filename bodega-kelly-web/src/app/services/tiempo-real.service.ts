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

  constructor() {
    this.conectar();
  }

  private resolverStreamUrl(): string {
    const hostname = typeof window !== 'undefined' ? window.location.hostname : 'localhost';
    const baseConfigurada = environment?.apiUrl?.trim();

    if (!baseConfigurada || baseConfigurada.includes('localhost') || baseConfigurada.includes('127.0.0.1')) {
      return `http://${hostname}:8080/api/sse/stream`;
    }

    const limpia = baseConfigurada.endsWith('/api') ? baseConfigurada : `${baseConfigurada}/api`;
    return `${limpia}/sse/stream`;
  }

  private conectar(): void {
    if (typeof window === 'undefined' || typeof EventSource === 'undefined' || this.eventSource) {
      return;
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
  }

  escuchar(canal: string): Observable<string> {
    return this.eventos$.asObservable().pipe(filter((ev) => ev === canal));
  }

  ngOnDestroy(): void {
    this.eventSource?.close();
    this.eventSource = null;
    this.eventos$.complete();
  }
}