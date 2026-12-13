import { useState } from 'react';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '../components/ui/select';

export function SelectDemo() {
  const [fruit, setFruit] = useState('');
  return (
    <div className="flex flex-col items-start gap-3">
      <Select value={fruit} onValueChange={setFruit}>
        <SelectTrigger className="w-[180px]" aria-label="Fruit" data-testid="fruit-trigger">
          <SelectValue placeholder="Select a fruit" />
        </SelectTrigger>
        <SelectContent position="popper">
          <SelectGroup>
            <SelectLabel>Fruits</SelectLabel>
            <SelectItem value="apple">Apple</SelectItem>
            <SelectItem value="banana">Banana</SelectItem>
            <SelectItem value="blueberry">Blueberry</SelectItem>
            <SelectItem value="grapes">Grapes</SelectItem>
            <SelectItem value="pineapple">Pineapple</SelectItem>
          </SelectGroup>
        </SelectContent>
      </Select>
      <p role="status" className="text-sm text-muted-foreground">
        {fruit ? `Picked ${fruit}` : 'Nothing picked'}
      </p>
    </div>
  );
}
