import React from 'react';

import { formatHour } from '../../utils/date';
import { HourButton, HoursWrap, HourText, SubTitle } from './styles';

export interface HourAvailability {
  hour: number;
  available: boolean;
  /** Instante ISO (UTC) desta hora na barbearia; ausente em API antiga. */
  date?: string;
}

interface HoursProps {
  hours: HourAvailability[];
  selectedHour: number | null;
  /** Horas já passadas hoje, etc.: além da disponibilidade da API. */
  isPast: (hour: number) => boolean;
  locked: boolean;
  onSelect: (hour: number) => void;
}

const Hours: React.FC<HoursProps> = ({
  hours,
  selectedHour,
  isPast,
  locked,
  onSelect,
}) => {
  const renderGroup = (title: string, items: HourAvailability[]) =>
    items.length === 0 ? null : (
      <>
        <SubTitle>{title}</SubTitle>
        <HoursWrap>
          {items.map(item => {
            const selected = item.hour === selectedHour;
            const disabled = locked || !item.available || isPast(item.hour);

            return (
              <HourButton
                key={item.hour}
                accessibilityRole="button"
                accessibilityLabel={formatHour(item.hour)}
                accessibilityState={{ selected, disabled }}
                disabled={disabled}
                $selected={selected}
                $disabled={disabled}
                onPress={() => onSelect(item.hour)}
              >
                <HourText $selected={selected}>
                  {formatHour(item.hour)}
                </HourText>
              </HourButton>
            );
          })}
        </HoursWrap>
      </>
    );

  const sorted = [...hours].sort((a, b) => a.hour - b.hour);

  return (
    <>
      {renderGroup(
        'Manhã',
        sorted.filter(item => item.hour < 12),
      )}
      {renderGroup(
        'Tarde',
        sorted.filter(item => item.hour >= 12),
      )}
    </>
  );
};

export default Hours;
