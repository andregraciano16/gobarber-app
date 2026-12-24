// Utilitários de data em português, sem depender de Intl.

export const MONTH_NAMES = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];

// Índice = Date.getDay() (0 = domingo).
export const WEEKDAY_NAMES = [
  'Domingo',
  'Segunda',
  'Terça',
  'Quarta',
  'Quinta',
  'Sexta',
  'Sábado',
];

export const WEEKDAY_INITIALS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

const pad = (value: number) => String(value).padStart(2, '0');

const capitalize = (text: string) =>
  text.charAt(0).toUpperCase() + text.slice(1);

/** month de 1 a 12. */
export function getDaysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

/**
 * Grade do mês começando no domingo: null para células vazias,
 * completada até uma semana inteira.
 */
export function buildMonthGrid(year: number, month: number): (number | null)[] {
  const offset = new Date(year, month - 1, 1).getDay();
  const cells: (number | null)[] = [
    ...Array<null>(offset).fill(null),
    ...Array.from({ length: getDaysInMonth(year, month) }, (_, i) => i + 1),
  ];

  while (cells.length % 7 !== 0) {
    cells.push(null);
  }

  return cells;
}

/** month de 1 a 12; delta pode atravessar o ano. */
export function addMonths(
  year: number,
  month: number,
  delta: number,
): { year: number; month: number } {
  const index = year * 12 + (month - 1) + delta;

  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

/** "Dezembro 2026" */
export function formatMonthTitle(year: number, month: number): string {
  return `${capitalize(MONTH_NAMES[month - 1])} ${year}`;
}

/** "21 de dezembro" */
export function formatDayLabel(day: number, month: number): string {
  return `${day} de ${MONTH_NAMES[month - 1]}`;
}

/** "10:00" */
export function formatHour(hour: number): string {
  return `${pad(hour)}:00`;
}

/** "Segunda, dia 21 de dezembro de 2026 às 10:00h" */
export function formatFullDate(date: Date): string {
  const weekday = WEEKDAY_NAMES[date.getDay()];
  const time = `${pad(date.getHours())}:${pad(date.getMinutes())}`;

  return `${weekday}, dia ${date.getDate()} de ${MONTH_NAMES[date.getMonth()]} de ${date.getFullYear()} às ${time}h`;
}

/** Data do aparelho em 'yyyy-MM-dd'. */
export function toLocalDate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// 'yyyy-MM-dd' e 'HH:mm' são o relógio da barbearia: o texto sai das partes,
// sem passar pelo fuso do aparelho.
const shopDateParts = (localDate: string) =>
  localDate.split('-').map(Number) as [number, number, number];

/** Como formatFullDate, para a data e a hora da barbearia. */
export function formatShopDate(localDate: string, time: string): string {
  const [year, month, day] = shopDateParts(localDate);
  const weekday =
    WEEKDAY_NAMES[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];

  return `${weekday}, dia ${formatDayLabel(day, month)} de ${year} às ${time}h`;
}

/** "28 de dezembro às 10:00" */
export function formatShopDayTime(localDate: string, time: string): string {
  const [, month, day] = shopDateParts(localDate);

  return `${formatDayLabel(day, month)} às ${time}`;
}
