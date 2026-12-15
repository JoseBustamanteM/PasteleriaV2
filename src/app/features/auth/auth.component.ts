import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { SupabaseService, esErrorDeConexion, esperar } from '../../core/services/supabase.service';

@Component({
  selector: 'app-auth',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './auth.component.html',
  styleUrls: ['./auth.component.scss']
})
export class AuthComponent {
  private fb = inject(FormBuilder);
  private supabaseService = inject(SupabaseService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  // Definición del formulario reactivo con validaciones básicas
  authForm = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6)]]
  });

  // Signals para manejar estados reactivos en la interfaz sin suscripciones
  isLoading = signal<boolean>(false);
  errorMessage = signal<string | null>(null);

  private readonly MSG_SIN_CONEXION = 'No se pudo conectar. Revisa tu internet (WiFi o datos) e inténtalo de nuevo.';

  constructor() {
    // Si el guard nos trajo aquí por falta de conexión, la sesión puede seguir guardada:
    // lo avisamos y, apenas vuelva internet, intentamos entrar solos.
    if (this.route.snapshot.queryParamMap.get('sinConexion')) {
      this.errorMessage.set(this.MSG_SIN_CONEXION);
      window.addEventListener('online', () => this.reintentarSesion(), { once: true });
      setTimeout(() => this.reintentarSesion(), 3000);
    }
  }

  private async reintentarSesion() {
    try {
      const { data: { session } } = await this.supabaseService.client.auth.getSession();
      if (session && this.router.url.startsWith('/auth')) this.router.navigate(['/dashboard']);
    } catch { /* sigue sin conexión: el usuario puede volver a intentar */ }
  }

  async onSubmit() {
    if (this.authForm.invalid) return;

    this.isLoading.set(true);
    this.errorMessage.set(null);

    const { email, password } = this.authForm.value;

    // Petición de login. Si falla por conexión (típico justo al volver a abrir la app),
    // reintentamos un par de veces antes de mostrar el error.
    let error: any = null;
    for (const ms of [0, 1500, 3000]) {
      if (ms) await esperar(ms);
      try {
        ({ error } = await this.supabaseService.client.auth.signInWithPassword({
          email: email!,
          password: password!
        }));
      } catch (e) {
        error = e;
      }
      if (!error || !esErrorDeConexion(error)) break;
    }

    this.isLoading.set(false);

    if (error) {
      // Mapeo básico de errores comunes en español
      if (esErrorDeConexion(error)) {
        this.errorMessage.set(this.MSG_SIN_CONEXION);
      } else if (error.message === 'Invalid login credentials') {
        this.errorMessage.set('Correo o contraseña incorrectos.');
      } else {
        this.errorMessage.set(error.message);
      }
    } else {
      // Login exitoso: Redirigimos al dashboard (el guard ahora nos dejará pasar)
      this.router.navigate(['/dashboard']);
    }
  }
}
