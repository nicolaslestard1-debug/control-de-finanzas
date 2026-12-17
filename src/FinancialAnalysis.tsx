import { useState, useMemo } from 'react';
import { PiggyBank, BarChart3 } from 'lucide-react';
import { getGroupedCategory, type Transaction, type TransactionType } from './categories';

export const FinancialAnalysis = ({ transactions, balance, periodLabel, expandedBox }: { transactions: Transaction[], balance: number, periodLabel: string, expandedBox: TransactionType | 'balance' | null }) => {
  const [expenseMetric, setExpenseMetric] = useState<'amount' | 'count'>('amount');

  const analysis = useMemo(() => {
    const expenses = transactions.filter(t => t.type === 'expense');
    const refunds = transactions.filter(t => t.type === 'refund');
    const incomes = transactions.filter(t => t.type === 'income');
    const savings = transactions.filter(t => t.type === 'saving');
    
    const totalExpenses = expenses.reduce((sum, t) => sum + t.amount, 0) - refunds.reduce((sum, t) => sum + t.amount, 0);
    const totalIncomes = incomes.reduce((sum, t) => sum + t.amount, 0);
    const totalSavings = savings.reduce((sum, t) => sum + t.amount, 0);

    const getCategoriesData = (txs: Transaction[]) => {
      const amounts: Record<string, number> = {};
      const counts: Record<string, number> = {};
      
      txs.forEach(t => {
        const categoryName = getGroupedCategory(t.category, t.type, t.description);
        amounts[categoryName] = (amounts[categoryName] || 0) + t.amount;
        counts[categoryName] = (counts[categoryName] || 0) + 1;
      });
      
      return { amounts, counts };
    };

    const expenseData = getCategoriesData(expenses);
    const topExpenseByAmount = Object.entries(expenseData.amounts).sort((a, b) => b[1] - a[1])[0];
    const topExpenseByCount = Object.entries(expenseData.counts).sort((a, b) => b[1] - a[1])[0];

    const savingData = getCategoriesData(savings);
    const topSaving = Object.entries(savingData.amounts).sort((a, b) => b[1] - a[1])[0];

    const tips = [];
    
    if (!expandedBox || expandedBox === 'balance') {
      if (totalIncomes > 0) {
        const ratio = totalExpenses / totalIncomes;
        if (ratio > 1) tips.push("Tus gastos superan tus ingresos. Revisa si es un mes excepcional o si necesitas ajustar tu presupuesto.");
        else if (ratio > 0.7) tips.push("Estás gastando una gran parte de tus ingresos. Intenta reducir gastos variables.");
        else if (ratio < 0.3) tips.push("¡Excelente control! Tu nivel de gasto es muy bajo respecto a tus ingresos.");
      }
      if (totalSavings > 0) tips.push(`Has ahorrado el ${((totalSavings / (totalIncomes || 1)) * 100).toFixed(1)}% de tus ingresos.`);
      else if (balance > 50000) tips.push("Tienes capital ocioso. Considera opciones de inversión para que no pierda valor.");
    } else if (expandedBox === 'expense') {
      if (topExpenseByAmount) tips.push(`Tu mayor gasto monetario es "${topExpenseByAmount[0]}".`);
      if (topExpenseByCount) tips.push(`"${topExpenseByCount[0]}" es tu categoría más frecuente (${topExpenseByCount[1]} veces).`);
      if (totalExpenses > totalIncomes && totalIncomes > 0) tips.push("Alerta: Estás gastando más de lo que ingresas en este periodo.");
    } else if (expandedBox === 'saving') {
      if (totalSavings > 0) {
        tips.push(`Has sumado ${new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' }).format(totalSavings)} a tus ahorros.`);
        if (topSaving) tips.push(`Tu principal destino de ahorro es "${topSaving[0]}".`);
      } else {
        tips.push("No has registrado ahorros en este periodo. ¡Incluso montos pequeños suman a largo plazo!");
      }
    } else if (expandedBox === 'income') {
      if (totalIncomes > 0) tips.push(`Has recibido un total de ${new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' }).format(totalIncomes)}.`);
      if (totalSavings > 0) tips.push(`Destinaste el ${((totalSavings / totalIncomes) * 100).toFixed(1)}% de tus ingresos al ahorro.`);
    }

    if (tips.length === 0) tips.push("Sigue registrando tus movimientos para obtener consejos personalizados.");

    return {
      totalExpenses: Math.max(0, totalExpenses),
      totalIncomes,
      topExpenseByAmount,
      topExpenseByCount,
      topSaving,
      tips
    };
  }, [transactions, balance, expandedBox]);

  const getTitle = () => {
    if (!expandedBox || expandedBox === 'balance') return "Análisis General";
    if (expandedBox === 'expense') return "Análisis de Gastos";
    if (expandedBox === 'saving') return "Análisis de Ahorros";
    if (expandedBox === 'income') return "Análisis de Ingresos";
    return "Análisis y Consejos";
  };

  return (
    <div className="bg-white dark:bg-zinc-900 rounded-3xl shadow-[0_1px_3px_rgba(16,24,40,0.06)] border border-zinc-200/70 dark:border-zinc-800 p-6">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-2">
          <BarChart3 size={20} className="text-violet-500 dark:text-violet-400" />
          <h2 className="text-lg font-semibold">{getTitle()}</h2>
        </div>
        {expandedBox === 'expense' && (
          <div className="flex bg-zinc-100 dark:bg-zinc-800 p-1 rounded-lg">
            <button 
              onClick={() => setExpenseMetric('amount')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-all ${expenseMetric === 'amount' ? 'bg-white dark:bg-zinc-700 shadow-sm text-zinc-900 dark:text-zinc-100' : 'text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300'}`}
            >
              Por Monto
            </button>
            <button 
              onClick={() => setExpenseMetric('count')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-all ${expenseMetric === 'count' ? 'bg-white dark:bg-zinc-700 shadow-sm text-zinc-900 dark:text-zinc-100' : 'text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300'}`}
            >
              Por Frecuencia
            </button>
          </div>
        )}
      </div>
      
      <div className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-4 bg-zinc-50 dark:bg-zinc-800/50 rounded-xl border border-zinc-100 dark:border-zinc-800">
            <p className="text-xs font-bold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider mb-1">
              {expandedBox === 'saving' ? 'Ahorro del Periodo' : expandedBox === 'income' ? 'Ingresos del Periodo' : 'Estado del Periodo'} ({periodLabel})
            </p>
            <div className="text-sm text-zinc-700 dark:text-zinc-300">
              {expandedBox === 'saving' ? (
                <p>Total ahorrado: <span className="font-bold text-zinc-900 dark:text-zinc-100">{new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' }).format(transactions.filter(t => t.type === 'saving').reduce((s, t) => s + t.amount, 0))}</span></p>
              ) : expandedBox === 'income' ? (
                <p>Total ingresos: <span className="font-bold text-zinc-900 dark:text-zinc-100">{new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' }).format(analysis.totalIncomes)}</span></p>
              ) : analysis.totalIncomes > 0 ? (
                <p>Has gastado un <span className="font-bold text-zinc-900 dark:text-zinc-100">{((analysis.totalExpenses / analysis.totalIncomes) * 100).toFixed(1)}%</span> de tus ingresos.</p>
              ) : (
                <span className="text-zinc-500 italic">Sin ingresos registrados.</span>
              )}
            </div>
          </div>
          
          <div className="p-4 bg-zinc-50 dark:bg-zinc-800/50 rounded-xl border border-zinc-100 dark:border-zinc-800">
            <p className="text-xs font-bold text-zinc-500 dark:text-zinc-400 uppercase tracking-wider mb-1">
              {expandedBox === 'saving' ? 'Principal Destino' : expandedBox === 'expense' ? (expenseMetric === 'amount' ? 'Principal Gasto' : 'Gasto más Activo') : 'Principal Gasto'}
            </p>
            <div className="text-sm text-zinc-700 dark:text-zinc-300">
              {expandedBox === 'saving' ? (
                analysis.topSaving ? <span className="font-bold text-zinc-900 dark:text-zinc-100">{analysis.topSaving[0]}</span> : 'N/A'
              ) : expandedBox === 'expense' ? (
                expenseMetric === 'amount' ? (
                  analysis.topExpenseByAmount ? <span className="font-bold text-zinc-900 dark:text-zinc-100">{analysis.topExpenseByAmount[0]}</span> : 'N/A'
                ) : (
                  analysis.topExpenseByCount ? <span className="font-bold text-zinc-900 dark:text-zinc-100">{analysis.topExpenseByCount[0]} ({analysis.topExpenseByCount[1]} veces)</span> : 'N/A'
                )
              ) : (
                analysis.topExpenseByAmount ? <span className="font-bold text-zinc-900 dark:text-zinc-100">{analysis.topExpenseByAmount[0]}</span> : 'N/A'
              )}
            </div>
          </div>
        </div>

        <div className="bg-violet-50 dark:bg-violet-900/20 p-4 rounded-xl border border-violet-100 dark:border-violet-800/50">
          <h3 className="text-sm font-bold text-violet-700 dark:text-violet-300 mb-2 flex items-center gap-2">
            <PiggyBank size={16} />
            Consejos y Observaciones
          </h3>
          <ul className="space-y-2">
            {analysis.tips.map((tip, i) => (
              <li key={i} className="text-sm text-violet-800 dark:text-violet-200 flex gap-2">
                <span className="text-violet-400">•</span>
                {tip}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
};
