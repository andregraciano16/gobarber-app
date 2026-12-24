import {
  addMonths,
  buildMonthGrid,
  formatDayLabel,
  formatFullDate,
  formatHour,
  formatMonthTitle,
  formatShopDate,
  formatShopDayTime,
  getDaysInMonth,
} from '../date';

describe('date utils', () => {
  it('calcula dias do mês, inclusive fevereiro bissexto', () => {
    expect(getDaysInMonth(2026, 12)).toBe(31);
    expect(getDaysInMonth(2026, 2)).toBe(28);
    expect(getDaysInMonth(2028, 2)).toBe(29);
    expect(getDaysInMonth(2100, 2)).toBe(28);
    expect(getDaysInMonth(2000, 2)).toBe(29);
  });

  it('monta a grade alinhada ao dia da semana', () => {
    // Dezembro de 2026 começa na terça-feira.
    const grid = buildMonthGrid(2026, 12);

    expect(grid).toHaveLength(35);
    expect(grid.slice(0, 3)).toEqual([null, null, 1]);
    expect(grid.indexOf(21) % 7).toBe(1); // segunda-feira
    expect(grid.filter(cell => cell !== null)).toHaveLength(31);
  });

  it('não cria semana extra quando o mês cabe certo', () => {
    // Fevereiro de 2026 começa no domingo e tem 28 dias.
    const grid = buildMonthGrid(2026, 2);

    expect(grid).toHaveLength(28);
    expect(grid[0]).toBe(1);
  });

  it('cria 6 semanas quando necessário e fevereiro bissexto', () => {
    // Agosto de 2026 começa no sábado e tem 31 dias.
    expect(buildMonthGrid(2026, 8)).toHaveLength(42);
    expect(buildMonthGrid(2028, 2).filter(Boolean)).toHaveLength(29);
  });

  it('avança e volta meses atravessando o ano', () => {
    expect(addMonths(2026, 12, 1)).toEqual({ year: 2027, month: 1 });
    expect(addMonths(2027, 1, -1)).toEqual({ year: 2026, month: 12 });
    expect(addMonths(2026, 5, 0)).toEqual({ year: 2026, month: 5 });
    expect(addMonths(2026, 1, -13)).toEqual({ year: 2024, month: 12 });
  });

  it('formata textos em português', () => {
    expect(formatMonthTitle(2026, 12)).toBe('Dezembro 2026');
    expect(formatMonthTitle(2026, 3)).toBe('Março 2026');
    expect(formatDayLabel(21, 12)).toBe('21 de dezembro');
    expect(formatHour(8)).toBe('08:00');
    expect(formatHour(10)).toBe('10:00');
    expect(formatFullDate(new Date(2026, 11, 21, 10, 0))).toBe(
      'Segunda, dia 21 de dezembro de 2026 às 10:00h',
    );
    expect(formatFullDate(new Date(2027, 0, 3, 9, 5))).toBe(
      'Domingo, dia 3 de janeiro de 2027 às 09:05h',
    );
  });

  it('formata a data da barbearia a partir das partes', () => {
    expect(formatShopDate('2026-12-28', '10:00')).toBe(
      'Segunda, dia 28 de dezembro de 2026 às 10:00h',
    );
    expect(formatShopDate('2027-01-01', '08:30')).toBe(
      'Sexta, dia 1 de janeiro de 2027 às 08:30h',
    );
    expect(formatShopDayTime('2026-12-28', '10:00')).toBe(
      '28 de dezembro às 10:00',
    );
  });

  it('não depende do fuso do aparelho', () => {
    // Simula um aparelho em outro fuso: os valores locais saem errados.
    const local = ['getDay', 'getDate', 'getMonth', 'getHours'] as const;
    const spies = local.map(method =>
      jest.spyOn(Date.prototype, method).mockReturnValue(3),
    );

    expect(formatShopDate('2026-12-28', '00:00')).toBe(
      'Segunda, dia 28 de dezembro de 2026 às 00:00h',
    );
    spies.forEach(spy => expect(spy).not.toHaveBeenCalled());
    spies.forEach(spy => spy.mockRestore());
  });
});
