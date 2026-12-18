import { Component, ElementRef, EventEmitter, OnDestroy, OnInit, Output, ViewChild, ChangeDetectorRef, inject } from '@angular/core';
import { CommonModule } from '@angular/common';

// La API BarcodeDetector es nativa del navegador (Chrome/Android/Edge) y todavia
// no esta en los tipos estandar de TypeScript, por eso se declara "any" aqui.
declare const BarcodeDetector: any;

@Component({
  selector: 'app-escaner-barras',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './escaner-barras.html',
  styleUrl: './escaner-barras.css'
})
export class EscanerBarras implements OnInit, OnDestroy {
  @ViewChild('video') videoRef?: ElementRef<HTMLVideoElement>;
  @Output() codigoDetectado = new EventEmitter<string>();
  @Output() cerrar = new EventEmitter<void>();

  private cdr = inject(ChangeDetectorRef);

  soportado: boolean = true;
  cargandoCamara: boolean = true;
  mensajeError: string = '';

  private stream: MediaStream | null = null;
  private detector: any = null;
  private detenido = false;
  private rafId: number | null = null;

  ngOnInit(): void {
    if (!('BarcodeDetector' in window)) {
      this.soportado = false;
      this.cargandoCamara = false;
      this.cdr.detectChanges();
      return;
    }
    this.iniciarCamara();
  }

  private async iniciarCamara(): Promise<void> {
    try {
      this.detector = new BarcodeDetector({
        formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'qr_code']
      });

      const streamObtenido = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' }
      });

      if (this.detenido) {
        streamObtenido.getTracks().forEach(t => t.stop());
        return;
      }
      this.stream = streamObtenido;

      const video = this.videoRef?.nativeElement;
      if (video) {
        video.srcObject = this.stream;
        await video.play();
      }

      if (this.detenido) {
        this.detenerCamara();
        return;
      }

      this.cargandoCamara = false;
      this.cdr.detectChanges();
      this.bucleDeteccion();
    } catch (err: any) {
      this.cargandoCamara = false;
      if (err?.name === 'NotAllowedError') {
        this.mensajeError = 'No diste permiso de cámara. Revisa los permisos del navegador y vuelve a intentar.';
      } else if (err?.name === 'NotFoundError') {
        this.mensajeError = 'No se encontró ninguna cámara en este dispositivo.';
      } else {
        this.mensajeError = 'No se pudo abrir la cámara.';
      }
      this.cdr.detectChanges();
    }
  }

  private bucleDeteccion(): void {
    if (this.detenido) return;
    const video = this.videoRef?.nativeElement;

    if (video && video.readyState >= 2) {
      this.detector.detect(video)
        .then((codigos: any[]) => {
          if (this.detenido) return;
          if (codigos && codigos.length > 0) {
            const valor = (codigos[0].rawValue || '').trim();
            if (valor) {
              this.detenido = true;
              this.codigoDetectado.emit(valor);
              this.detenerCamara();
              return;
            }
          }
          this.rafId = requestAnimationFrame(() => this.bucleDeteccion());
        })
        .catch(() => {
          this.rafId = requestAnimationFrame(() => this.bucleDeteccion());
        });
    } else {
      this.rafId = requestAnimationFrame(() => this.bucleDeteccion());
    }
  }

  private detenerCamara(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach(t => t.stop());
      this.stream = null;
    }
  }

  cerrarEscaner(): void {
    this.detenido = true;
    this.detenerCamara();
    this.cerrar.emit();
  }

  ngOnDestroy(): void {
    this.detenido = true;
    this.detenerCamara();
  }
}
