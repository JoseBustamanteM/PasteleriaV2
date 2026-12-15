import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { SupabaseService, esErrorDeConexion, esperar } from '../services/supabase.service';

export const authGuard: CanActivateFn = async (route, state) => {
  const supabaseService = inject(SupabaseService);
  const router = inject(Router);

  // Al volver a abrir la app en el celular, la conexión puede tardar unos segundos en
  // estar lista y la renovación de la sesión falla con "Failed to fetch". Eso no significa
  // que la sesión se haya cerrado, así que reintentamos antes de mandar al login.
  const esperas = [0, 1000, 2000, 3000];

  for (const ms of esperas) {
    if (ms) await esperar(ms);
    try {
      const { data: { session }, error } = await supabaseService.client.auth.getSession();
      if (error) throw error;
      return session ? true : router.createUrlTree(['/auth']);
    } catch (err) {
      if (!esErrorDeConexion(err)) {
        console.error('Error de sesión en el Guard:', err);
        return router.createUrlTree(['/auth']);
      }
      console.warn('Sin conexión al validar la sesión, reintentando...', err);
    }
  }

  // Sigue sin conexión: vamos al login, que avisa del problema de red
  return router.createUrlTree(['/auth'], { queryParams: { sinConexion: 1 } });
};
