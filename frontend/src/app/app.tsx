import { RouterProvider } from '@tanstack/react-router';
import { SessionGate } from '@/features/auth/session-gate';
import { WorkspaceGate } from '@/features/workspace';
import { router } from './router';

export function App() {
  return (
    <WorkspaceGate>
      <SessionGate>
        <RouterProvider router={router} />
      </SessionGate>
    </WorkspaceGate>
  );
}
