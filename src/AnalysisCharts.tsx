import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

// The two charts of the Análisis tab. They live in their own file so the
// charting library is only downloaded when that tab is opened.

type FormatValue = (value: number, categoryName?: string) => string;

const tooltipStyle = (isDarkMode: boolean) => ({
  contentStyle: {
    borderRadius: '12px',
    border: 'none',
    boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)',
    backgroundColor: isDarkMode ? '#18181b' : '#ffffff',
    color: isDarkMode ? '#f4f4f5' : '#18181b',
  },
  itemStyle: { color: isDarkMode ? '#f4f4f5' : '#18181b' },
  labelStyle: { color: isDarkMode ? '#a1a1aa' : '#71717a' },
});

export function DistributionBarChart({
  data,
  colors,
  isDarkMode,
  formatDisplayValue,
  onSelect,
}: {
  data: { name: string; value: number }[];
  colors: string[];
  isDarkMode: boolean;
  formatDisplayValue: FormatValue;
  /** Tapping a bar (or its label) opens Historial filtered by that category. */
  onSelect?: (name: string) => void;
}) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart
        layout="vertical"
        data={data.slice(0, 10)}
        margin={{ top: 5, right: 30, left: 40, bottom: 5 }}
      >
        <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke={isDarkMode ? '#3f3f46' : '#e4e4e7'} />
        <XAxis type="number" hide />
        <YAxis
          dataKey="name"
          type="category"
          axisLine={false}
          tickLine={false}
          width={100}
          tick={(props: any) => (
            <text
              x={props.x}
              y={props.y}
              dy={4}
              textAnchor="end"
              fontSize={12}
              fill={isDarkMode ? '#a1a1aa' : '#71717a'}
              style={onSelect ? { cursor: 'pointer' } : undefined}
              onClick={onSelect ? () => onSelect(String(props.payload?.value ?? '')) : undefined}
            >
              {props.payload?.value}
            </text>
          )}
        />
        <Tooltip
          formatter={(value: number, _name: string, props: any) => [formatDisplayValue(value, props.payload.name), 'Monto']}
          cursor={{ fill: isDarkMode ? '#27272a' : '#f4f4f5' }}
          {...tooltipStyle(isDarkMode)}
        />
        <Bar
          dataKey="value"
          radius={[0, 4, 4, 0]}
          cursor={onSelect ? 'pointer' : undefined}
          // Fires on the bar itself, so a tap on a phone works without hovering first.
          onClick={onSelect ? (entry: any) => {
            const name = entry?.payload?.name ?? entry?.name;
            if (name) onSelect(String(name));
          } : undefined}
        >
          {data.map((_entry, index) => (
            <Cell key={`cell-${index}`} fill={colors[index % colors.length]} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

// Ingresos, Gastos and Ahorros side by side for each of the last months.
export function MonthlyEvolutionChart({
  data,
  isDarkMode,
  compactNumber,
  formatCurrency,
}: {
  data: { label: string; Ingresos: number; Gastos: number; Ahorros: number }[];
  isDarkMode: boolean;
  compactNumber: Intl.NumberFormat;
  formatCurrency: (value: number) => string;
}) {
  const axis = isDarkMode ? '#a1a1aa' : '#71717a';
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 10, right: 4, left: 0, bottom: 0 }} barGap={2} barCategoryGap="22%">
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={isDarkMode ? '#3f3f46' : '#e4e4e7'} />
        <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: axis, fontSize: 12 }} />
        <YAxis axisLine={false} tickLine={false} tickFormatter={(value) => `$${compactNumber.format(value)}`} width={52} tick={{ fill: axis, fontSize: 12 }} />
        <Tooltip
          formatter={(value: number, name: string) => [formatCurrency(value), name]}
          cursor={{ fill: isDarkMode ? '#27272a' : '#f4f4f5' }}
          {...tooltipStyle(isDarkMode)}
        />
        <Bar dataKey="Ingresos" fill="#10b981" radius={[4, 4, 0, 0]} maxBarSize={22} />
        <Bar dataKey="Gastos" fill="#f43f5e" radius={[4, 4, 0, 0]} maxBarSize={22} />
        <Bar dataKey="Ahorros" fill="#8b5cf6" radius={[4, 4, 0, 0]} maxBarSize={22} />
      </BarChart>
    </ResponsiveContainer>
  );
}
