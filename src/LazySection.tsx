import React, { Suspense, lazy, type ComponentType, type ReactNode } from 'react';

// lazy() that tries the download a second time before giving up (a flaky connection is the usual cause).
export function lazyRetry<T extends ComponentType<any>>(load: () => Promise<{ default: T }>) {
  return lazy(() => load().catch(() => load()));
}

interface FailureProps {
  children: ReactNode;
}
interface FailureState {
  failed: boolean;
}

class LoadFailure extends React.Component<FailureProps, FailureState> {
  public state: FailureState = { failed: false };
  public static getDerivedStateFromError(): FailureState {
    return { failed: true };
  }
  public componentDidCatch(error: unknown) {
    console.error('Section failed to load', error);
  }
  public render() {
    if (!this.state.failed) return (this as any).props.children;
    return (
      <div role="alert" className="rounded-3xl border border-zinc-200/70 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-6 text-center text-sm text-zinc-600 dark:text-zinc-300">
        <p className="font-medium text-zinc-900 dark:text-zinc-100 mb-1">No se pudo cargar esta sección</p>
        <p>Revisá tu conexión y volvé a intentar. Tus datos están a salvo.</p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-3 rounded-xl bg-emerald-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-emerald-700"
        >
          Reintentar
        </button>
      </div>
    );
  }
}

// A part of the app that is downloaded when it is first needed. If that fails it shows a message, never a blank page.
export function LazySection({ children, quiet = false }: { children: ReactNode; quiet?: boolean }) {
  return (
    <LoadFailure>
      <Suspense
        fallback={quiet ? null : <div className="py-10 text-center text-sm text-zinc-400 dark:text-zinc-500" aria-live="polite">Cargando…</div>}
      >
        {children}
      </Suspense>
    </LoadFailure>
  );
}
