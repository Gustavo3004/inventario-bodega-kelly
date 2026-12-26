import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-cuenta',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './cuenta.html',
  styleUrl: './cuenta.css'
})
export class Cuenta {
  authService = inject(AuthService);
  private cdr = inject(ChangeDetectorRef);

  mostrarFormClave = false;

  passwordActual = '';
  passwordNueva = '';
  passwordConfirmar = '';
  cambiandoClave = false;
  mensajeClave = '';
  errorClave = '';

  abrirFormClave(): void {
    this.mostrarFormClave = true;
    this.mensajeClave = '';
    this.errorClave = '';
    this.cdr.detectChanges();
  }

  cancelarFormClave(): void {
    this.mostrarFormClave = false;
    this.passwordActual = '';
    this.passwordNueva = '';
    this.passwordConfirmar = '';
    this.mensajeClave = '';
    this.errorClave = '';
    this.cdr.detectChanges();
  }

  cambiarClave(): void {
    this.mensajeClave = '';
    this.errorClave = '';

    if (this.passwordNueva.length < 8) {
      this.errorClave = 'La nueva contraseña debe tener al menos 8 caracteres.';
      return;
    }
    if (this.passwordNueva !== this.passwordConfirmar) {
      this.errorClave = 'La nueva contraseña y su confirmación no coinciden.';
      return;
    }

    this.cambiandoClave = true;
    this.authService
      .cambiarPassword({
        passwordActual: this.passwordActual,
        passwordNueva: this.passwordNueva
      })
      .subscribe({
        next: (res) => {
          this.cambiandoClave = false;
          this.mensajeClave = res.message || 'Contraseña actualizada correctamente.';
          this.passwordActual = '';
          this.passwordNueva = '';
          this.passwordConfirmar = '';
          this.cdr.detectChanges();
        },
        error: (err) => {
          this.cambiandoClave = false;
          this.errorClave = typeof err?.error === 'string' && err.error.trim() ? err.error.trim() : err.error?.message || 'No se pudo cambiar la contraseña.';
          this.cdr.detectChanges();
        }
      });
  }
}
