export const ME = 'me';

export type GroupMember = { id: string; name: string; left?: boolean };

export type Group = {
  id: string;
  name: string;
  members: GroupMember[];
  createdAt?: unknown;
};

// A "payment" is someone paying back: paidBy gave the money to splitAmong[0].
export type GroupExpense = {
  id: string;
  groupId: string;
  kind: 'expense' | 'payment';
  description: string;
  amount: number;
  paidBy: string;
  splitAmong: string[];
  date: string;
  createdAt?: unknown;
};

export type Debt = { from: string; to: string; amount: number };

const round = (value: number) => Math.round(value * 100) / 100;

// Positive balance: the group owes this person. Negative: this person owes the group.
export function groupBalances(group: Group, expenses: GroupExpense[]): Record<string, number> {
  const ids = new Set(group.members.map((member) => member.id));
  const balance: Record<string, number> = Object.fromEntries(group.members.map((member) => [member.id, 0]));
  for (const expense of expenses) {
    const amount = Number(expense.amount);
    if (!(amount > 0) || !ids.has(expense.paidBy)) continue;
    const participants = expense.splitAmong.filter((id) => ids.has(id));
    if (participants.length === 0) continue;
    const share = amount / participants.length;
    balance[expense.paidBy] += amount;
    for (const id of participants) balance[id] -= share;
  }
  for (const id of Object.keys(balance)) balance[id] = round(balance[id]);
  return balance;
}

// Greedy match of the biggest debtor with the biggest creditor keeps the
// number of transfers at most members - 1.
export function settleUp(balance: Record<string, number>): Debt[] {
  const debtors = Object.entries(balance).filter(([, value]) => value < -0.009).map(([id, value]) => ({ id, value: -value }));
  const creditors = Object.entries(balance).filter(([, value]) => value > 0.009).map(([id, value]) => ({ id, value }));
  debtors.sort((a, b) => b.value - a.value);
  creditors.sort((a, b) => b.value - a.value);
  const debts: Debt[] = [];
  let d = 0;
  let c = 0;
  while (d < debtors.length && c < creditors.length) {
    const amount = round(Math.min(debtors[d].value, creditors[c].value));
    if (amount > 0) debts.push({ from: debtors[d].id, to: creditors[c].id, amount });
    debtors[d].value = round(debtors[d].value - amount);
    creditors[c].value = round(creditors[c].value - amount);
    if (debtors[d].value <= 0.009) d += 1;
    if (creditors[c].value <= 0.009) c += 1;
  }
  return debts;
}

export function myShare(expense: Pick<GroupExpense, 'amount' | 'splitAmong'>): number {
  if (!expense.splitAmong.includes(ME) || expense.splitAmong.length === 0) return 0;
  return round(Number(expense.amount) / expense.splitAmong.length);
}

export function parseMemberNames(text: string): string[] {
  const seen = new Set<string>();
  const names: string[] = [];
  for (const raw of text.split(/[,;\n]+|\s+y\s+/i)) {
    const name = raw.trim().replace(/\s{2,}/g, ' ');
    const key = name.toLowerCase();
    if (!name || key === 'yo' || key === 'vos' || seen.has(key)) continue;
    seen.add(key);
    names.push(name.charAt(0).toUpperCase() + name.slice(1));
  }
  return names;
}

export function memberName(group: Group, id: string): string {
  if (id === ME) return 'Vos';
  return group.members.find((member) => member.id === id)?.name ?? 'Alguien';
}
