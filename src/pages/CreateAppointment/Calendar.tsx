import React from 'react';
import Feather from '@expo/vector-icons/Feather';

import {
  addMonths,
  buildMonthGrid,
  formatDayLabel,
  formatMonthTitle,
  WEEKDAY_INITIALS,
} from '../../utils/date';
import {
  CalendarHeader,
  DayButton,
  DayCell,
  DayText,
  IconButton,
  MonthTitle,
  WeekdayCell,
  WeekdayText,
  WeekRow,
} from './styles';

export interface DayAvailability {
  day: number;
  available: boolean;
}

interface CalendarProps {
  year: number;
  month: number;
  today: Date;
  /** undefined enquanto o mês carrega: todos os dias ficam desabilitados. */
  availability: DayAvailability[] | undefined;
  selectedDay: number | null;
  locked: boolean;
  onChangeMonth: (delta: number) => void;
  onSelectDay: (day: number) => void;
}

const Calendar: React.FC<CalendarProps> = ({
  year,
  month,
  today,
  availability,
  selectedDay,
  locked,
  onChangeMonth,
  onSelectDay,
}) => {
  const cells = buildMonthGrid(year, month);
  const rows: (number | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) {
    rows.push(cells.slice(i, i + 7));
  }

  const todayCursor = {
    year: today.getFullYear(),
    month: today.getMonth() + 1,
  };
  const isCurrentMonth =
    year === todayCursor.year && month === todayCursor.month;
  const previous = addMonths(year, month, -1);
  const next = addMonths(year, month, 1);

  const isDisabled = (day: number) => {
    const isPast =
      new Date(year, month - 1, day, 23, 59, 59, 999).getTime() <
      today.getTime();
    const info = availability?.find(item => item.day === day);

    return locked || isPast || !info?.available;
  };

  return (
    <>
      <CalendarHeader>
        <IconButton
          accessibilityRole="button"
          accessibilityLabel={`Mês anterior, ${formatMonthTitle(previous.year, previous.month)}`}
          accessibilityState={{ disabled: isCurrentMonth || locked }}
          disabled={isCurrentMonth || locked}
          style={{ opacity: isCurrentMonth ? 0.3 : 1 }}
          onPress={() => onChangeMonth(-1)}
        >
          <Feather name="chevron-left" size={24} color="#f4ede8" />
        </IconButton>
        <MonthTitle>{formatMonthTitle(year, month)}</MonthTitle>
        <IconButton
          accessibilityRole="button"
          accessibilityLabel={`Próximo mês, ${formatMonthTitle(next.year, next.month)}`}
          accessibilityState={{ disabled: locked }}
          disabled={locked}
          onPress={() => onChangeMonth(1)}
        >
          <Feather name="chevron-right" size={24} color="#f4ede8" />
        </IconButton>
      </CalendarHeader>

      <WeekRow>
        {WEEKDAY_INITIALS.map((initial, index) => (
          <WeekdayCell key={index} importantForAccessibility="no">
            <WeekdayText>{initial}</WeekdayText>
          </WeekdayCell>
        ))}
      </WeekRow>

      {rows.map((row, rowIndex) => (
        <WeekRow key={rowIndex}>
          {row.map((day, index) => {
            if (day === null) {
              return <DayCell key={index} />;
            }

            const selected = day === selectedDay;
            const disabled = isDisabled(day);

            return (
              <DayCell key={index}>
                <DayButton
                  accessibilityRole="button"
                  accessibilityLabel={formatDayLabel(day, month)}
                  accessibilityState={{ selected, disabled }}
                  disabled={disabled}
                  $selected={selected}
                  $disabled={disabled}
                  onPress={() => onSelectDay(day)}
                >
                  <DayText $selected={selected}>{day}</DayText>
                </DayButton>
              </DayCell>
            );
          })}
        </WeekRow>
      ))}
    </>
  );
};

export default Calendar;
