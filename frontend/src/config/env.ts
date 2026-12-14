import { z } from 'zod';

const schema = z.object({
  VITE_API_URL: z
    .string()
    .url('VITE_API_URL doit être une adresse complète (ex. http://localhost:3000/api/v1).'),
});

const parsed = schema.safeParse(import.meta.env);
if (!parsed.success) {
  const details = parsed.error.issues.map((i) => `${i.path.join('.')} : ${i.message}`).join('\n');
  throw new Error(`Configuration invalide. Copiez .env.example vers .env et complétez-le.\n${details}`);
}

export const env = Object.freeze({ apiUrl: parsed.data.VITE_API_URL.replace(/\/+$/, '') });