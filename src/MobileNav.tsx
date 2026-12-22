import { Plus } from 'lucide-react';
import { APP_TABS, type AppTab } from './AppHeader';

// Phone bottom bar: two sections on each side of the "+"; Grupos moves to the header there.
const MOBILE_TABS = APP_TABS.filter(({ id }) => id !== 'groups');

export function MobileNav({ activeTab, goToTab, openAddSheet }: {
  activeTab: AppTab;
  goToTab: (tab: AppTab) => void;
  openAddSheet: () => void;
}) {
  return (
    <nav aria-label="Secciones" className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md border-t border-zinc-200/70 dark:border-zinc-800 pb-[env(safe-area-inset-bottom)]">
      <div className="grid grid-cols-5 max-w-lg mx-auto">
        {MOBILE_TABS.flatMap(({ id, label, icon: Icon }, index) => {
          const tab = (
            <button
              key={id}
              onClick={() => goToTab(id)}
              aria-current={activeTab === id ? 'page' : undefined}
              className={`flex flex-col items-center gap-1 pt-2.5 pb-2 text-[11px] font-medium transition-colors ${
                activeTab === id ? 'text-emerald-700 dark:text-emerald-400' : 'text-zinc-500 dark:text-zinc-400'
              }`}
            >
              <span className={`flex items-center justify-center w-12 h-7 rounded-full transition-colors ${activeTab === id ? 'bg-emerald-100 dark:bg-emerald-900/40' : ''}`}>
                <Icon size={20} />
              </span>
              {label}
            </button>
          );
          if (index !== 2) return [tab];
          // The "+" sits in the middle slot, raised a little above the bar.
          return [
            <div key="add" className="flex justify-center">
              <button
                onClick={openAddSheet}
                aria-label="Nuevo movimiento"
                className="-mt-5 w-14 h-14 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg shadow-emerald-900/25 ring-4 ring-white dark:ring-zinc-900 flex items-center justify-center active:scale-95 transition-transform"
              >
                <Plus size={28} />
              </button>
            </div>,
            tab,
          ];
        })}
      </div>
    </nav>
  );
}
