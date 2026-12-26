import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './login.html',
  styleUrl: './login.css',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class Login {
  private authService = inject(AuthService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  username = '';
  password = '';
  verPassword = signal(false);
  cargando = signal(false);
  errorMsg = signal('');

  toggleVerPassword(): void {
    this.verPassword.update((v) => !v);
  }

  private resolverDestino(): string {
    const returnUrl = this.route.snapshot.queryParamMap.get('returnUrl');
    if (
      returnUrl &&
      returnUrl.startsWith('/') &&
      !returnUrl.startsWith('//') &&
      !returnUrl.startsWith('/login')
    ) {
      return returnUrl;
    }
    return '/inicio';
  }

  iniciarSesion(): void {
    this.errorMsg.set('');

    if (!this.username.trim() || !this.password.trim()) {
      this.errorMsg.set('Ingresa tu usuario y contraseña.');
      return;
    }

    this.cargando.set(true);
    this.authService
      .login({
        username: this.username.trim(),
        password: this.password
      })
      .pipe(finalize(() => this.cargando.set(false)))
      .subscribe({
        next: () => {
          this.router.navigateByUrl(this.resolverDestino());
        },
        error: (err) => {
          const texto = typeof err?.error === 'string' && err.error.trim() ? err.error.trim() : null;
          if (err.status === 403) {
            this.errorMsg.set(texto || err.error?.message || 'El usuario no se encuentra activo.');
          } else if (err.status === 401) {
            this.errorMsg.set(texto || err.error?.message || 'Usuario o contraseña incorrectos.');
          } else if (err.status === 0) {
            this.errorMsg.set('No se pudo conectar con el servidor (puerto 8080).');
          } else {
            this.errorMsg.set(texto || err.error?.message || 'No se pudo iniciar sesión.');
          }
        }
      });
  }
}