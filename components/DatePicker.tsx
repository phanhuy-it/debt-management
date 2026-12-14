import React, { useEffect, useId, useState } from 'react';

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

const dateForDay = (day: number) => {
  const today = new Date();
  const month = day <= new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate()
    ? today.getMonth() + 1
    : 1;
  return `${today.getFullYear()}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
};

interface MonthlyDayPickerProps {
  value: number;
  onChange: (day: number) => void;
  className?: string;
}

export const MonthlyDayPicker: React.FC<MonthlyDayPickerProps> = ({ value, onChange, className }) => {
  const [date, setDate] = useState(() => dateForDay(value));
  const descriptionId = useId();

  useEffect(() => {
    if (Number(date.slice(-2)) !== value) {
      setDate(dateForDay(value));
    }
  }, [value, date]);

  return (
    <>
      <DatePicker
        type="date"
        required
        aria-label="Chọn ngày lặp lại hàng tháng"
        aria-describedby={descriptionId}
        className={className}
        value={date}
        onChange={event => {
          const nextDate = event.target.value;
          if (nextDate) {
            setDate(nextDate);
            onChange(Number(nextDate.slice(-2)));
          }
        }}
      />
      <p id={descriptionId} className="text-xs text-slate-500 mt-1">Chỉ lưu ngày {value} hàng tháng; tháng và năm không được lưu.</p>
    </>
  );
};
