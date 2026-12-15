import { RouterProvider } from '@tanstack/react-router';
import { SessionGate } from '@/features/auth/session-gate';
import { router } from './router';

export function App() {
  return (
    <SessionGate>
      <RouterProvider router={router} />
    </SessionGate>
  );
}
