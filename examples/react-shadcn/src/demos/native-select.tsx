import { useState } from 'react';
import { NativeSelect, NativeSelectOption } from '../components/ui/native-select';

export function NativeSelectDemo() {
  const [status, setStatus] = useState('todo');
  return (
    <div className="flex flex-col items-start gap-3">
      <NativeSelect aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)}>
        <NativeSelectOption value="todo">Todo</NativeSelectOption>
        <NativeSelectOption value="in-progress">In Progress</NativeSelectOption>
        <NativeSelectOption value="done">Done</NativeSelectOption>
      </NativeSelect>
      <p role="status" className="text-sm text-muted-foreground">
        Status: {status}
      </p>
    </div>
  );
}
