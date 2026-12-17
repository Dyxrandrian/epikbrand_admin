import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const apiUrl = loadEnv(mode, process.cwd(), 'VITE_').VITE_API_URL;
  // L'application appelle l'API sur sa propre origine (/api/…) ; Vite relaie vers le backend.
  // Ainsi epikbrand.localhost:5173 et localhost:5173 ont chacun leur cookie de session.
  const apiOrigin = apiUrl ? new URL(apiUrl).origin : 'http://localhost:3000';
  return {
    plugins: [react(), tailwindcss()],
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    server: {
      port: 5173,
      proxy: {
        '/api': {
          target: apiOrigin,
          changeOrigin: false,
          xfwd: true,
          // Le flux des notifications est coupé volontairement (rechargement, jeton expiré,
          // déconnexion) : ces fermetures ne sont pas des pannes. Seules les autres erreurs
          // sont affichées.
          configure: (proxy) => {
            proxy.removeAllListeners('error');
            proxy.on('error', (error: NodeJS.ErrnoException, req, res) => {
              const closed = error.code === 'ECONNRESET' || error.code === 'ECONNABORTED';
              if (!closed) console.error(`[proxy] ${req.url ?? ''} : ${error.message}`);
              // Réponse encore ouverte (API arrêtée…) : on la termine au lieu de la laisser pendre.
              if ('writeHead' in res && !res.headersSent) {
                res.writeHead(502, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ statusCode: 502, error: { code: 'BAD_GATEWAY' } }));
              } else if ('end' in res) {
                res.end();
              }
            });
          },
        },
      },
    },
  };
});
