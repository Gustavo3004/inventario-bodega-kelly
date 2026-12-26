import { ChangeDetectorRef, Component, HostListener, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subscription, debounceTime } from 'rxjs';
import { AuthService, RegisterRequest, UsuarioItem } from '../../services/auth.service';
import { SesionAvisoService } from '../../services/sesion-aviso.service';
import { TiempoRealService } from '../../services/tiempo-real.service';

type RolAsignable = '' | 'ADMIN' | 'VISOR';

interface NuevoUsuarioForm {
  username: string;
  email: string;
  password: string;
  nombreCompleto: string;
  rol: RolAsignable;
}

@Component({
  selector: 'app-usuarios',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './usuarios.html',
  styleUrl: './usuarios.css'
})
export class Usuarios implements OnInit, OnDestroy {
  authService = inject(AuthService);
  private aviso = inject(SesionAvisoService);
  private cdr = inject(ChangeDetectorRef);
  private tiempoReal = inject(TiempoRealService);
  private sseSub?: Subscription;

  usuarios = signal<UsuarioItem[]>([]);
  cargando = signal(false);
  guardando = signal(false);
  modalCrearAbierto = signal(false);
  mostrarPassword = signal(false);

  usuarioClave = signal<UsuarioItem | null>(null);
  nuevaPasswordUsuario = '';
  mostrarPasswordModal = signal(false);
  guardandoClave = signal(false);

  usuarioEstado = signal<UsuarioItem | null>(null);
  cambiandoEstado = signal(false);

  usuarioAEliminar = signal<UsuarioItem | null>(null);
  eliminando = signal(false);

  form: NuevoUsuarioForm = this.crearFormularioVacio();

  get rolesAsignables(): Array<'ADMIN' | 'VISOR'> {
    return this.authService.esSuperAdmin() ? ['ADMIN', 'VISOR'] : ['VISOR'];
  }

  private puedeRefrescarAutomatico(): boolean {
    return (
      !this.cargando() &&
      !this.guardando() &&
      !this.guardandoClave() &&
      !this.cambiandoEstado() &&
      !this.eliminando() &&
      !this.modalCrearAbierto() &&
      !this.usuarioClave() &&
      !this.usuarioEstado() &&
      !this.usuarioAEliminar()
    );
  }

  ngOnInit(): void {
    this.cargarUsuarios();
    this.sseSub = this.tiempoReal
      .escuchar('usuarios')
      .pipe(debounceTime(250))
      .subscribe(() => {
        if (this.puedeRefrescarAutomatico()) {
          this.cargarUsuarios();
        }
      });
  }

  ngOnDestroy(): void {
    this.sseSub?.unsubscribe();
  }

  @HostListener('window:focus')
  onWindowFocus(): void {
    if (this.puedeRefrescarAutomatico()) {
      this.cargarUsuarios();
    }
  }

  @HostListener('document:visibilitychange')
  onVisibilityChange(): void {
    if (typeof document !== 'undefined' && !document.hidden && this.puedeRefrescarAutomatico()) {
      this.cargarUsuarios();
    }
  }

  private crearFormularioVacio(): NuevoUsuarioForm {
    return {
      username: '',
      email: '',
      password: '',
      nombreCompleto: '',
      rol: ''
    };
  }

  esMismoUsuario(objetivo: UsuarioItem): boolean {
    const actual = this.authService.usuarioActual();
    return Boolean(actual && actual.username === objetivo.username);
  }

  puedeCambiarRolObjetivo(objetivo: UsuarioItem): boolean {
    if (objetivo.rol === 'SUPERADMIN' || this.esMismoUsuario(objetivo)) {
      return false;
    }
    if (this.authService.esSuperAdmin()) {
      return true;
    }
    return objetivo.rol === 'VISOR';
  }

  puedeCambiarEstadoObjetivo(objetivo: UsuarioItem): boolean {
    if (objetivo.rol === 'SUPERADMIN' || this.esMismoUsuario(objetivo)) {
      return false;
    }
    if (this.authService.esSuperAdmin()) {
      return true;
    }
    return objetivo.rol === 'VISOR';
  }

  puedeGestionarObjetivo(objetivo: UsuarioItem): boolean {
    if (objetivo.rol === 'SUPERADMIN') {
      return this.esMismoUsuario(objetivo);
    }
    if (this.authService.esSuperAdmin()) {
      return true;
    }
    return objetivo.rol === 'VISOR';
  }

  puedeEliminarObjetivo(objetivo: UsuarioItem): boolean {
    if (objetivo.rol === 'SUPERADMIN' || this.esMismoUsuario(objetivo)) {
      return false;
    }
    return this.puedeGestionarObjetivo(objetivo);
  }

  abrirModalCrear(): void {
    this.form = this.crearFormularioVacio();
    this.mostrarPassword.set(false);
    this.modalCrearAbierto.set(true);
  }

