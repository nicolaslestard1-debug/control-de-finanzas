// Grupos compartidos: viven fuera de `users/…`, con cuentas reales como miembros.
// Acá solo hay lógica pura (sin Firebase). Los saldos se calculan con groups.ts:
// la vista traduce el uid de cada persona a un id de miembro y tu propio uid a ME ("Vos").
import { ME, type Group, type GroupExpense } from './groups';

export const SHARED_MAX_MEMBERS = 20;

export type SharedMember = { name: string };

export type SharedGroupDoc = {
  id: string;
  name: string;
  ownerUid: string;
  memberUids: string[]; // quienes están hoy
  members: Record<string, SharedMember>; // incluye a quienes se fueron, para no perder sus gastos
  inviteOpen: boolean;
  createdAt?: unknown;
};

export type SharedExpenseDoc = {
  id: string;
  groupId: string;
  kind: 'expense' | 'payment';
  description: string;
  amount: number;
  paidBy: string; // uid
  splitAmong: string[]; // uids
  date: string;
  createdBy: string; // uid
  createdAt?: unknown;
};

export function cleanSharedGroup(id: string, data: Record<string, unknown>): SharedGroupDoc {
  const membersRaw = (data.members && typeof data.members === 'object' ? data.members : {}) as Record<string, { name?: unknown }>;
  const members: Record<string, SharedMember> = {};
  for (const [uid, value] of Object.entries(membersRaw)) members[uid] = { name: String(value?.name ?? 'Alguien') };
  return {
    id,
    name: String(data.name ?? 'Grupo'),
    ownerUid: String(data.ownerUid ?? ''),
    memberUids: Array.isArray(data.memberUids) ? (data.memberUids as unknown[]).map(String) : [],
    members,
    inviteOpen: data.inviteOpen === true,
    createdAt: data.createdAt,
  };
}

export function cleanSharedExpense(id: string, groupId: string, data: Record<string, unknown>): SharedExpenseDoc {
  return {
    id,
    groupId,
    kind: data.kind === 'payment' ? 'payment' : 'expense',
    description: String(data.description ?? ''),
    amount: Number(data.amount) || 0,
    paidBy: String(data.paidBy ?? ''),
    splitAmong: Array.isArray(data.splitAmong) ? (data.splitAmong as unknown[]).map(String) : [],
    date: String(data.date ?? ''),
    createdBy: String(data.createdBy ?? ''),
    createdAt: data.createdAt,
  };
}

const toViewId = (uid: string, myUid: string) => (uid === myUid ? ME : uid);
export const fromViewId = (id: string, myUid: string) => (id === ME ? myUid : id);

// Tu persona aparece primero como "Yo"; quienes ya no están quedan al final con "(ya no está)".
export function toViewGroup(doc: SharedGroupDoc, myUid: string): Group {
  const present = doc.memberUids.filter((uid) => uid in doc.members || uid === myUid);
  const ordered = [
    ...present.filter((uid) => uid === myUid),
    ...present.filter((uid) => uid !== myUid),
  ];
  const left = Object.keys(doc.members).filter((uid) => !doc.memberUids.includes(uid));
  return {
    id: doc.id,
    name: doc.name,
    createdAt: doc.createdAt,
    members: [
      ...ordered.map((uid) => ({ id: toViewId(uid, myUid), name: uid === myUid ? 'Yo' : doc.members[uid]?.name ?? 'Alguien' })),
      ...left.map((uid) => ({ id: uid, name: `${doc.members[uid]?.name ?? 'Alguien'} (ya no está)`, left: true })),
    ],
  };
}

export function toViewExpense(doc: SharedExpenseDoc, myUid: string): GroupExpense {
  return {
    id: doc.id,
    groupId: doc.groupId,
    kind: doc.kind,
    description: doc.description,
    amount: doc.amount,
    paidBy: toViewId(doc.paidBy, myUid),
    splitAmong: doc.splitAmong.map((uid) => toViewId(uid, myUid)),
    date: doc.date,
    createdAt: doc.createdAt,
  };
}

// Cualquier miembro carga gastos; los borra quien lo cargó o quien creó el grupo.
export function canDeleteSharedExpense(expense: Pick<SharedExpenseDoc, 'createdBy'>, group: Pick<SharedGroupDoc, 'ownerUid'>, myUid: string): boolean {
  return expense.createdBy === myUid || group.ownerUid === myUid;
}

export function inviteLink(origin: string, groupId: string): string {
  return `${origin}/?unirme=${encodeURIComponent(groupId)}`;
}

// Un id de grupo es un uuid; se acepta solo lo que tenga esa forma (nada de rutas ni símbolos raros).
export function parseJoinParam(search: string): string | null {
  const value = new URLSearchParams(search).get('unirme');
  return value && /^[A-Za-z0-9-]{16,64}$/.test(value) ? value : null;
}

export function cleanMemberName(raw: string | null | undefined): string {
  const name = (raw ?? '').trim().replace(/\s{2,}/g, ' ');
  return (name || 'Sin nombre').slice(0, 40);
}
