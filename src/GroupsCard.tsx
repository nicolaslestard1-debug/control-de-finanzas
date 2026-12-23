import { useEffect, useMemo, useState } from 'react';
import { serverTimestamp } from 'firebase/firestore';
import { ArrowRight, Check, ChevronRight, Copy, Link2, LogOut, Plus, Share2, Trash2, UserPlus, Users, X } from 'lucide-react';
import { formatTransactionDate, localIsoDate } from './dates';
import {
  ME,
  groupBalances,
  memberName,
  myShare,
  parseMemberNames,
  settleUp,
  type Group,
  type GroupExpense,
} from './groups';
import { useGroups } from './useGroups';
import { cleanMapping, planImport, suggestMapping, type Mapping } from './groupMigration';
import { useSharedGroups } from './useSharedGroups';
import {
  addSharedExpense, createSharedGroup, deleteSharedExpense, deleteSharedGroup, importSharedExpenses, leaveSharedGroup, removeSharedMember, setInviteOpen,
  type ApiUser,
} from './sharedGroupsApi';
import {
  canDeleteSharedExpense, fromViewId, inviteLink, toViewExpense, toViewGroup,
  type SharedExpenseDoc, type SharedGroupDoc,
} from './sharedGroups';

type Persist = (path: string, data: Record<string, unknown>, mode?: 'set' | 'update') => Promise<void>;

type Props = {
  user: { uid: string; displayName?: string | null } | null;
  ready: boolean;
  persistSet: Persist;
  persistDelete: (path: string) => Promise<void>;
  formatCurrency: (value: number) => string;
  expenseCategories: string[];
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
};

// Lo que cambia entre un grupo personal (dentro de tu cuenta) y uno compartido (con otras cuentas).
type GroupBackend = {
  saveExpense: (expense: Pick<GroupExpense, 'kind' | 'description' | 'amount' | 'paidBy' | 'splitAmong' | 'date'>) => Promise<void>;
  removeExpense: (id: string) => Promise<void>;
  canRemove: (id: string) => boolean;
  deleteGroup: () => Promise<void>;
};

type SharedInfo = { doc: SharedGroupDoc; expenses: SharedExpenseDoc[]; myUid: string };

type GroupItem = { group: Group; expenses: GroupExpense[]; shared: SharedInfo | null };

const card = 'bg-white dark:bg-zinc-900 rounded-3xl shadow-[0_1px_3px_rgba(16,24,40,0.06)] border border-zinc-200/70 dark:border-zinc-800 p-5 sm:p-6';
const input =
  'w-full px-3 py-2 text-sm bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-zinc-900 dark:focus:ring-zinc-100';
const label = 'block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1';
const primary = 'text-sm font-medium px-3 py-2 rounded-xl bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 disabled:opacity-40';
const secondary =
  'text-sm font-medium px-3 py-2 rounded-xl bg-zinc-100 hover:bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:hover:bg-zinc-700 dark:text-zinc-200';

function createdMs(value: unknown): number {
  if (!value) return 0;
  if (typeof value === 'string') return Date.parse(value) || 0;
  const stamp = value as { toMillis?: () => number; seconds?: number };
  if (typeof stamp.toMillis === 'function') return stamp.toMillis();
  if (typeof stamp.seconds === 'number') return stamp.seconds * 1000;
  return 0;
}

function paymentText(group: Group, from: string, to: string): string {
  if (from === ME) return `Le pagaste a ${memberName(group, to)}`;
  if (to === ME) return `${memberName(group, from)} te pagó`;
  return `${memberName(group, from)} le pagó a ${memberName(group, to)}`;
}

function balanceText(value: number, formatCurrency: (value: number) => string) {
  if (value > 0.009) return { text: `Te deben ${formatCurrency(value)}`, className: 'text-emerald-600 dark:text-emerald-400' };
  if (value < -0.009) return { text: `Debés ${formatCurrency(-value)}`, className: 'text-rose-600 dark:text-rose-400' };
  return { text: 'Están a mano', className: 'text-zinc-500 dark:text-zinc-400' };
}