  cerrarModalCrear(): void {
    if (this.guardando()) {
      return;
    }
    this.mostrarPassword.set(false);
    this.modalCrearAbierto.set(false);
    this.cargarUsuarios();
  }

  alternarVerPassword(): void {
    this.mostrarPassword.update((v) => !v);
  }

  abrirModalPassword(objetivo: UsuarioItem): void {
    if (!this.puedeGestionarObjetivo(objetivo)) {
      this.aviso.mostrar(
        'No tienes permisos para cambiar la contraseña de este usuario.',
        'Acceso restringido'
      );
      return;
    }
    this.nuevaPasswordUsuario = '';
    this.mostrarPasswordModal.set(true);
    this.usuarioClave.set(objetivo);
  }

  cerrarModalPassword(): void {
    if (this.guardandoClave()) {
      return;
    }
    this.nuevaPasswordUsuario = '';
    this.mostrarPasswordModal.set(false);
    this.usuarioClave.set(null);
    this.cargarUsuarios();
  }

  alternarVerPasswordModal(): void {
    this.mostrarPasswordModal.update((v) => !v);
  }

  guardarPasswordUsuario(): void {
    const objetivo = this.usuarioClave();
    if (!objetivo || this.guardandoClave()) {
      return;
    }

    if (!this.nuevaPasswordUsuario.trim() || this.nuevaPasswordUsuario.trim().length < 8) {
      this.aviso.mostrar('Ingresa una contraseña de al menos 8 caracteres.', 'Contraseña inválida');
      return;
    }

    this.guardandoClave.set(true);

    this.authService.cambiarPasswordUsuario(objetivo.id, this.nuevaPasswordUsuario).subscribe({
      next: (res) => {
        this.guardandoClave.set(false);
        this.usuarioClave.set(null);
        this.mostrarPasswordModal.set(false);
        this.nuevaPasswordUsuario = '';
        this.aviso.mostrar(
          res.message || `Contraseña de "${res.username}" actualizada.`,
          'Contraseña actualizada'
        );
        this.cargarUsuarios();
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.guardandoClave.set(false);
        const msg = typeof err?.error === 'string' && err.error.trim() ? err.error.trim() : err?.error?.message || 'No se pudo actualizar la contraseña.';
        this.aviso.mostrar(msg, 'Error al actualizar contraseña');
        this.cdr.detectChanges();
      }
    });
  }

