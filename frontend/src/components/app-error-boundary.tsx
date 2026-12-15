import { Component, type ErrorInfo, type ReactNode } from 'react';
import { ErrorPage } from '@/components/error-page';

interface State {
  error: Error | null;
}

export class AppErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Erreur d’affichage :', error.message, info.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <ErrorPage detail={this.state.error.message} onReload={() => window.location.reload()} />
      );
    }
    return this.props.children;
  }
}
