import { Component, OnInit, OnDestroy, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Subscription, debounceTime } from 'rxjs';
import { AuthService, RegisterRequest, UsuarioItem } from '../../services/auth.service';
import { TiempoRealService } from '../../services/tiempo-real.service';

@Component({
  selector: 'app-cuenta',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './cuenta.html',
  styleUrl: './cuenta.css'
})
export class Cuenta implements OnInit, OnDestroy {
  authService = inject(AuthService);
  private tiempoReal = inject(TiempoRealService);
  private sseSub?: Subscription;

  passwordActual = '';
  passwordNueva = '';
  passwordConfirmar = '';
  cambiandoClave = false;
  mensajeClave = '';
  errorClave = '';

  usuarios = signal<UsuarioItem[]>([]);
  nuevoUsuario: RegisterRequest = {
    username: '',
    email: '',
    nombreCompleto: '',
    password: '',
    rol: 'VISOR'
  };
  creandoUsuario = false;
  mensajeUsuario = '';
  errorUsuario = '';

  ngOnInit(): void {
    if (this.authService.esAdmin()) {
      this.cargarUsuarios();

      this.sseSub = this.tiempoReal
        .escuchar('usuarios')
        .pipe(debounceTime(250))
        .subscribe(() => {
          if (!this.creandoUsuario && !this.cambiandoClave) {
            this.cargarUsuarios();
          }
        });
    }
  }

  ngOnDestroy(): void {
    this.sseSub?.unsubscribe();
  }

  cargarUsuarios(): void {
    this.authService.listarUsuarios().subscribe({
      next: (lista) => this.usuarios.set(lista || []),
      error: () => {}
    });
  }

  cambiarClave(): void {
    this.mensajeClave = '';
    this.errorClave = '';

    if (this.passwordNueva.length < 6) {
      this.errorClave = 'La nueva contraseña debe tener al menos 6 caracteres.';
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
        },
        error: (err) => {
          this.cambiandoClave = false;
          this.errorClave = err.error?.message || 'No se pudo cambiar la contraseña.';
        }
      });
  }

  crearUsuario(): void {
    this.mensajeUsuario = '';
    this.errorUsuario = '';

    if (!this.nuevoUsuario.username.trim() || !this.nuevoUsuario.nombreCompleto.trim() || !this.nuevoUsuario.password.trim()) {
      this.errorUsuario = 'Completa usuario, nombre completo y contraseña.';
      return;
    }

    this.creandoUsuario = true;
    this.authService
      .registrar({
        username: this.nuevoUsuario.username.trim(),
        email: this.nuevoUsuario.email?.trim() || null,
        nombreCompleto: this.nuevoUsuario.nombreCompleto.trim(),
        password: this.nuevoUsuario.password,
        rol: this.nuevoUsuario.rol
      })
      .subscribe({
        next: (res) => {
          this.creandoUsuario = false;
          this.mensajeUsuario = res.message || 'Usuario creado correctamente.';
          this.nuevoUsuario = {
            username: '',
            email: '',
            nombreCompleto: '',
            password: '',
            rol: 'VISOR'
          };
          this.cargarUsuarios();
        },
        error: (err) => {
          this.creandoUsuario = false;
          this.errorUsuario = err.error?.message || 'No se pudo crear el usuario.';
        }
      });
  }
}