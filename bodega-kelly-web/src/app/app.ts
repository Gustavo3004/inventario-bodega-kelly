import { Component, HostListener, OnInit, computed, inject } from '@angular/core';
import { NgClass } from '@angular/common';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { AuthService } from './services/auth.service';
import { AvisoModalComponent } from './components/aviso-modal.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, NgClass, AvisoModalComponent],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App implements OnInit {
  private authService = inject(AuthService);
  private router = inject(Router);

  usuario = computed(() => this.authService.usuarioActual());
  esAdmin = computed(() => this.authService.esAdmin());
  menuAbierto = false;
  perfilAbierto = false;

  ngOnInit(): void {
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