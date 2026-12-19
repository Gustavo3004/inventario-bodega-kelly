import { Component, HostListener, OnDestroy, OnInit, computed, inject } from '@angular/core';
import { NgClass } from '@angular/common';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { AuthService } from './services/auth.service';
import { AvisoModal } from './components/aviso-modal';

// Cualquier elemento con estas clases tapa la pantalla: mientras exista, el fondo no se mueve.
// Nunca se mueve ni se fija el body: en Safari de iPhone eso deja la barra superior sin responder al toque.
const VENTANAS = [
  '.backdrop', '.bk-aviso-backdrop', '.bk-drawer-backdrop', '.carrito-drawer-backdrop',
  '.cm-backdrop', '.cm-modal-backdrop', '.cm-selector-fondo', '.cm-visor', '.cm-grande',
  '.modal-backdrop-custom', '.popup-error-backdrop', '.popup-exito-backdrop',
  '.proveedor-popup-backdrop', '.qr-zoom-backdrop'
].join(',');

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, NgClass, AvisoModal],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App implements OnInit, OnDestroy {
  private authService = inject(AuthService);
  private router = inject(Router);
  private primeraNavegacion = true;
  private static readonly CLAVE_ULTIMA_RUTA = 'bk_ultima_ruta';

  usuario = computed(() => this.authService.usuarioActual());
  esAdmin = computed(() => this.authService.esAdmin());
  menuAbierto = false;
  perfilAbierto = false;

  private observador?: MutationObserver;
  private fondoBloqueado = false;

  ngOnDestroy(): void {
    this.observador?.disconnect();
    document.removeEventListener('touchmove', this.frenarFondo);
  }

  private actualizarBloqueoFondo(): void {
    this.fondoBloqueado = Array.from(document.querySelectorAll(VENTANAS)).some(el => el.getClientRects().length > 0);
    document.documentElement.style.overflow = this.fondoBloqueado ? 'hidden' : '';
  }

  // iPhone desliza el fondo aunque tenga overflow: hidden, así que se frena el gesto
  // cuando no empieza dentro de algo que realmente se pueda desplazar.
  private readonly frenarFondo = (evento: TouchEvent): void => {
    if (!this.fondoBloqueado || evento.touches.length > 1 || !evento.cancelable) return;
    let el = evento.target instanceof Element ? evento.target : null;
    while (el && el !== document.body) {
      const estilo = getComputedStyle(el);
      const vertical = el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(estilo.overflowY);
      const horizontal = el.scrollWidth > el.clientWidth + 1 && /auto|scroll/.test(estilo.overflowX);
      if (vertical || horizontal) return;
      el = el.parentElement;
    }
    evento.preventDefault();
  };

  ngOnInit(): void {
    if (typeof MutationObserver !== 'undefined') {
      this.observador = new MutationObserver(() => this.actualizarBloqueoFondo());
      this.observador.observe(document.body, { childList: true, subtree: true });
      document.addEventListener('touchmove', this.frenarFondo, { passive: false });
    }
    this.router.events
      .pipe(filter((event) => event instanceof NavigationEnd))
      .subscribe((evento) => {
        const url = (evento as NavigationEnd).urlAfterRedirects;

        if (this.primeraNavegacion) {
          this.primeraNavegacion = false;
          const rutaGuardada = typeof sessionStorage !== 'undefined'
            ? sessionStorage.getItem(App.CLAVE_ULTIMA_RUTA)
            : null;

          if (
            rutaGuardada &&
            rutaGuardada !== url &&
            url === '/inicio' &&
            !rutaGuardada.startsWith('/login') &&
            this.authService.estaAutenticado()
          ) {
            this.router.navigateByUrl(rutaGuardada, { replaceUrl: true });
            return;
          }
        }

        if (typeof sessionStorage !== 'undefined' && !url.startsWith('/login')) {
          sessionStorage.setItem(App.CLAVE_ULTIMA_RUTA, url);
        }

        if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
          document.activeElement.blur();
        }
        if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'instant' });
      });
  }

  // Si ya estás en Inicio, tocar el título solo sube la pantalla.
  subirAlInicio(): void {
    if (typeof window !== 'undefined') window.scrollTo({ top: 0, behavior: 'smooth' });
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
    if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem(App.CLAVE_ULTIMA_RUTA);
    this.authService.cerrarSesion(false);
    this.router.navigate(['/login']);
  }
}