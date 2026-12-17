import { useEffect, useRef, useState } from 'react';
import { Mic, MicOff, Sparkles, X } from 'lucide-react';
import { localIsoDate } from './dates';
import { guessCategory, parseQuickEntry, type KnownTransaction, type QuickItem, type QuickType } from './quickEntry';

type SpeechRecognitionLike = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  start: () => void;
  stop: () => void;
};

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function speechRecognition(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: SpeechRecognitionCtor; webkitSpeechRecognition?: SpeechRecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

// Safari on iPhone/iPad refuses webkitSpeechRecognition in home-screen apps and is unreliable in tabs,
// while the keyboard's own dictation always works.
function isAppleMobile(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

const TYPE_LABELS: Record<QuickType, string> = {
  expense: 'Gasto',
  income: 'Ingreso',
  refund: 'Reembolso',
  saving: 'Ahorro',
};

const inputClass =
  'px-2.5 py-1.5 text-sm bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-zinc-900 dark:focus:ring-zinc-100';

export default function QuickAddCard({
  categoriesFor,
  history,
  onSave,
  formatCurrency,
}: {
  categoriesFor: (type: QuickType) => string[];
  history: KnownTransaction[];
  onSave: (items: QuickItem[], date: string) => Promise<boolean>;
  formatCurrency: (value: number) => string;
}) {
  const [text, setText] = useState('');
  const [items, setItems] = useState<QuickItem[] | null>(null);
  const [skipped, setSkipped] = useState<string[]>([]);
  const [date, setDate] = useState(localIsoDate());
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [browserVoiceBlocked, setBrowserVoiceBlocked] = useState(false);
  const [showKeyboardHint, setShowKeyboardHint] = useState(false);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const Recognition = speechRecognition();
  const useKeyboardDictation = !Recognition || browserVoiceBlocked || isAppleMobile();

  useEffect(() => () => recognitionRef.current?.stop(), []);

  const review = (source = text) => {
    setShowKeyboardHint(false);
    const result = parseQuickEntry(source, categoriesFor, history);
    setItems(result.items);
    setSkipped(result.skipped);
  };

  const startKeyboardDictation = () => {
    setVoiceError(null);
    setShowKeyboardHint(true);
    inputRef.current?.focus();
  };

  const toggleVoice = () => {
    if (useKeyboardDictation || !Recognition) {
      startKeyboardDictation();
      return;
    }
    if (listening) {
      recognitionRef.current?.stop();
      return;
    }
    setVoiceError(null);
    const recognition = new Recognition();
    recognition.lang = 'es-AR';
    recognition.interimResults = true;
    recognition.continuous = false;
    const base = text.trim();
    let heard = '';
    recognition.onresult = (event) => {
      heard = Array.from(event.results)
        .map((result) => result[0].transcript)
        .join(' ')
        .trim();
      setText(base && heard ? `${base}, ${heard}` : base || heard);
    };
    recognition.onerror = (event) => {
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        setBrowserVoiceBlocked(true);
        setVoiceError(null);
        setShowKeyboardHint(true);
        return;
      }
      setVoiceError(
        event.error === 'no-speech'
            ? 'No escuché nada. Probá de nuevo.'
            : 'No pude usar el micrófono. Podés usar el dictado del teclado.'
      );
    };
    recognition.onend = () => {
      setListening(false);
      recognitionRef.current = null;
      if (heard) review(base && heard ? `${base}, ${heard}` : base || heard);
    };
    recognitionRef.current = recognition;
    try {
      recognition.start();
      setListening(true);
    } catch {
      setVoiceError('No pude usar el micrófono. Podés usar el dictado del teclado.');
    }
  };

  const updateItem = (index: number, patch: Partial<QuickItem>) => {
    setItems((current) => current && current.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  };

  const changeType = (index: number, type: QuickType) => {
    const item = items?.[index];
    if (!item) return;
    updateItem(index, { type, category: guessCategory(item.description, type, categoriesFor(type), history) });
  };

  const removeItem = (index: number) => {
    setItems((current) => current && current.filter((_, i) => i !== index));
  };

  const valid = (items ?? []).filter((item) => item.amount > 0);

  const save = async () => {
    if (valid.length === 0) return;
    setSaving(true);
    const ok = await onSave(valid, date);
    setSaving(false);
    if (ok) {
      setText('');
      setItems(null);
      setSkipped([]);
    }
  };

  return (
    <div className="bg-white dark:bg-zinc-900 rounded-3xl shadow-[0_1px_3px_rgba(16,24,40,0.06)] border border-zinc-200/70 dark:border-zinc-800 p-5 sm:p-6">
      <div className="lg:flex lg:items-center lg:gap-8">
      <div className="lg:w-80 lg:shrink-0">
      <h2 className="text-lg font-semibold flex items-center gap-2 mb-1">
        <Sparkles size={18} className="text-zinc-500 dark:text-zinc-400" />
        Carga rápida
      </h2>
      <p className="text-xs text-zinc-500 dark:text-zinc-400 mb-3 lg:mb-0">
        Escribí o dictá varios juntos, por ejemplo «café 2800, uber 3200».
      </p>
      </div>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          review();
        }}
        className="flex items-stretch gap-2 lg:flex-1"
      >
        <input
          ref={inputRef}
          type="text"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="café 2800, uber 3200"
          aria-label="Carga rápida"
          enterKeyHint="done"
          className="min-w-0 flex-1 px-3 py-2.5 text-sm bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 rounded-xl focus:outline-none focus:ring-2 focus:ring-zinc-900 dark:focus:ring-zinc-100"
        />
        <button
          type="button"
          onClick={toggleVoice}
          aria-label={listening ? 'Dejar de escuchar' : 'Dictar'}
          aria-pressed={listening}
          className={`shrink-0 px-3 rounded-xl border transition-colors ${
            listening
              ? 'bg-rose-600 border-rose-600 text-white animate-pulse'
              : 'bg-zinc-100 border-zinc-200 text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-800 dark:border-zinc-700 dark:text-zinc-200'
          }`}
        >
          {listening ? <MicOff size={18} /> : <Mic size={18} />}
        </button>
        <button
          type="submit"
          disabled={!text.trim()}
          className="shrink-0 px-3 rounded-xl text-sm font-medium bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 disabled:opacity-40"
        >
          Revisar
        </button>
      </form>
      </div>
      {listening && <p className="mt-2 text-xs text-rose-600 dark:text-rose-400">Escuchando… decí por ejemplo «café 2800 y uber 3200».</p>}
      {voiceError && <p role="alert" className="mt-2 text-xs text-rose-600 dark:text-rose-400">{voiceError}</p>}
      {showKeyboardHint && !listening && (
        <p role="status" className="mt-2 flex items-start gap-1.5 text-xs text-emerald-700 dark:text-emerald-400">
          <Mic size={14} className="mt-px shrink-0" />
          <span>Tocá el micrófono del teclado y dictá, por ejemplo «café 2800 y uber 3200». Después tocá Revisar.</span>
        </p>
      )}

      {items && (
        <div className="mt-4 space-y-3">
          {items.length === 0 ? (
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              No encontré montos. Escribí cada movimiento con su monto, por ejemplo «café 2800».
            </p>
          ) : (
            <>
            <div aria-hidden="true" className="hidden lg:flex items-center gap-2 px-2.5 text-xs font-medium text-zinc-500 dark:text-zinc-400">
              <span className="flex-1">Descripción</span>
              <span className="w-32 text-right">Monto</span>
              <span className="w-36">Tipo</span>
              <span className="w-56">Categoría</span>
              <span className="w-8" />
            </div>
            <ul className="space-y-2" aria-label="Movimientos a cargar">
              {items.map((item, index) => {
                const options = categoriesFor(item.type);
                const categories = options.includes(item.category) ? options : [item.category, ...options];
                return (
                  <li key={index} className="rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/40 p-2.5 space-y-2 lg:space-y-0 lg:flex lg:items-center lg:gap-2">
                    <div className="flex items-center gap-2 lg:contents">
                      <input
                        type="text"
                        value={item.description}
                        onChange={(event) => updateItem(index, { description: event.target.value })}
                        aria-label="Descripción"
                        className={`${inputClass} min-w-0 flex-1`}
                      />
                      <input
                        type="number"
                        inputMode="decimal"
                        min="0"
                        step="0.01"
                        value={Number.isFinite(item.amount) ? item.amount : ''}
                        onChange={(event) => updateItem(index, { amount: Number(event.target.value) })}
                        aria-label="Monto"
                        className={`${inputClass} w-24 sm:w-28 lg:w-32 shrink-0 text-right`}
                      />
                      <button
                        type="button"
                        onClick={() => removeItem(index)}
                        aria-label={`Quitar ${item.description}`}
                        className="shrink-0 lg:order-last lg:w-8 flex justify-center p-1.5 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 rounded-lg"
                      >
                        <X size={16} />
                      </button>
                    </div>
                    <div className="flex items-center gap-2 lg:contents">
                      <select
                        value={item.type}
                        onChange={(event) => changeType(index, event.target.value as QuickType)}
                        aria-label="Tipo"
                        className={`${inputClass} w-28 sm:w-32 lg:w-36 shrink-0`}
                      >
                        {(Object.keys(TYPE_LABELS) as QuickType[]).map((type) => (
                          <option key={type} value={type}>{TYPE_LABELS[type]}</option>
                        ))}
                      </select>
                      <select
                        value={item.category}
                        onChange={(event) => updateItem(index, { category: event.target.value })}
                        aria-label="Categoría"
                        className={`${inputClass} min-w-0 flex-1 lg:flex-none lg:w-56`}
                      >
                        {categories.map((option) => (
                          <option key={option} value={option}>{option}</option>
                        ))}
                      </select>
                    </div>
                  </li>
                );
              })}
            </ul>
            </>
          )}

          {skipped.length > 0 && (
            <p className="text-xs text-amber-600 dark:text-amber-400">
              Sin monto, no lo cargo: {skipped.map((entry) => `«${entry}»`).join(', ')}
            </p>
          )}

          {items.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400">
                Fecha
                <input type="date" value={date} onChange={(event) => setDate(event.target.value)} className={inputClass} />
              </label>
              <div className="ml-auto flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setItems(null);
                    setSkipped([]);
                  }}
                  className="text-sm font-medium px-3 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:hover:bg-zinc-700 dark:text-zinc-200"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={save}
                  disabled={saving || valid.length === 0 || !date}
                  className="text-sm font-medium px-3 py-2 rounded-xl bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 disabled:opacity-40"
                >
                  {saving
                    ? 'Cargando…'
                    : `Cargar ${valid.length} · ${formatCurrency(valid.reduce((sum, item) => sum + item.amount, 0))}`}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