  cargarUsuarios(): void {
    this.cargando.set(true);
    this.authService.listarUsuarios().subscribe({
      next: (data) => {
        this.usuarios.set(data);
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
    if (
      !this.form.username.trim() ||
      !this.form.password.trim() ||
      !this.form.rol ||
      this.guardando()
    ) {
      if (!this.form.rol) {
        this.aviso.mostrar('Selecciona un rol antes de crear el usuario.', 'Rol requerido');
      }
      return;
    }

    if ((this.form.rol as string) === 'SUPERADMIN') {
      this.aviso.mostrar('Solo puede existir una cuenta SUPERADMIN.', 'Rol no permitido');
      return;
    }

    const rolAEnviar: 'ADMIN' | 'VISOR' = this.authService.esSuperAdmin()
      ? this.form.rol
      : 'VISOR';

    this.guardando.set(true);

    const payload: RegisterRequest = {
      username: this.form.username.trim(),
      email: this.form.email?.trim() || null,
      password: this.form.password,
      nombreCompleto: this.form.nombreCompleto.trim() || this.form.username.trim(),
      rol: rolAEnviar
    };

    this.authService.registrar(payload).subscribe({
      next: (res) => {
        this.guardando.set(false);
        this.modalCrearAbierto.set(false);
        this.mostrarPassword.set(false);
        this.form = this.crearFormularioVacio();
        this.aviso.mostrar(
          `Usuario "${res.username}" creado con rol ${res.rol}.`,
          'Usuario registrado'
        );
        this.cargarUsuarios();
      },
      error: (err) => {
        this.guardando.set(false);
        const msg = typeof err?.error === 'string' && err.error.trim() ? err.error.trim() : err?.error?.message || 'No se pudo crear el usuario.';
        this.aviso.mostrar(msg, 'Error al crear usuario');
        this.cdr.detectChanges();
      }
    });
  }

  onCambiarRol(objetivo: UsuarioItem, nuevoRolRaw: string): void {
    if (nuevoRolRaw === 'SUPERADMIN') {
      this.aviso.mostrar(
        'No se puede asignar el rol SUPERADMIN a otro usuario.',
        'Rol restringido'
      );
      this.cargarUsuarios();
      return;
    }

    if (!this.puedeCambiarRolObjetivo(objetivo)) {
      this.aviso.mostrar(
        this.esMismoUsuario(objetivo)
          ? 'No puedes modificar tu propio rol.'
          : 'No tienes permisos para cambiar el rol de este usuario.',
        'Acceso restringido'
      );
      this.cargarUsuarios();
      return;
    }

    const nuevoRol = nuevoRolRaw as 'ADMIN' | 'VISOR';
    if (!this.authService.esSuperAdmin() && nuevoRol !== 'VISOR') {
      this.aviso.mostrar(
        'Un ADMIN solo puede asignar el rol VISOR.',
        'Acceso restringido'
      );
      this.cargarUsuarios();
      return;
    }

    this.authService.cambiarRolUsuario(objetivo.id, nuevoRol).subscribe({
      next: (res) => {
        this.aviso.mostrar(
          `Rol de "${res.username}" actualizado a ${res.rol}.`,
          'Rol actualizado'
        );
        this.cargarUsuarios();
      },
      error: (err) => {
        const msg = typeof err?.error === 'string' && err.error.trim() ? err.error.trim() : err?.error?.message || 'No se pudo actualizar el rol.';
        this.aviso.mostrar(msg, 'Error al cambiar rol');
        this.cargarUsuarios();
      }
    });
  }

  solicitarAlternarEstado(objetivo: UsuarioItem): void {
    if (!this.puedeCambiarEstadoObjetivo(objetivo)) {
      this.aviso.mostrar(
        this.esMismoUsuario(objetivo)
          ? 'No puedes desactivar tu propia cuenta.'
          : 'No puedes modificar el estado de este usuario.',
        'Acceso restringido'
      );
      return;
    }
    this.usuarioEstado.set(objetivo);
  }

  cancelarAlternarEstado(): void {
    if (this.cambiandoEstado()) {
      return;
    }
    this.usuarioEstado.set(null);
    this.cargarUsuarios();
  }

  confirmarAlternarEstado(): void {
    const objetivo = this.usuarioEstado();
    if (!objetivo || this.cambiandoEstado()) {
      return;
    }

    if (!this.puedeCambiarEstadoObjetivo(objetivo)) {
      this.usuarioEstado.set(null);
      this.aviso.mostrar(
        this.esMismoUsuario(objetivo)
          ? 'No puedes desactivar tu propia cuenta.'
          : 'No puedes modificar el estado de este usuario.',
        'Acceso restringido'
      );
      return;
    }

    const nuevoEstado = !objetivo.activo;
    this.cambiandoEstado.set(true);

    this.authService.cambiarEstadoUsuario(objetivo.id, nuevoEstado).subscribe({
      next: (res) => {
        this.cambiandoEstado.set(false);
        this.usuarioEstado.set(null);
        this.aviso.mostrar(res.message, 'Estado actualizado');
        this.cargarUsuarios();
      },
      error: (err) => {
        this.cambiandoEstado.set(false);
        this.usuarioEstado.set(null);
        const msg = typeof err?.error === 'string' && err.error.trim() ? err.error.trim() : err?.error?.message || 'No se pudo cambiar el estado.';
        this.aviso.mostrar(msg, 'Error al cambiar estado');
        this.cdr.detectChanges();
      }
    });
  }

  solicitarEliminar(objetivo: UsuarioItem): void {
    if (!this.puedeEliminarObjetivo(objetivo)) {
      this.aviso.mostrar(
        'No tienes permisos para eliminar a este usuario.',
        'Acceso restringido'
      );
      return;
    }
    this.usuarioAEliminar.set(objetivo);
  }

  cancelarEliminar(): void {
    if (this.eliminando()) {
      return;
    }
    this.usuarioAEliminar.set(null);
    this.cargarUsuarios();
  }

  confirmarEliminar(): void {
    const objetivo = this.usuarioAEliminar();
    if (!objetivo || this.eliminando()) {
      return;
    }

    if (!this.puedeEliminarObjetivo(objetivo)) {
      this.usuarioAEliminar.set(null);
      this.aviso.mostrar(
        'No tienes permisos para eliminar a este usuario.',
        'Acceso restringido'
      );
      return;
    }

    this.eliminando.set(true);

    this.authService.eliminarUsuario(objetivo.id).subscribe({
      next: (res) => {
        this.eliminando.set(false);
        this.usuarioAEliminar.set(null);
        this.aviso.mostrar(res.message || `Usuario "${res.username}" eliminado.`, 'Usuario eliminado');
        this.cargarUsuarios();
      },
      error: (err) => {
        this.eliminando.set(false);
        this.usuarioAEliminar.set(null);
        const msg = typeof err?.error === 'string' && err.error.trim() ? err.error.trim() : err?.error?.message || 'No se pudo eliminar el usuario.';
        this.aviso.mostrar(msg, 'Error al eliminar');
        this.cdr.detectChanges();
      }
    });
  }
}