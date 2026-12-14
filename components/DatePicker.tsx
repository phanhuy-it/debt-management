import React from 'react';

type DatePickerProps = Omit<React.ComponentPropsWithoutRef<'input'>, 'type'> & {
  type: 'date' | 'month';
};

export const DatePicker: React.FC<DatePickerProps> = ({ onClick, ...props }) => (
  <input
    {...props}
    onClick={event => {
      onClick?.(event);
      if (!event.defaultPrevented && !event.currentTarget.disabled && !event.currentTarget.readOnly) {
        event.currentTarget.showPicker?.();
      }
    }}
  />
);

interface MonthlyDayPickerProps {
  value: number;
  onChange: (day: number) => void;
  className?: string;
}

export const MonthlyDayPicker: React.FC<MonthlyDayPickerProps> = ({ value, onChange, className }) => (
  <select
    aria-label="Chọn ngày lặp lại hàng tháng"
    className={className}
    value={value}
    onChange={event => onChange(Number(event.target.value))}
  >
    {Array.from({ length: 31 }, (_, index) => index + 1).map(day => (
      <option key={day} value={day}>Ngày {day}</option>
    ))}
  </select>
);
