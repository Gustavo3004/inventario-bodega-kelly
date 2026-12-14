import { ChangeDetectorRef, Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AuthService, RegisterRequest } from '../../services/auth.service';
import { SesionAvisoService } from '../../services/sesion-aviso.service';

export interface UsuarioItem {
  id: number;
  username: string;
  email: string;
  nombreCompleto: string;
  rol: 'ADMIN' | 'VISOR';
  activo: boolean;
}

@Component({
  selector: 'app-usuarios',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './usuarios.html',
  styleUrl: './usuarios.css'
})
export class Usuarios implements OnInit {
  private authService = inject(AuthService);
  private aviso = inject(SesionAvisoService);
  private cdr = inject(ChangeDetectorRef);

  usuarios = signal<UsuarioItem[]>([]);
  cargando = signal(false);
  guardando = signal(false);

  form: RegisterRequest = {
    username: '',
    email: '',
    password: '',
    nombreCompleto: '',
    rol: 'VISOR'
  };

  ngOnInit(): void {
    this.cargarUsuarios();
  }

  cargarUsuarios(): void {
    this.cargando.set(true);
    this.authService.listarUsuarios().subscribe({
      next: (data) => {
        this.usuarios.set(data as UsuarioItem[]);
        this.cargando.set(false);
        this.cdr.detectChanges();
      },
      error: () => {
        this.cargando.set(false);
        this.cdr.detectChanges();
      }
    });
  }

  crearUsuario(): void {
    if (!this.form.username.trim() || !this.form.password.trim() || this.guardando()) {
      return;
    }

    this.guardando.set(true);

    const payload: RegisterRequest = {
      username: this.form.username.trim(),
      email: this.form.email?.trim() || null,
      password: this.form.password,
      nombreCompleto: this.form.nombreCompleto.trim() || this.form.username.trim(),
      rol: this.form.rol
    };

    this.authService.registrar(payload).subscribe({
      next: (res) => {
        this.guardando.set(false);
        this.form = {
          username: '',
          email: '',
          password: '',
          nombreCompleto: '',
          rol: 'VISOR'
        };
        this.aviso.mostrar(
          `Usuario "${res.username}" creado con rol ${res.rol}.`,
          'Usuario registrado'
        );
        this.cargarUsuarios();
      },
      error: (err) => {
        this.guardando.set(false);
        const msg = err?.error?.message || 'No se pudo crear el usuario.';
        this.aviso.mostrar(msg, 'Error al crear usuario');
        this.cdr.detectChanges();
      }
    });
  }
}