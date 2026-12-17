import { Component, HostListener, OnDestroy, OnInit, computed, inject } from '@angular/core';
import { NgClass } from '@angular/common';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { AuthService } from './services/auth.service';
import { AvisoModalComponent } from './components/aviso-modal.component';

// Cualquier elemento con estas clases tapa la pantalla: mientras exista, el fondo no se mueve.
const VENTANAS = [
  '.backdrop', '.bk-aviso-backdrop', '.bk-drawer-backdrop', '.carrito-drawer-backdrop',
  '.cm-backdrop', '.cm-modal-backdrop', '.cm-selector-fondo', '.cm-visor', '.cm-grande',
  '.modal-backdrop-custom', '.popup-error-backdrop', '.popup-exito-backdrop',
  '.proveedor-popup-backdrop', '.qr-zoom-backdrop'
].join(',');

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, NgClass, AvisoModalComponent],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App implements OnInit, OnDestroy {
  private authService = inject(AuthService);
  private router = inject(Router);

  usuario = computed(() => this.authService.usuarioActual());
  esAdmin = computed(() => this.authService.esAdmin());
  menuAbierto = false;
  perfilAbierto = false;

  private observador?: MutationObserver;
  private posicionFondo: number | null = null;

  ngOnDestroy(): void {
    this.observador?.disconnect();
  }

  private actualizarBloqueoFondo(): void {
    const hayVentana = Array.from(document.querySelectorAll(VENTANAS)).some(el => el.getClientRects().length > 0);
    const body = document.body;
    if (hayVentana && this.posicionFondo === null) {
      // position: fixed porque Safari en iPhone ignora overflow: hidden al deslizar.
      this.posicionFondo = window.scrollY;
      Object.assign(body.style, { position: 'fixed', top: `-${this.posicionFondo}px`, left: '0', right: '0', overflow: 'hidden' });
    } else if (!hayVentana && this.posicionFondo !== null) {
      const y = this.posicionFondo;
      this.posicionFondo = null;
      Object.assign(body.style, { position: '', top: '', left: '', right: '', overflow: '' });
      window.scrollTo({ top: y, behavior: 'instant' });
    }
  }

  ngOnInit(): void {
    if (typeof MutationObserver !== 'undefined') {
      this.observador = new MutationObserver(() => this.actualizarBloqueoFondo());
      this.observador.observe(document.body, { childList: true, subtree: true });
    }
    this.router.events
      .pipe(filter((event) => event instanceof NavigationEnd))
      .subscribe(() => {
        if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
          document.activeElement.blur();
        }
      });
  }

  nombreCortoPerfil(): string {
    const u = this.usuario();
    const base = (u?.nombreCompleto || u?.username || 'Perfil').trim();
    const sinRol = base.split(/\s*[-–—]\s*/)[0].trim();
    const primerNombre = sinRol.split(/\s+/)[0];
    return primerNombre || 'Perfil';
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    const target = event.target as HTMLElement | null;
    if (!target?.closest('.bk-perfil-wrap')) {
      this.perfilAbierto = false;
    }
    if (!target?.closest('.bk-drawer') && !target?.closest('.bk-menu-btn')) {
      this.menuAbierto = false;
    }
  }

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    this.perfilAbierto = false;
    this.menuAbierto = false;
  }

  cerrarSesion(): void {
    this.menuAbierto = false;
    this.perfilAbierto = false;
    this.authService.cerrarSesion(false);
    this.router.navigate(['/login']);
  }
}