import { Injectable, inject, signal, computed } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, tap } from 'rxjs';
import { environment } from '../environments/environment';

export interface LoginRequest {
  username: string;
  password: string;
}

export interface AuthResponse {
  token: string;
  username: string;
  email?: string | null;
  nombreCompleto: string;
  rol: string;
}

export interface CambiarPasswordRequest {
  passwordActual: string;
  passwordNueva: string;
}

export interface RegisterRequest {
  username: string;
  email?: string | null;
  password: string;
  nombreCompleto: string;
  rol: 'SUPERADMIN' | 'ADMIN' | 'VISOR';
}

export interface UsuarioItem {
  id: number;
  username: string;
  email: string;
  nombreCompleto: string;
  rol: string;
  activo: boolean;
}

export interface RecuperarPasswordRequest {
  email: string;
}

export interface RestablecerPasswordRequest {
  email: string;
  codigo: string;
  nuevaPassword: string;
}

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private http = inject(HttpClient);
  private router = inject(Router);

  private readonly tokenKey = 'bk_jwt_token';
  private readonly usuarioKey = 'bk_auth_usuario';
  private readonly authBaseUrl = this.resolverAuthBaseUrl();

  usuarioActual = signal<Omit<AuthResponse, 'token'> | null>(this.leerUsuarioGuardado());
  esSuperAdmin = computed(() => this.usuarioActual()?.rol === 'SUPERADMIN');
  esAdmin = computed(() => {
    const rol = this.usuarioActual()?.rol;
    return rol === 'ADMIN' || rol === 'SUPERADMIN';
  });
  esVisor = computed(() => this.usuarioActual()?.rol === 'VISOR');

  private resolverAuthBaseUrl(): string {
    const hostname = typeof window !== 'undefined' ? window.location.hostname : 'localhost';
    const puerto = '8080';
    const baseConfigurada = environment?.apiUrl?.trim();

    if (!baseConfigurada || baseConfigurada.includes('localhost') || baseConfigurada.includes('127.0.0.1')) {
      return `http://${hostname}:${puerto}/api/auth`;
    }

    const limpia = baseConfigurada.endsWith('/api') ? baseConfigurada : `${baseConfigurada}/api`;
    return `${limpia}/auth`;
  }

  login(credentials: LoginRequest): Observable<AuthResponse> {
    return this.http.post<AuthResponse>(`${this.authBaseUrl}/login`, credentials).pipe(
      tap((res) => {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(this.tokenKey, res.token);
          const datosUsuario = {
            username: res.username,
            email: res.email ?? null,
            nombreCompleto: res.nombreCompleto,
            rol: res.rol
          };
          localStorage.setItem(this.usuarioKey, JSON.stringify(datosUsuario));
          this.usuarioActual.set(datosUsuario);
        }
      })
    );
  }

  cambiarPassword(payload: CambiarPasswordRequest): Observable<{ message: string; token?: string }> {
    return this.http
      .put<{ message: string; token?: string }>(`${this.authBaseUrl}/cambiar-password`, payload)
      .pipe(tap((res) => this.renovarToken(res.token)));
  }

  listarUsuarios(): Observable<UsuarioItem[]> {
    return this.http.get<UsuarioItem[]>(`${this.authBaseUrl}/usuarios`);
  }

  registrar(payload: RegisterRequest): Observable<{ message: string; username: string; rol: string }> {
    return this.http.post<{ message: string; username: string; rol: string }>(
      `${this.authBaseUrl}/register`,
      payload
    );
  }

  cambiarRolUsuario(
    id: number,
    rol: 'SUPERADMIN' | 'ADMIN' | 'VISOR'
  ): Observable<{ message: string; username: string; rol: string }> {
    return this.http.put<{ message: string; username: string; rol: string }>(
      `${this.authBaseUrl}/usuarios/${id}/rol`,
      { rol }
    );
  }

  cambiarEstadoUsuario(
    id: number,
    activo: boolean
  ): Observable<{ message: string; username: string; activo: boolean }> {
    return this.http.put<{ message: string; username: string; activo: boolean }>(
      `${this.authBaseUrl}/usuarios/${id}/estado`,
      { activo }
    );
  }

  cambiarPasswordUsuario(
    id: number,
    password: string
  ): Observable<{ message: string; username: string; token?: string }> {
    return this.http
      .put<{ message: string; username: string; token?: string }>(
        `${this.authBaseUrl}/usuarios/${id}/password`,
        { password }
      )
      .pipe(tap((res) => this.renovarToken(res.token)));
  }

  eliminarUsuario(id: number): Observable<{ message: string; username: string }> {
    return this.http.delete<{ message: string; username: string }>(
      `${this.authBaseUrl}/usuarios/${id}`
    );
  }

  recuperarPassword(payload: RecuperarPasswordRequest): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.authBaseUrl}/recuperar-password`, payload);
  }

  restablecerPassword(payload: RestablecerPasswordRequest): Observable<{ message: string }> {
    return this.http.post<{ message: string }>(`${this.authBaseUrl}/restablecer-password`, payload);
  }

  // Al cambiar la propia contraseña el servidor entrega un token nuevo.
  private renovarToken(token?: string): void {
    if (token && typeof localStorage !== 'undefined') {
      localStorage.setItem(this.tokenKey, token);
    }
  }

  obtenerToken(): string | null {
    if (typeof localStorage === 'undefined') {
      return null;
    }
    return localStorage.getItem(this.tokenKey);
  }

  estaAutenticado(): boolean {
    return Boolean(this.obtenerToken());
  }

  cerrarSesion(redirigir = true): void {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(this.tokenKey);
      localStorage.removeItem(this.usuarioKey);
    }
    this.usuarioActual.set(null);
    if (redirigir) {
      this.router.navigate(['/login']);
    }
  }

  private leerUsuarioGuardado(): Omit<AuthResponse, 'token'> | null {
    if (typeof localStorage === 'undefined') {
      return null;
    }
    const raw = localStorage.getItem(this.usuarioKey);
    if (!raw) {
      return null;
    }
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }
}