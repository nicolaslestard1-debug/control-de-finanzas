import { useEffect, useState } from 'react';
import { CalendarRange, Repeat, Sparkles, Wallet, X } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

export const WELCOME_SEEN_KEY = 'finanzas.welcomeSeen';

const STEPS: { icon: LucideIcon; title: string; text: string; tips: string[] }[] = [
  {
    icon: Wallet,
    title: 'Bienvenido a Finanzas',
    text: 'Tu plata, clara y en un solo lugar. Anotás lo que gastás, lo que cobrás y lo que ahorrás, y la app te muestra a dónde se va cada peso.',
    tips: ['Tus datos quedan guardados en tu cuenta de Google.', 'Funciona sin conexión y se sincroniza sola cuando vuelve internet.'],
  },
  {
    icon: Sparkles,
    title: 'Cargá en segundos',
    text: 'En Inicio está la Carga rápida: escribí o dictá varios movimientos juntos y la app los acomoda por vos.',
    tips: ['Por ejemplo: «café 2800, uber 3200».', 'También podés usar el botón + para cargar un movimiento con todos los detalles.'],
  },
  {
    icon: CalendarRange,
    title: 'Mirá tu mes como lo vivís',
    text: 'En el selector de período elegí «Por meses» y marcá tu corte: mes natural o desde el día que cobrás.',
    tips: ['Podés ver 1, 3, 6 o 12 meses.', 'Poné presupuestos por categoría y la app te avisa cuando te acercás al límite.'],
  },
  {
    icon: Repeat,
    title: 'Fijos y grupos',
    text: 'En Fijos cargás lo que se repite cada mes (alquiler, servicios, suscripciones) y se anota solo.',
    tips: ['En Grupos armás grupos de gastos para dividir con otros usuarios: los invitás con un link, cada uno carga lo suyo y la app calcula quién le debe a quién.', 'En Análisis ves a dónde va tu plata y cómo venís contra el mes anterior.'],
  },
];

// Bienvenida de la primera vez. No guarda nada en tu cuenta: solo recuerda en este dispositivo que ya se mostró.
export function WelcomeDialog({ onClose }: { onClose: () => void }) {
  const [step, setStep] = useState(0);
  const last = step === STEPS.length - 1;
  const { icon: Icon, title, text, tips } = STEPS[step];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div role="dialog" aria-modal="true" aria-label="Bienvenida" className="bg-white dark:bg-zinc-900 rounded-3xl max-w-md w-full shadow-xl border border-zinc-200 dark:border-zinc-800 overflow-hidden">
        <div className="relative bg-gradient-to-br from-emerald-600 via-emerald-700 to-teal-800 text-white px-6 pt-8 pb-7">
          <button onClick={onClose} aria-label="Cerrar bienvenida" className="absolute right-4 top-4 p-1 rounded-lg text-white/80 hover:text-white hover:bg-white/10">
            <X size={18} />
          </button>
          <div className="w-12 h-12 rounded-2xl bg-white/15 ring-1 ring-white/25 flex items-center justify-center">
            <Icon size={24} />
          </div>
          <h2 className="mt-4 text-2xl font-semibold tracking-tight">{title}</h2>
        </div>

        <div className="px-6 pt-5 pb-6">
          <p className="text-sm text-zinc-700 dark:text-zinc-200">{text}</p>
          <ul className="mt-3 space-y-2">
            {tips.map((tip) => (
              <li key={tip} className="flex gap-2 text-sm text-zinc-500 dark:text-zinc-400">
                <span aria-hidden="true" className="mt-1.5 w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                <span>{tip}</span>
              </li>
            ))}
          </ul>

          <div className="mt-6 flex items-center justify-between gap-3">
            <div className="flex items-center gap-1.5" aria-label={`Paso ${step + 1} de ${STEPS.length}`} role="img">
              {STEPS.map((_, i) => (
                <span key={i} className={`h-1.5 rounded-full transition-all ${i === step ? 'w-5 bg-emerald-600' : 'w-1.5 bg-zinc-300 dark:bg-zinc-700'}`} />
              ))}
            </div>
            <div className="flex items-center gap-2">
              {step > 0 ? (
                <button onClick={() => setStep(step - 1)} className="px-3 py-2 rounded-xl text-sm font-medium text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800">
                  Atrás
                </button>
              ) : (
                <button onClick={onClose} className="px-3 py-2 rounded-xl text-sm font-medium text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800">
                  Saltar
                </button>
              )}
              <button
                onClick={() => (last ? onClose() : setStep(step + 1))}
                className="px-4 py-2 rounded-xl text-sm font-semibold bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
              >
                {last ? 'Empezar' : 'Siguiente'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
