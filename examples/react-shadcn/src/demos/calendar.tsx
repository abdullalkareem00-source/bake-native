import { useState } from 'react';
import { Calendar } from '../components/ui/calendar';

// A fixed month in UTC: a first render reads no clock and no local calendar fields.
const MONTH = new Date(Date.UTC(2026, 11, 1));

export function CalendarDemo() {
  const [date, setDate] = useState<Date | undefined>(new Date(Date.UTC(2026, 11, 12)));
  return (
    <div className="flex flex-col items-start gap-3">
      <Calendar
        mode="single"
        timeZone="UTC"
        defaultMonth={MONTH}
        selected={date}
        onSelect={setDate}
        className="rounded-lg border"
      />
      <p role="status" className="text-sm text-muted-foreground">
        {date ? `Selected ${date.getUTCFullYear()}-${date.getUTCMonth() + 1}-${date.getUTCDate()}` : 'No date selected'}
      </p>
    </div>
  );
}
