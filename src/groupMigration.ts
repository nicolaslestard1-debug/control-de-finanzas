// Traer los gastos de un grupo personal a un grupo compartido. Solo cálculos: no escribe nada.
// En un grupo personal las demás personas son nombres; en uno compartido son cuentas. Para copiar
// los gastos hay que decir qué cuenta es cada nombre (`mapping`: id del nombre → uid de la cuenta).
import { ME, groupBalances, type Group, type GroupExpense } from './groups';
import { toViewExpense, toViewGroup, type SharedExpenseDoc, type SharedGroupDoc } from './sharedGroups';

export type ImportDoc = Pick<SharedExpenseDoc, 'id' | 'kind' | 'description' | 'amount' | 'paidBy' | 'splitAmong' | 'date'>;

export type Mapping = Record<string, string>; // '' = no traer sus gastos

export type ImportPlan = {
  docs: ImportDoc[];
  total: number; // gastos del grupo personal
  alreadyThere: number; // ya copiados antes
  noAccount: number; // incluyen a alguien sin cuenta asignada
  invalid: number; // monto o fecha que no sirven
  balances: { id: string; name: string; value: number }[]; // cómo quedarían las cuentas del grupo compartido
};

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const MAX_DESCRIPTION = 200;

// Mismo id para el mismo gasto: si se vuelve a traer, no se duplica.
export function importId(personalGroupId: string, expenseId: string): string {
  return `mig-${personalGroupId}-${expenseId}`.replace(/[^A-Za-z0-9_-]/g, '_');
}

const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

// Una misma cuenta no puede ser dos nombres a la vez: se queda con el primero.
export function cleanMapping(mapping: Mapping): Mapping {
  const used = new Set<string>();
  const out: Mapping = {};
  for (const [memberId, uid] of Object.entries(mapping)) {
    if (!uid || used.has(uid)) {
      out[memberId] = '';
      continue;
    }
    used.add(uid);
    out[memberId] = uid;
  }
  return out;
}

// Propone una cuenta cuando el nombre coincide con claridad (por ejemplo «Ana» y «Ana Pérez»).
export function suggestMapping(personal: Group, shared: Group): Mapping {
  const candidates = shared.members.filter((member) => member.id !== ME && !member.left);
  const mapping: Mapping = {};
  for (const member of personal.members) {
    if (member.id === ME) continue;
    const wanted = plain(member.name);
    const matches = candidates.filter((candidate) => {
      const name = plain(candidate.name);
      return wanted !== '' && (name === wanted || name.startsWith(`${wanted} `));
    });
    mapping[member.id] = matches.length === 1 ? matches[0].id : '';
  }
  return cleanMapping(mapping);
}

export function planImport(input: {
  personal: Group;
  expenses: GroupExpense[];
  shared: SharedGroupDoc;
  existing: SharedExpenseDoc[];
  mapping: Mapping;
  myUid: string;
}): ImportPlan {
  const { personal, expenses, shared, existing, myUid } = input;
  const mapping = cleanMapping(input.mapping);
  const present = new Set(shared.memberUids);
  const known = new Set(existing.map((expense) => expense.id));
  const toUid = (id: string): string | null => {
    const uid = id === ME ? myUid : mapping[id];
    return uid && present.has(uid) ? uid : null;
  };

  const docs: ImportDoc[] = [];
  let alreadyThere = 0;
  let noAccount = 0;
  let invalid = 0;

  for (const expense of expenses) {
    if (expense.groupId !== personal.id) continue;
    const id = importId(personal.id, expense.id);
    if (known.has(id)) {
      alreadyThere += 1;
      continue;
    }
    const amount = Number(expense.amount);
    const splitIds = [...new Set(expense.splitAmong)];
    if (!(amount > 0) || !Number.isFinite(amount) || !ISO_DAY.test(expense.date) || splitIds.length === 0) {
      invalid += 1;
      continue;
    }
    const paidBy = toUid(expense.paidBy);
    const splitAmong = splitIds.map(toUid);
    if (!paidBy || splitAmong.some((uid) => !uid)) {
      noAccount += 1;
      continue;
    }
    docs.push({
      id,
      kind: expense.kind === 'payment' ? 'payment' : 'expense',
      description: expense.description.slice(0, MAX_DESCRIPTION),
      amount: Math.round(amount * 100) / 100,
      paidBy,
      splitAmong: splitAmong as string[],
      date: expense.date,
    });
  }
  docs.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));

  const view = toViewGroup(shared, myUid);
  const all = [
    ...existing.map((expense) => toViewExpense(expense, myUid)),
    ...docs.map((doc) => toViewExpense({ ...doc, groupId: shared.id, createdBy: myUid }, myUid)),
  ];
  const balance = groupBalances(view, all);
  const balances = view.members
    .filter((member) => !member.left || Math.abs(balance[member.id] ?? 0) > 0.009)
    .map((member) => ({ id: member.id, name: member.name, value: balance[member.id] ?? 0 }));

  return { docs, total: expenses.filter((e) => e.groupId === personal.id).length, alreadyThere, noAccount, invalid, balances };
}
