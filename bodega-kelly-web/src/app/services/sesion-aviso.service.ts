import { Injectable, signal } from '@angular/core';

export interface AvisoModalState {
  visible: boolean;
  titulo: string;
  mensaje: string;
}

@Injectable({
  providedIn: 'root'
})
export class SesionAvisoService {
  estado = signal<AvisoModalState>({
    visible: false,
    titulo: '',
    mensaje: ''
  });

  mostrar(mensaje: string, titulo = 'Aviso'): void {
    this.estado.set({
      visible: true,
      titulo,
      mensaje
    });
  }

  ocultar(): void {
    this.estado.set({
      visible: false,
      titulo: '',
      mensaje: ''
    });
  }
}