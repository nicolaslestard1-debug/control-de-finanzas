import { CloudOff, Smartphone, Sparkles, Wallet } from 'lucide-react';
import { MovementAvatar } from './MovementAvatar';
import type { TransactionType } from './categories';

// Example rows for the preview on the welcome panel. Made-up amounts, only for show.
const PREVIEW_ROWS: { type: TransactionType; category: string; description: string; amount: string }[] = [
  { type: 'income', category: 'Sueldo', description: 'Sueldo', amount: '+$ 1.500.000' },
  { type: 'expense', category: 'Comida', description: 'Pedido Rappi', amount: '−$ 15.400' },
  { type: 'saving', category: 'Plazo Fijo', description: 'Plazo fijo', amount: '−$ 200.000' },
];

const FEATURES = [
  { icon: Sparkles, text: 'Cargá varios gastos de una, escribiendo o dictando.' },
  { icon: Smartphone, text: 'Las mismas cuentas en la compu y en el celular.' },
  { icon: CloudOff, text: 'Funciona sin conexión y se sincroniza sola después.' },
];

// The four-colour Google "G", as Google asks for on sign-in buttons.
function GoogleG() {
  return (
    <svg viewBox="0 0 48 48" className="w-5 h-5 shrink-0" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

export function LoginScreen({
  onLogin,
  isLoggingIn,
  loginError,
  invited = false,
}: {
  onLogin: () => void;
  isLoggingIn: boolean;
  loginError: string | null;
  /** Entró con un link de invitación a un grupo. */
  invited?: boolean;
}) {
  return (
    <div className="min-h-screen bg-[#f4f5f7] dark:bg-zinc-950 lg:grid lg:grid-cols-2">
      {/* Welcome panel: a short header on phones, the left half on a computer. */}
      <section className="relative overflow-hidden bg-gradient-to-br from-emerald-600 via-emerald-700 to-teal-800 text-white px-6 pt-10 pb-16 sm:px-10 lg:px-14 lg:py-12 lg:flex lg:flex-col lg:gap-10">
        <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 w-80 h-80 rounded-full bg-white/10" />
        <div aria-hidden="true" className="pointer-events-none absolute -left-16 bottom-0 w-64 h-64 rounded-full bg-white/5" />

        <div className="relative flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-white/15 ring-1 ring-white/25 flex items-center justify-center">
            <Wallet size={22} />
          </div>
          <span className="text-lg font-semibold tracking-tight">Finanzas</span>
        </div>

        <div className="relative mt-8 lg:mt-auto max-w-md">
          <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight leading-tight">Tu plata, clara y en un solo lugar.</h1>
          <p className="mt-3 text-emerald-50/90 text-base sm:text-lg">Anotá gastos, ingresos y ahorros, y mirá a dónde se va cada peso.</p>

          <ul className="hidden lg:block mt-6 space-y-2.5">
            {FEATURES.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-emerald-50">
                <span className="w-8 h-8 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                  <Icon size={16} />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>

        {/* A peek at the app, only on a computer. */}
        <div aria-hidden="true" className="relative hidden lg:block mb-auto max-w-md">
          <div className="rounded-3xl bg-white text-zinc-900 shadow-2xl shadow-emerald-950/30 p-5 rotate-[-1.5deg]">
            <div className="flex items-baseline justify-between">
              <p className="text-sm text-zinc-500">Disponible</p>
              <p className="text-xs font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md">+15% vs nov</p>
            </div>
            <p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">$ 975.000</p>
            <div className="mt-4 divide-y divide-zinc-100">
              {PREVIEW_ROWS.map((row) => (
                <div key={row.description} className="flex items-center gap-3 py-2.5">
                  <MovementAvatar type={row.type} description={row.description} category={row.category} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium truncate">{row.description}</p>
                    <p className="text-xs text-zinc-500">{row.category}</p>
                  </div>
                  <p className={`text-sm font-medium tabular-nums ${row.type === 'income' ? 'text-emerald-600' : row.type === 'saving' ? 'text-violet-600' : 'text-rose-600'}`}>
                    {row.amount}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Sign-in card */}
      <section className="relative -mt-8 lg:mt-0 px-4 pb-10 sm:px-6 lg:flex lg:items-center lg:justify-center lg:p-10">
        <div className="mx-auto w-full max-w-md bg-white dark:bg-zinc-900 rounded-3xl shadow-[0_1px_3px_rgba(16,24,40,0.06)] lg:shadow-none border border-zinc-200/70 dark:border-zinc-800 lg:border-0 lg:bg-transparent lg:dark:bg-transparent p-6 sm:p-8">
          <h2 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">Entrá a tu cuenta</h2>
          <p className="mt-2 text-zinc-500 dark:text-zinc-400">
            Con tu cuenta de Google ves las mismas finanzas en la compu y en el celular, también con datos móviles.
          </p>

          {invited && (
            <p className="mt-5 text-sm text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 rounded-xl px-3 py-2">
              Te invitaron a un grupo. Iniciá sesión y te preguntamos si querés sumarte.
            </p>
          )}

          {loginError && (
            <p role="alert" className="mt-5 text-sm text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-xl px-3 py-2">
              {loginError}
            </p>
          )}

          <button
            onClick={onLogin}
            disabled={isLoggingIn}
            className="mt-6 w-full flex items-center justify-center gap-3 bg-white dark:bg-zinc-100 text-zinc-900 border border-zinc-300 dark:border-transparent py-3 px-4 rounded-xl hover:bg-zinc-50 dark:hover:bg-white shadow-sm transition-colors font-medium disabled:opacity-60"
          >
            {isLoggingIn ? (
              <span className="w-5 h-5 rounded-full border-2 border-zinc-300 border-t-zinc-700 animate-spin" aria-hidden="true" />
            ) : (
              <GoogleG />
            )}
            {isLoggingIn ? 'Conectando…' : 'Continuar con Google'}
          </button>

          <ul className="lg:hidden mt-6 space-y-2.5">
            {FEATURES.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-sm text-zinc-600 dark:text-zinc-300">
                <span className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300 flex items-center justify-center shrink-0">
                  <Icon size={15} />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}
