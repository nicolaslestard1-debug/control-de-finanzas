import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import { localIsoDate } from './dates';
import { buildWithdrawal, formatUsd, type WithdrawCurrency, type Withdrawal } from './savings';

type RateType = 'blue' | 'mep' | 'custom';

type Props = {
  categories: string[]; // con metas activas se puede elegir de qué ahorro sale
  accumulated: { pesos: number; usd: number };
  rates: { blue: number; mep: number };
  formatCurrency: (value: number) => string;
  onConfirm: (movement: Withdrawal & { date: string; category: string }) => Promise<void>;
  onClose: () => void;
};

const input =
  'w-full px-3 py-2.5 text-sm bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-zinc-900 dark:focus:ring-zinc-100';
const label = 'block text-sm font-medium text-zinc-700 dark:text-zinc-300 mb-1';
const toggle = (selected: boolean) =>
  `flex-1 py-2 text-sm font-medium rounded-lg ${selected ? 'bg-white dark:bg-zinc-700 shadow-sm text-zinc-900 dark:text-zinc-100' : 'text-zinc-500 dark:text-zinc-400'}`;

export default function WithdrawSavingsDialog({ categories, accumulated, rates, formatCurrency, onConfirm, onClose }: Props) {
  const [value, setValue] = useState('');
  const [currency, setCurrency] = useState<WithdrawCurrency>('ARS');
  const [rateType, setRateType] = useState<RateType>('blue');
  const [customRate, setCustomRate] = useState('');
  const [category, setCategory] = useState('');
  const [date, setDate] = useState(localIsoDate());
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const rate = rateType === 'custom' ? Number(customRate) : rates[rateType];
  const movement = buildWithdrawal(Number(value), currency, rate, accumulated.usd);
  const inUsd = movement?.usd !== undefined;
  const left = movement ? (inUsd ? accumulated.usd + movement.usd! : accumulated.pesos + movement.amount) : null;
  const show = inUsd ? formatUsd : formatCurrency;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!movement || !date || busy) return;
    setBusy(true);
    await onConfirm({ ...movement, date, category: category || 'Ajuste' });
    setBusy(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-sm" onClick={onClose}>
      <form
        role="dialog"
        aria-modal="true"
        aria-label="Retirar de ahorros"
        onClick={(event) => event.stopPropagation()}
        onSubmit={submit}
        className="w-full sm:max-w-sm max-h-[92vh] overflow-y-auto overflow-x-hidden overscroll-x-none bg-white dark:bg-zinc-900 rounded-t-2xl sm:rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-xl p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold">Retirar de ahorros</h3>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="p-1 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200">
            <X size={20} />
          </button>
        </div>

        <div className="flex gap-1 p-1 bg-zinc-100 dark:bg-zinc-800 rounded-xl" role="group" aria-label="Moneda">
          <button type="button" aria-pressed={currency === 'ARS'} onClick={() => setCurrency('ARS')} className={toggle(currency === 'ARS')}>Pesos</button>
          <button type="button" aria-pressed={currency === 'USD'} onClick={() => setCurrency('USD')} className={toggle(currency === 'USD')}>Dólares</button>
        </div>

        <div>
          <label className={label} htmlFor="withdraw-amount">¿Cuánto sacaste? {currency === 'USD' ? '(US$)' : '($)'}</label>
          <input id="withdraw-amount" type="number" inputMode="decimal" step="0.01" min="0" autoFocus value={value} onChange={(event) => setValue(event.target.value)} placeholder="0" className={input} />
        </div>

        {currency === 'USD' && (
          <div className="space-y-2">
            <div className="flex gap-1 p-1 bg-zinc-100 dark:bg-zinc-800 rounded-xl" role="group" aria-label="Cotización">
              {(['blue', 'mep', 'custom'] as const).map((option) => (
                <button key={option} type="button" aria-pressed={rateType === option} onClick={() => setRateType(option)} className={toggle(rateType === option)}>
                  {option === 'blue' ? 'Blue' : option === 'mep' ? 'MEP' : 'Propio'}
                </button>
              ))}
            </div>
            {rateType === 'custom' ? (
              <input type="number" inputMode="decimal" step="0.01" min="0" aria-label="Tipo de cambio" value={customRate} onChange={(event) => setCustomRate(event.target.value)} placeholder="Pesos por dólar" className={input} />
            ) : (
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {rates[rateType] > 0 ? `Cotización de hoy: ${formatCurrency(rates[rateType])}` : 'No se pudo traer la cotización. Usá «Propio».'}
              </p>
            )}
          </div>
        )}

        {categories.length > 0 && (
          <div>
            <label className={label} htmlFor="withdraw-category">¿De qué ahorro sale?</label>
            <select id="withdraw-category" value={category} onChange={(event) => setCategory(event.target.value)} className={input}>
              <option value="">Sin especificar</option>
              {categories.map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
          </div>
        )}

        <div>
          <label className={label} htmlFor="withdraw-date">Fecha</label>
          <input id="withdraw-date" type="date" value={date} onChange={(event) => setDate(event.target.value)} className={input} />
        </div>

        {movement && left !== null && (
          <div className="rounded-xl bg-zinc-50 dark:bg-zinc-800/50 p-3 text-sm text-zinc-600 dark:text-zinc-300 space-y-1" aria-live="polite">
            {currency === 'USD' && <p>Son {formatCurrency(-movement.amount)}.</p>}
            {currency === 'USD' && !inUsd && (
              <p>En la app {accumulated.usd > 0 ? `figuran ${formatUsd(accumulated.usd)}, no alcanza` : 'no figuran ahorros en dólares'}: se descuenta de tus ahorros en pesos. Si son ahorros viejos, editalos antes y poné cuántos dólares eran.</p>
            )}
            <p>{inUsd ? 'Tus dólares' : 'Ahorros en pesos'}: {show(inUsd ? accumulated.usd : accumulated.pesos)} → <strong>{show(left)}</strong></p>
            <p>El disponible sube {formatCurrency(-movement.amount)}.</p>
            {left < 0 && <p className="text-rose-600 dark:text-rose-400">Es más de lo que tenés ahorrado en la app: va a quedar en negativo.</p>}
          </div>
        )}

        <button type="submit" disabled={!movement || !date || busy} className="w-full text-sm font-medium px-3 py-3 rounded-xl bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 disabled:opacity-40">
          Retirar
        </button>
      </form>
    </div>
  );
}