export default function GroupsCard(props: Props) {
  const { user, ready, persistSet, formatCurrency, showToast } = props;
  const { groups, expenses } = useGroups(user, ready);
  const { groups: sharedDocs, expensesByGroup } = useSharedGroups(user, ready);
  const [creating, setCreating] = useState(false);
  const [shareMode, setShareMode] = useState(false);
  const [name, setName] = useState('');
  const [people, setPeople] = useState('');
  const [openGroupId, setOpenGroupId] = useState<string | null>(null);
  const [importHint, setImportHint] = useState<string | null>(null);

  const myUid = user?.uid ?? '';
  const items = useMemo<GroupItem[]>(() => {
    const personal = groups.map((group) => ({ group, expenses: expenses.filter((expense) => expense.groupId === group.id), shared: null }));
    const shared = sharedDocs.map((doc) => {
      const raw = expensesByGroup[doc.id] ?? [];
      return {
        group: toViewGroup(doc, myUid),
        expenses: raw.map((expense) => toViewExpense(expense, myUid)),
        shared: { doc, expenses: raw, myUid },
      };
    });
    return [...personal, ...shared].sort(
      (a, b) => createdMs(b.group.createdAt) - createdMs(a.group.createdAt) || a.group.name.localeCompare(b.group.name)
    );
  }, [groups, expenses, sharedDocs, expensesByGroup, myUid]);
  const openItem = items.find((item) => item.group.id === openGroupId) ?? null;
  const personalItems = items.filter((item) => !item.shared);

  // Crea un grupo compartido nuevo con el mismo nombre. El grupo personal no se toca.
  const migrate = async (personalId: string) => {
    if (!user) return;
    const original = items.find((item) => item.group.id === personalId);
    if (!original) return;
    try {
      const id = await createSharedGroup(user as ApiUser, original.group.name);
      setImportHint(personalId);
      setOpenGroupId(id);
      showToast('Listo. Invitá a los demás con el link y, cuando se hayan sumado, traé los gastos.');
    } catch (error) {
      console.error('Error creating shared group from personal', error);
      showToast('No se pudo crear el grupo compartido. Probá de nuevo.', 'error');
    }
  };

  const createGroup = async () => {
    if (!user) return;
    const groupName = name.trim();
    if (shareMode) {
      if (!groupName) return;
      try {
        const id = await createSharedGroup(user as ApiUser, groupName);
        setCreating(false);
        setName('');
        setShareMode(false);
        setOpenGroupId(id);
        showToast('Grupo creado. Copiá el link para invitar a los demás.');
      } catch (error) {
        console.error('Error creating shared group', error);
        showToast('No se pudo crear el grupo. Probá de nuevo.', 'error');
      }
      return;
    }
    const names = parseMemberNames(people);
    if (!groupName || names.length === 0) return;
    const id = crypto.randomUUID();
    try {
      await persistSet(`users/${user.uid}/groups/${id}`, {
        name: groupName,
        members: [{ id: ME, name: 'Yo' }, ...names.map((memberName) => ({ id: crypto.randomUUID(), name: memberName }))],
        createdAt: serverTimestamp(),
      });
      setCreating(false);
      setName('');
      setPeople('');
      setOpenGroupId(id);
    } catch (error) {
      console.error('Error creating group', error);
      showToast('No se pudo crear el grupo. Probá de nuevo.', 'error');
    }
  };

  return (
    <div className={card}>
      <div className="flex items-center justify-between gap-2 mb-4">
        <h2 className="text-lg font-semibold flex items-center gap-2">
          <Users size={18} className="text-zinc-500 dark:text-zinc-400" />
          Grupos
        </h2>
        {!creating && (
          <button type="button" onClick={() => setCreating(true)} className="inline-flex items-center gap-1 text-xs font-medium px-3 py-1.5 rounded-lg bg-zinc-100 hover:bg-zinc-200 text-zinc-700 dark:bg-zinc-800 dark:hover:bg-zinc-700 dark:text-zinc-200">
            <Plus size={12} />
            Nuevo grupo
          </button>
        )}
      </div>

      {creating && (
        <form
          aria-label="Nuevo grupo"
          onSubmit={(event) => {
            event.preventDefault();
            createGroup();
          }}
          className="mb-4 space-y-3 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/40 p-3"
        >
          <fieldset>
            <legend className={label}>Tipo de grupo</legend>
            <div className="grid grid-cols-2 gap-2">
              {[
                { value: false, title: 'Solo para mí', hint: 'Anotás los nombres vos' },
                { value: true, title: 'Compartido', hint: 'Invitás con un link' },
              ].map((option) => (
                <button
                  key={option.title}
                  type="button"
                  aria-pressed={shareMode === option.value}
                  onClick={() => setShareMode(option.value)}
                  className={`text-left rounded-xl border px-3 py-2 ${
                    shareMode === option.value
                      ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/20'
                      : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900'
                  }`}
                >
                  <span className="block text-sm font-semibold text-zinc-900 dark:text-zinc-100">{option.title}</span>
                  <span className="block text-xs text-zinc-500 dark:text-zinc-400">{option.hint}</span>
                </button>
              ))}
            </div>
          </fieldset>
          <div>
            <label className={label} htmlFor="group-name">Nombre</label>
            <input id="group-name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Casa, Viaje a Mendoza, Asado" className={input} />
          </div>
          {shareMode ? (
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Al crearlo te damos un link. Cada persona inicia sesión con su cuenta de Google y se suma sola; todos ven los gastos del grupo y cualquiera puede cargar uno.
            </p>
          ) : (
            <div>
              <label className={label} htmlFor="group-people">Con quiénes</label>
              <input id="group-people" value={people} onChange={(event) => setPeople(event.target.value)} placeholder="Juan, Ana, Pedro" className={input} />
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">Separalos con comas. Vos ya estás incluido.</p>
            </div>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setCreating(false)} className={secondary}>Cancelar</button>
            <button type="submit" disabled={!name.trim() || (!shareMode && parseMemberNames(people).length === 0)} className={primary}>Crear grupo</button>
          </div>
        </form>
      )}

      {items.length === 0 && !creating ? (
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          Dividí gastos con otros: los de la casa, un viaje con amigos o el asado del sábado. Anotás quién pagó y la app calcula quién le debe a quién.
        </p>
      ) : (
        <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
          {items.map(({ group, expenses: groupExpenses, shared }) => {
            const balance = groupBalances(group, groupExpenses)[ME] ?? 0;
            const status = balanceText(balance, formatCurrency);
            return (
              <li key={group.id}>
                <button
                  type="button"
                  onClick={() => setOpenGroupId(group.id)}
                  className="w-full py-3 flex items-center justify-between gap-3 text-left"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate flex items-center gap-1.5">
                      <span className="truncate">{group.name}</span>
                      {shared && (
                        <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300 px-2 py-0.5 text-[10px] font-semibold">
                          <Link2 size={10} />
                          Compartido
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                      {group.members.map((member) => (member.id === ME ? 'Vos' : member.name)).join(', ')}
                    </p>
                  </div>
                  <span className={`flex items-center gap-1 text-xs font-semibold whitespace-nowrap ${status.className}`}>
                    {status.text}
                    <ChevronRight size={14} className="text-zinc-400" />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {openItem && (
        <GroupDetail
          {...props}
          group={openItem.group}
          expenses={openItem.expenses}
          shared={openItem.shared}
          personalItems={personalItems}
          importHint={importHint}
          onMigrate={migrate}
          onClose={() => {
            setOpenGroupId(null);
            setImportHint(null);
          }}
        />
      )}
    </div>
  );
}

function GroupDetail({
  user,
  group,
  expenses,
  onClose,
  persistSet,
  persistDelete,
  formatCurrency,
  expenseCategories,
  showToast,
  shared,
  personalItems,
  importHint,
  onMigrate,
}: Props & {
  group: Group;
  expenses: GroupExpense[];
  shared: SharedInfo | null;
  personalItems: { group: Group; expenses: GroupExpense[] }[];
  importHint: string | null;
  onMigrate: (personalId: string) => Promise<void>;
  onClose: () => void;
}) {
  // Quien ya se fue de un grupo compartido sigue en las cuentas, pero no se le pueden cargar gastos nuevos.
  const activeMembers = group.members.filter((member) => !member.left);
  const memberIds = activeMembers.map((member) => member.id);
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [paidBy, setPaidBy] = useState(ME);
  const [splitAmong, setSplitAmong] = useState<string[]>(memberIds);
  const [date, setDate] = useState(localIsoDate());
  const [addToMine, setAddToMine] = useState(false);
  const [category, setCategory] = useState(expenseCategories.includes('Salidas') ? 'Salidas' : expenseCategories[0] ?? 'Otros');
  const [newMember, setNewMember] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmDeleteGroup, setConfirmDeleteGroup] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);

  // Si alguien deja de estar mientras el grupo está abierto, no queda elegido en el formulario.
  useEffect(() => {
    setSplitAmong((current) => current.filter((id) => memberIds.includes(id)));
    setPaidBy((current) => (memberIds.includes(current) ? current : ME));
  }, [memberIds.join(',')]);
  const [confirmMigrate, setConfirmMigrate] = useState(false);

  const myUid = shared?.myUid ?? user?.uid ?? '';
  const isOwner = !!shared && shared.doc.ownerUid === myUid;
  const backend: GroupBackend = shared
    ? {
        saveExpense: (expense) =>
          addSharedExpense(user as ApiUser, group.id, {
            ...expense,
            paidBy: fromViewId(expense.paidBy, myUid),
            splitAmong: expense.splitAmong.map((id) => fromViewId(id, myUid)),
          }),
        removeExpense: (id) => deleteSharedExpense(user as ApiUser, group.id, id),
        canRemove: (id) => {
          const found = shared.expenses.find((expense) => expense.id === id);
          return !!found && canDeleteSharedExpense(found, shared.doc, myUid);
        },
        deleteGroup: () => deleteSharedGroup(user as ApiUser, group.id, shared.expenses.map((expense) => expense.id)),
      }
    : {
        saveExpense: (expense) =>
          persistSet(`users/${user!.uid}/groupExpenses/${crypto.randomUUID()}`, { groupId: group.id, ...expense, createdAt: serverTimestamp() }),
        removeExpense: (id) => persistDelete(`users/${user!.uid}/groupExpenses/${id}`),
        canRemove: () => true,
        deleteGroup: async () => {
          await Promise.all(expenses.map((expense) => persistDelete(`users/${user!.uid}/groupExpenses/${expense.id}`)));
          await persistDelete(`users/${user!.uid}/groups/${group.id}`);
        },
      };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    setSplitAmong((current) => current.filter((id) => memberIds.includes(id)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [memberIds.join('|')]);

  const balance = groupBalances(group, expenses);
  const debts = settleUp(balance);
  const mine = balanceText(balance[ME] ?? 0, formatCurrency);
  const history = [...expenses].sort((a, b) => b.date.localeCompare(a.date) || createdMs(b.createdAt) - createdMs(a.createdAt));
  const parsedAmount = Number(amount.replace(',', '.'));
  const share = splitAmong.includes(ME) && splitAmong.length > 0 && parsedAmount > 0 ? Math.round((parsedAmount / splitAmong.length) * 100) / 100 : 0;

  const toggleSplit = (id: string) => {
    setSplitAmong((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  };

  const addExpense = async () => {
    if (!user || !(parsedAmount > 0) || splitAmong.length === 0 || !date) return;
    setBusy(true);
    const text = description.trim() || 'Gasto';
    try {
      await backend.saveExpense({ kind: 'expense', description: text, amount: parsedAmount, paidBy, splitAmong, date });
      const myPart = myShare({ amount: parsedAmount, splitAmong });
      if (addToMine && myPart > 0) {
        await persistSet(`users/${user.uid}/transactions/${crypto.randomUUID()}`, {
          userId: user.uid,
          type: 'expense',
          amount: myPart,
          category,
          description: `${text} (${group.name})`,
          date,
          createdAt: serverTimestamp(),
        });
      }
      setDescription('');
      setAmount('');
      setPaidBy(ME);
      setSplitAmong(memberIds);
      setAddToMine(false);
      showToast(addToMine && myPart > 0 ? `Gasto agregado. Tu parte (${formatCurrency(myPart)}) quedó en tus gastos.` : 'Gasto agregado al grupo.');
    } catch (error) {
      console.error('Error adding group expense', error);
      showToast('No se pudo agregar el gasto. Probá de nuevo.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const markPaid = async (from: string, to: string, value: number) => {
    if (!user) return;
    try {
      await backend.saveExpense({ kind: 'payment', description: 'Pago', amount: value, paidBy: from, splitAmong: [to], date: localIsoDate() });
      showToast(`Anotado: ${paymentText(group, from, to)} ${formatCurrency(value)}.`);
    } catch (error) {
      console.error('Error recording payment', error);
      showToast('No se pudo anotar el pago. Probá de nuevo.', 'error');
    }
  };

  const removeExpense = async (id: string) => {
    if (!user) return;
    try {
      await backend.removeExpense(id);
      setConfirmDeleteId(null);
    } catch (error) {
      console.error('Error deleting group expense', error);
      showToast('No se pudo borrar. Probá de nuevo.', 'error');
    }
  };

  const addMember = async () => {
    if (!user) return;
    const names = parseMemberNames(newMember).filter(
      (candidate) => !group.members.some((member) => member.name.toLowerCase() === candidate.toLowerCase())
    );
    if (names.length === 0) return;
    const added = names.map((memberName) => ({ id: crypto.randomUUID(), name: memberName }));
    try {
      await persistSet(`users/${user.uid}/groups/${group.id}`, { members: [...group.members, ...added] }, 'update');
      setSplitAmong((current) => [...current, ...added.map((member) => member.id)]);
      setNewMember('');
    } catch (error) {
      console.error('Error adding member', error);
      showToast('No se pudo agregar. Probá de nuevo.', 'error');
    }
  };

  const deleteGroup = async () => {
    if (!user) return;
    try {
      await backend.deleteGroup();
      showToast(`Borré el grupo «${group.name}».`, 'info');
      onClose();
    } catch (error) {
      console.error('Error deleting group', error);
      showToast('No se pudo borrar el grupo. Probá de nuevo.', 'error');
    }
  };

  const leaveGroup = async () => {
    if (!user) return;
    try {
      await leaveSharedGroup(user as ApiUser, group.id);
      showToast(`Saliste del grupo «${group.name}». Tus gastos quedan para que las cuentas sigan cerrando.`, 'info');
      onClose();
    } catch (error) {
      console.error('Error leaving shared group', error);
      showToast('No se pudo salir del grupo. Probá de nuevo.', 'error');
    }
  };

  const removeMember = async (memberId: string) => {
    if (!user || !shared || removing) return;
    const name = memberName(group, memberId);
    setRemoving(true);
    try {
      await removeSharedMember(user as ApiUser, group.id, fromViewId(memberId, myUid));
      setConfirmRemove(null);
      showToast(`Sacaste a ${name} del grupo.`, 'info');
    } catch (error) {
      console.error('Error removing member', error);
      showToast('No se pudo sacar a la persona. Revisá que tengas conexión y probá de nuevo.', 'error');
    } finally {
      setRemoving(false);
    }
  };

  const copyLink = async () => {
    const link = inviteLink(window.location.origin, group.id);
    try {
      await navigator.clipboard.writeText(link);
      showToast('Link copiado. Pasáselo a quien quieras sumar.');
    } catch {
      showToast('No se pudo copiar solo. Seleccioná el link y copialo a mano.', 'info');
    }
  };

  const toggleInvite = async () => {
    if (!user || !shared) return;
    try {
      await setInviteOpen(user as ApiUser, group.id, !shared.doc.inviteOpen);
    } catch (error) {
      console.error('Error toggling invite', error);
      showToast('No se pudo cambiar el link. Probá de nuevo.', 'error');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 backdrop-blur-sm" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Grupo ${group.name}`}
        onClick={(event) => event.stopPropagation()}
        className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto overflow-x-hidden overscroll-x-none bg-white dark:bg-zinc-900 rounded-t-2xl sm:rounded-2xl border border-zinc-200 dark:border-zinc-800 shadow-xl"
      >
        <div className="sticky top-0 z-10 bg-white dark:bg-zinc-900 px-5 pt-5 pb-3 border-b border-zinc-100 dark:border-zinc-800">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-lg font-semibold truncate">{group.name}</h3>
              <p className={`text-sm font-semibold ${mine.className}`}>{mine.text}</p>
            </div>
            <button type="button" onClick={onClose} aria-label="Cerrar" className="p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800">
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="px-5 py-4 space-y-6">
          <section aria-label="Quién le debe a quién">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400 mb-2">Quién le debe a quién</h4>
            {debts.length === 0 ? (
              <p className="text-sm text-zinc-500 dark:text-zinc-400">{expenses.length === 0 ? 'Todavía no hay gastos.' : 'Están todos a mano.'}</p>
            ) : (
              <ul className="space-y-2">
                {debts.map((debt) => (
                  <li key={`${debt.from}-${debt.to}`} className="flex items-center justify-between gap-2 rounded-xl bg-zinc-50 dark:bg-zinc-800/40 px-3 py-2">
                    <span className="text-sm text-zinc-800 dark:text-zinc-200 flex items-center gap-1.5 min-w-0 flex-wrap">
                      <strong className="font-semibold">{memberName(group, debt.from)}</strong>
                      <ArrowRight size={14} className="text-zinc-400 shrink-0" />
                      <strong className="font-semibold">{memberName(group, debt.to)}</strong>
                      <span className="font-semibold">{formatCurrency(debt.amount)}</span>
                    </span>
                    {!memberIds.includes(debt.from) || !memberIds.includes(debt.to) ? null : <button
                      type="button"
                      onClick={() => markPaid(debt.from, debt.to, debt.amount)}
                      className="shrink-0 inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white"
                    >
                      <Check size={12} />
                      Pagado
                    </button>}
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-label="Agregar gasto">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400 mb-2">Agregar gasto</h4>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                addExpense();
              }}
              className="space-y-3"
            >
              <div className="grid grid-cols-[1fr_auto] gap-2">
                <div>
                  <label className={label} htmlFor="group-expense-desc">Qué</label>
                  <input id="group-expense-desc" value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Carne, nafta, expensas" className={input} />
                </div>
                <div className="w-28">
                  <label className={label} htmlFor="group-expense-amount">Monto</label>
                  <input id="group-expense-amount" type="number" inputMode="decimal" min="0" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} className={`${input} text-right`} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className={label} htmlFor="group-expense-payer">Pagó</label>
                  <select id="group-expense-payer" value={paidBy} onChange={(event) => setPaidBy(event.target.value)} className={input}>
                    {activeMembers.map((member) => (
                      <option key={member.id} value={member.id}>{memberName(group, member.id)}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={label} htmlFor="group-expense-date">Fecha</label>
                  <input id="group-expense-date" type="date" value={date} onChange={(event) => setDate(event.target.value)} className={input} />
                </div>
              </div>
              <fieldset>
                <legend className={label}>Entre</legend>
                <div className="flex flex-wrap gap-2">
                  {activeMembers.map((member) => {
                    const selected = splitAmong.includes(member.id);
                    return (
                      <button
                        key={member.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => toggleSplit(member.id)}
                        className={`text-xs font-medium px-3 py-1.5 rounded-full border ${
                          selected
                            ? 'bg-zinc-900 border-zinc-900 text-white dark:bg-zinc-100 dark:border-zinc-100 dark:text-zinc-900'
                            : 'bg-white border-zinc-200 text-zinc-600 dark:bg-zinc-950 dark:border-zinc-700 dark:text-zinc-300'
                        }`}
                      >
                        {memberName(group, member.id)}
                      </button>
                    );
                  })}
                </div>
                {parsedAmount > 0 && splitAmong.length > 0 && (
                  <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                    {formatCurrency(Math.round((parsedAmount / splitAmong.length) * 100) / 100)} cada uno.
                  </p>
                )}
              </fieldset>
              {share > 0 && (
                <div className="rounded-xl bg-zinc-50 dark:bg-zinc-800/40 p-3 space-y-2">
                  <label className="flex items-center gap-2 text-sm text-zinc-700 dark:text-zinc-300">
                    <input type="checkbox" checked={addToMine} onChange={(event) => setAddToMine(event.target.checked)} className="rounded" />
                    Anotar mi parte ({formatCurrency(share)}) en mis gastos
                  </label>
                  {addToMine && (
                    <select aria-label="Categoría de mi parte" value={category} onChange={(event) => setCategory(event.target.value)} className={input}>
                      {expenseCategories.map((option) => (
                        <option key={option} value={option}>{option}</option>
                      ))}
                    </select>
                  )}
                </div>
              )}
              <div className="flex justify-end">
                <button type="submit" disabled={busy || !(parsedAmount > 0) || splitAmong.length === 0 || !date} className={primary}>
                  {busy ? 'Agregando…' : 'Agregar gasto'}
                </button>
              </div>
            </form>
          </section>

          <section aria-label="Movimientos del grupo">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400 mb-2">Movimientos</h4>
            {history.length === 0 ? (
              <p className="text-sm text-zinc-500 dark:text-zinc-400">Acá van a aparecer los gastos y los pagos.</p>
            ) : (
              <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {history.map((expense) => (
                  <li key={expense.id} className="py-2.5 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100 truncate">
                        {expense.kind === 'payment'
                          ? paymentText(group, expense.paidBy, expense.splitAmong[0] ?? '')
                          : expense.description}
                      </p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        {formatTransactionDate(expense.date)}
                        {expense.kind === 'expense' &&
                          ` · Pagó ${memberName(group, expense.paidBy)} · ${
                            expense.splitAmong.length === activeMembers.length ? 'entre todos' : `entre ${expense.splitAmong.length}`
                          }`}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className={`text-sm font-semibold ${expense.kind === 'payment' ? 'text-emerald-600 dark:text-emerald-400' : 'text-zinc-900 dark:text-zinc-100'}`}>
                        {formatCurrency(expense.amount)}
                      </span>
                      {!backend.canRemove(expense.id) ? null : confirmDeleteId === expense.id ? (
                        <>
                          <button type="button" onClick={() => setConfirmDeleteId(null)} className="text-xs px-2 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800">No</button>
                          <button type="button" onClick={() => removeExpense(expense.id)} className="text-xs px-2 py-1 rounded-lg bg-rose-600 text-white">Borrar</button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(expense.id)}
                          aria-label={`Borrar ${expense.description}`}
                          className="p-1 text-zinc-400 hover:text-rose-600 rounded-lg"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-label="Personas" className="space-y-2">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">Personas</h4>
            <ul className="space-y-1">
              {group.members.map((member) => {
                const value = balance[member.id] ?? 0;
                const name = memberName(group, member.id);
                const removable = isOwner && member.id !== ME && !member.left;
                return (
                  <li key={member.id} className="text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-zinc-800 dark:text-zinc-200 mr-auto">{name}</span>
                      <span className={value > 0.009 ? 'text-emerald-600 dark:text-emerald-400' : value < -0.009 ? 'text-rose-600 dark:text-rose-400' : 'text-zinc-500'}>
                        {value > 0.009 ? `+${formatCurrency(value)}` : value < -0.009 ? `-${formatCurrency(-value)}` : 'a mano'}
                      </span>
                      {removable && (
                        <button type="button" onClick={() => setConfirmRemove(member.id)} aria-label={`Sacar a ${name}`} className="text-xs font-medium text-rose-600 hover:text-rose-700 dark:text-rose-400">
                          Sacar
                        </button>
                      )}
                    </div>
                    {removable && confirmRemove === member.id && (
                      <div className="mt-2 rounded-xl bg-rose-50 dark:bg-rose-950/30 p-3 space-y-2">
                        <p className="text-zinc-700 dark:text-zinc-200">
                          ¿Sacar a {name} del grupo? Deja de verlo, y sus gastos quedan para que las cuentas sigan cerrando.
                        </p>
                        {Math.abs(value) > 0.009 && (
                          <p className="text-rose-700 dark:text-rose-300">
                            Todavía tiene cuentas pendientes y después no vas a poder anotar ese pago. Conviene saldarlas antes.
                          </p>
                        )}
                        {shared?.doc.inviteOpen && (
                          <p className="text-zinc-600 dark:text-zinc-300">El link está abierto: podría volver a sumarse. Si no querés, cerralo más abajo.</p>
                        )}
                        <div className="flex gap-2 justify-end">
                          <button type="button" onClick={() => setConfirmRemove(null)} className={secondary}>No</button>
                          <button type="button" disabled={removing} onClick={() => removeMember(member.id)} className="text-sm font-medium px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white disabled:opacity-40">Sí, sacar</button>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
            {!shared && <form
              onSubmit={(event) => {
                event.preventDefault();
                addMember();
              }}
              className="flex gap-2"
            >
              <input value={newMember} onChange={(event) => setNewMember(event.target.value)} placeholder="Sumar a alguien" aria-label="Sumar persona" className={`${input} min-w-0 flex-1`} />
              <button type="submit" disabled={!newMember.trim()} aria-label="Agregar persona" className={`${secondary} shrink-0 inline-flex items-center gap-1`}>
                <UserPlus size={14} />
              </button>
            </form>}
          </section>

          {shared && (
            <section aria-label="Invitar" className="space-y-2">
              <h4 className="text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">Invitar con un link</h4>
              {shared.doc.inviteOpen ? (
                <>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Quien abra el link e inicie sesión con su cuenta de Google se suma al grupo y ve los gastos y los nombres de todos.
                  </p>
                  <div className="flex gap-2">
                    <input
                      readOnly
                      aria-label="Link de invitación"
                      value={inviteLink(window.location.origin, group.id)}
                      onFocus={(event) => event.currentTarget.select()}
                      className={`${input} min-w-0 flex-1 text-xs`}
                    />
                    <button type="button" onClick={copyLink} className={`${secondary} shrink-0 inline-flex items-center gap-1`}>
                      <Copy size={14} />
                      Copiar
                    </button>
                  </div>
                </>
              ) : (
                <p className="text-xs text-zinc-500 dark:text-zinc-400">El link está cerrado: nadie más puede sumarse.</p>
              )}
              {isOwner && (
                <button type="button" onClick={toggleInvite} className="text-xs font-medium text-zinc-600 hover:text-zinc-900 dark:text-zinc-300 dark:hover:text-zinc-100 underline">
                  {shared.doc.inviteOpen ? 'Cerrar el link' : 'Volver a abrir el link'}
                </button>
              )}
            </section>
          )}

          {shared && user && personalItems.length > 0 && (
            <ImportSection
              user={user as ApiUser}
              shared={shared}
              group={group}
              personalItems={personalItems}
              hint={importHint}
              formatCurrency={formatCurrency}
              showToast={showToast}
            />
          )}

          <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 space-y-3">
            {!shared && (confirmMigrate ? (
              <div className="space-y-2">
                <p className="text-sm text-zinc-600 dark:text-zinc-300">
                  Se crea un grupo compartido nuevo con el mismo nombre, para invitar a los demás con un link. Este grupo y sus gastos quedan como están; después podés traer los gastos al nuevo.
                </p>
                <div className="flex gap-2 justify-end">
                  <button type="button" onClick={() => setConfirmMigrate(false)} className={secondary}>No</button>
                  <button type="button" onClick={() => onMigrate(group.id)} className={primary}>Sí, crear el compartido</button>
                </div>
              </div>
            ) : (
              <button type="button" onClick={() => setConfirmMigrate(true)} className="inline-flex items-center gap-1 text-xs font-medium text-zinc-700 hover:text-zinc-900 dark:text-zinc-300 dark:hover:text-zinc-100">
                <Share2 size={12} />
                Pasar a compartido
              </button>
            ))}
            {shared && !isOwner && (
              confirmLeave ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm text-zinc-600 dark:text-zinc-300 mr-auto">¿Salir del grupo? Tus gastos quedan para que las cuentas sigan cerrando.</span>
                  <button type="button" onClick={() => setConfirmLeave(false)} className={secondary}>No</button>
                  <button type="button" onClick={leaveGroup} className="text-sm font-medium px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white">Sí, salir</button>
                </div>
              ) : (
                <button type="button" onClick={() => setConfirmLeave(true)} className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:text-rose-700 dark:text-rose-400">
                  <LogOut size={12} />
                  Salir del grupo
                </button>
              )
            )}
            {(!shared || isOwner) && (confirmDeleteGroup ? (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm text-zinc-600 dark:text-zinc-300 mr-auto">
                  {shared ? '¿Borrar el grupo y todos sus movimientos para todos los miembros? Los gastos personales de cada uno no se tocan.' : '¿Borrar el grupo y todos sus movimientos? Tus gastos personales no se tocan.'}
                </span>
                <button type="button" onClick={() => setConfirmDeleteGroup(false)} className={secondary}>No</button>
                <button type="button" onClick={deleteGroup} className="text-sm font-medium px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white">Sí, borrar</button>
              </div>
            ) : (
              <button type="button" onClick={() => setConfirmDeleteGroup(true)} className="text-xs font-medium text-rose-600 hover:text-rose-700 dark:text-rose-400">
                Borrar grupo
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// Trae los gastos de un grupo personal a este grupo compartido. Solo suma; no borra ni cambia nada del grupo personal.
function ImportSection({
  user, shared, group, personalItems, hint, formatCurrency, showToast,
}: {
  user: ApiUser;
  shared: SharedInfo;
  group: Group;
  personalItems: { group: Group; expenses: GroupExpense[] }[];
  hint: string | null;
  formatCurrency: (value: number) => string;
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}) {
  const initial = () =>
    (hint && personalItems.find((item) => item.group.id === hint)?.group.id) ||
    personalItems.find((item) => item.group.name.trim().toLowerCase() === group.name.trim().toLowerCase())?.group.id ||
    '';
  const [open, setOpen] = useState(!!hint);
  const [personalId, setPersonalId] = useState<string>(initial);
  const [mapping, setMapping] = useState<Mapping>({});
  const [busy, setBusy] = useState(false);

  const personal = personalItems.find((item) => item.group.id === personalId) ?? null;
  const others = group.members.filter((member) => member.id !== ME && !member.left);

  // Al elegir el grupo personal se proponen las cuentas cuyo nombre coincide.
  useEffect(() => {
    setMapping(personal ? suggestMapping(personal.group, group) : {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [personalId, shared.doc.memberUids.join(',')]);

  const plan = useMemo(
    () => (personal ? planImport({ personal: personal.group, expenses: personal.expenses, shared: shared.doc, existing: shared.expenses, mapping, myUid: shared.myUid }) : null),
    [personal, shared.doc, shared.expenses, mapping, shared.myUid],
  );

  const assign = (memberId: string, uid: string) => {
    // Una cuenta no puede ser dos nombres: si ya la tenía otro, queda sin asignar.
    const next: Mapping = { ...mapping };
    if (uid) for (const key of Object.keys(next)) if (next[key] === uid) next[key] = '';
    next[memberId] = uid;
    setMapping(cleanMapping(next));
  };

  const run = async () => {
    if (!plan || plan.docs.length === 0 || busy) return;
    setBusy(true);
    try {
      await importSharedExpenses(user, group.id, plan.docs);
      showToast(`Se trajeron ${plan.docs.length} gastos al grupo.`);
    } catch (error) {
      console.error('Error importing expenses', error);
      showToast('No se pudieron traer todos los gastos. Probá de nuevo: los que ya pasaron no se repiten.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label="Traer gastos" className="space-y-2">
      <h4 className="text-xs font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">Traer los gastos de un grupo personal</h4>
      {!open ? (
        <button type="button" onClick={() => setOpen(true)} className={secondary}>Traer gastos…</button>
      ) : (
        <div className="space-y-3">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Los demás tienen que haberse sumado antes con el link. Se copian los gastos y el grupo personal queda igual.
          </p>
          <div>
            <label className={label} htmlFor="import-personal">Grupo personal</label>
            <select id="import-personal" value={personalId} onChange={(event) => setPersonalId(event.target.value)} className={input}>
              <option value="">Elegí un grupo…</option>
              {personalItems.map((item) => (
                <option key={item.group.id} value={item.group.id}>{item.group.name}</option>
              ))}
            </select>
          </div>
          {personal && plan && (
            <>
              {personal.group.members.filter((member) => member.id !== ME).length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs text-zinc-600 dark:text-zinc-300">¿Quién es cada persona?</p>
                  {personal.group.members.filter((member) => member.id !== ME).map((member) => (
                    <div key={member.id} className="flex items-center gap-2">
                      <span className="text-sm text-zinc-800 dark:text-zinc-200 w-28 shrink-0 truncate">{member.name}</span>
                      <select
                        aria-label={`Cuenta de ${member.name}`}
                        value={mapping[member.id] ?? ''}
                        onChange={(event) => assign(member.id, event.target.value)}
                        className={`${input} min-w-0 flex-1`}
                      >
                        <option value="">No traer sus gastos</option>
                        {others.map((other) => (
                          <option key={other.id} value={other.id}>{other.name}</option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              )}
              <div className="rounded-xl bg-zinc-50 dark:bg-zinc-800/50 p-3 text-xs text-zinc-600 dark:text-zinc-300 space-y-1" aria-live="polite">
                <p>Se traerían <strong>{plan.docs.length}</strong> de {plan.total} gastos.</p>
                {plan.noAccount > 0 && <p>{plan.noAccount} quedan afuera porque incluyen a alguien sin cuenta asignada.</p>}
                {plan.alreadyThere > 0 && <p>{plan.alreadyThere} ya estaban traídos.</p>}
                {plan.invalid > 0 && <p>{plan.invalid} tienen un monto o una fecha que no se puede copiar.</p>}
                {plan.docs.length > 0 && (
                  <ul className="pt-1">
                    {plan.balances.map((item) => {
                      const text = balanceText(item.value, formatCurrency);
                      return (
                        <li key={item.id} className="flex justify-between">
                          <span>{item.id === ME ? 'Vos' : item.name}</span>
                          <span className={text.className}>{text.text}</span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
              <button type="button" onClick={run} disabled={plan.docs.length === 0 || busy} className={primary}>
                {busy ? 'Trayendo…' : `Traer ${plan.docs.length} gastos`}
              </button>
            </>
          )}
        </div>
      )}
    </section>
  );
}
