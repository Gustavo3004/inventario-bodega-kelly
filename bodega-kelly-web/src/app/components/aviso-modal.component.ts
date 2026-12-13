import { Component, HostListener, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { SesionAvisoService } from '../services/sesion-aviso.service';

@Component({
  selector: 'app-aviso-modal',
  standalone: true,
  imports: [CommonModule],
  template: `
    @if (aviso.estado().visible) {
      <div
        class="bk-aviso-backdrop"
        role="dialog"
        aria-modal="true"
        aria-labelledby="bk-aviso-titulo"
        (click)="aviso.ocultar()"
      >
        <div class="bk-aviso-card" (click)="$event.stopPropagation()">
          <div class="bk-aviso-header">
            <div class="bk-aviso-brand">
              <div class="bk-aviso-emblem" aria-hidden="true">
                <i class="bi bi-shield-lock"></i>
              </div>
              <div>
                <div class="bk-aviso-kicker">SEGURIDAD DEL SISTEMA</div>
                <h2 id="bk-aviso-titulo" class="bk-aviso-title">
                  {{ aviso.estado().titulo || 'Sesión expirada' }}
                </h2>
              </div>
            </div>

            <button
              type="button"
              class="bk-aviso-close"
              aria-label="Cerrar aviso"
              (click)="aviso.ocultar()"
            >
              <i class="bi bi-x-lg"></i>
            </button>
          </div>

          <p class="bk-aviso-mensaje">
            {{ aviso.estado().mensaje }}
          </p>

          <button
            type="button"
            class="bk-aviso-btn"
            (click)="aviso.ocultar()"
          >
            ENTENDIDO
          </button>

          <hr class="bk-aviso-divider" />

          <div class="bk-aviso-footer">
            <i class="bi bi-sun"></i>
            <span>Bodega Kelly</span>
          </div>
        </div>
      </div>
    }
  `,
  styles: [
    `
      .bk-aviso-backdrop {
        position: fixed;
        inset: 0;
        z-index: 2000;
        background: rgba(17, 24, 39, 0.55);
        backdrop-filter: blur(2px);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 1rem;
        animation: bkFadeIn 0.16s ease-out;
      }

      .bk-aviso-card {
        width: 100%;
        max-width: 410px;
        background: #ffffff;
        border: 2.5px solid #111827;
        border-radius: 22px;
        padding: 1.5rem 1.5rem 1.25rem;
        box-shadow: 0 18px 40px rgba(0, 0, 0, 0.22);
        animation: bkPopIn 0.18s ease-out;
      }

      .bk-aviso-header {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 0.75rem;
      }

      .bk-aviso-brand {
        display: flex;
        align-items: center;
        gap: 0.9rem;
      }

      .bk-aviso-emblem {
        width: 48px;
        height: 48px;
        border-radius: 14px;
        background: #0a0a0a;
        color: #ffffff;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 1.35rem;
        flex-shrink: 0;
        box-shadow: 3px 3px 0 #16a34a;
      }

      .bk-aviso-kicker {
        font-size: 0.72rem;
        font-weight: 800;
        letter-spacing: 0.08em;
        color: #374151;
        text-transform: uppercase;
        margin-bottom: 0.1rem;
      }

      .bk-aviso-title {
        font-size: 1.45rem;
        font-weight: 900;
        color: #0a0a0a;
        margin: 0;
        line-height: 1.15;
      }

      .bk-aviso-close {
        background: transparent;
        border: 1.5px solid transparent;
        color: #374151;
        width: 32px;
        height: 32px;
        border-radius: 10px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        transition: all 0.15s ease;
      }

      .bk-aviso-close:hover {
        background: #f3f4f6;
        border-color: #111827;
        color: #0a0a0a;
      }

      .bk-aviso-mensaje {
        margin: 1.15rem 0 1.35rem;
        font-size: 0.98rem;
        font-weight: 500;
        color: #1f2937;
        line-height: 1.45;
      }

      .bk-aviso-btn {
        width: 100%;
        background: #0a0a0a;
        color: #ffffff;
        border: none;
        border-radius: 14px;
        padding: 0.85rem 1rem;
        font-size: 0.9rem;
        font-weight: 800;
        letter-spacing: 0.1em;
        cursor: pointer;
        box-shadow: 3px 3px 0 #16a34a;
        transition: transform 0.12s ease, box-shadow 0.12s ease, background 0.15s ease;
      }

      .bk-aviso-btn:hover {
        background: #171717;
        transform: translate(-1px, -1px);
        box-shadow: 4px 4px 0 #16a34a;
      }

      .bk-aviso-btn:active {
        transform: translate(1px, 1px);
        box-shadow: 1px 1px 0 #16a34a;
      }

      .bk-aviso-divider {
        border: 0;
        border-top: 2px dashed #111827;
        opacity: 0.85;
        margin: 1.25rem 0 0.85rem;
      }

      .bk-aviso-footer {
        display: flex;
        align-items: center;
        gap: 0.45rem;
        font-size: 0.82rem;
        font-weight: 700;
        color: #374151;
      }

      @keyframes bkFadeIn {
        from { opacity: 0; }
        to { opacity: 1; }
      }

      @keyframes bkPopIn {
        from {
          opacity: 0;
          transform: scale(0.95) translateY(6px);
        }
        to {
          opacity: 1;
          transform: scale(1) translateY(0);
        }
      }
    `
  ]
})
export class AvisoModalComponent {
  aviso = inject(SesionAvisoService);

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.aviso.estado().visible) {
      this.aviso.ocultar();
    }
  }
}