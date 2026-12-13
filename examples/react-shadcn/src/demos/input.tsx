import { useRef, useState, type KeyboardEvent } from 'react';
import { SearchIcon } from 'lucide-react';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { InputGroup, InputGroupAddon, InputGroupInput } from '../components/ui/input-group';
import { Label } from '../components/ui/label';

export function InputDemo() {
  const [email, setEmail] = useState('');
  const [query, setQuery] = useState('');
  const [amount, setAmount] = useState('');
  const [phone, setPhone] = useState('');
  const [passcode, setPasscode] = useState('');
  const [submitted, setSubmitted] = useState(0);

  const searchRef = useRef<HTMLInputElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);
  const passcodeRef = useRef<HTMLInputElement>(null);

  const onEnter = (next: () => void) => (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      next();
    }
  };

  const dismissKeyboard = () => {
    const active = document.activeElement as HTMLElement | null;
    if (active && typeof active.blur === 'function') active.blur();
  };

  const submitForm = () => {
    setSubmitted((n) => n + 1);
    dismissKeyboard();
  };

  return (
    <div className="flex w-full max-w-sm flex-col gap-6">
      <div className="grid gap-2">
        <Label htmlFor="input-email">Email</Label>
        <div className="flex gap-2">
          <Input
            id="input-email"
            type="email"
            inputMode="email"
            enterKeyHint="next"
            autoCapitalize="none"
            autoCorrect="off"
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            onKeyDown={onEnter(() => searchRef.current?.focus())}
          />
          <Button type="button" variant="outline" onClick={submitForm}>
            Subscribe
          </Button>
        </div>
      </div>
      <InputGroup>
        <InputGroupInput
          ref={searchRef}
          aria-label="Search"
          inputMode="search"
          enterKeyHint="search"
          placeholder="Search..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={onEnter(submitForm)}
        />
        <InputGroupAddon>
          <SearchIcon />
        </InputGroupAddon>
      </InputGroup>
      <Input disabled placeholder="Disabled" aria-label="Disabled" />
      <p role="status" className="text-sm text-muted-foreground">
        Typed: {email || '—'} · {query || '—'}
      </p>

      <div className="flex flex-col gap-4 border-t border-border pt-4">
        <p className="text-sm font-medium">Mobile keyboards</p>
        <div className="grid gap-2">
          <Label htmlFor="input-amount">Numeric amount</Label>
          <Input
            id="input-amount"
            inputMode="numeric"
            enterKeyHint="next"
            placeholder="1200"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            onKeyDown={onEnter(() => phoneRef.current?.focus())}
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="input-phone">Phone</Label>
          <Input
            ref={phoneRef}
            id="input-phone"
            type="tel"
            inputMode="tel"
            enterKeyHint="next"
            placeholder="010-1234-5678"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            onKeyDown={onEnter(() => passcodeRef.current?.focus())}
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="input-passcode">Passcode</Label>
          <Input
            ref={passcodeRef}
            id="input-passcode"
            type="password"
            enterKeyHint="done"
            placeholder="Enter passcode"
            value={passcode}
            onChange={(e) => setPasscode(e.target.value)}
            onKeyDown={onEnter(submitForm)}
          />
        </div>
        <div className="flex gap-2">
          <Button type="button" onClick={submitForm}>
            Submit keyboard form
          </Button>
          <Button type="button" variant="outline" onClick={dismissKeyboard}>
            Dismiss keyboard
          </Button>
        </div>
        <p data-testid="keyboard-status" className="text-sm text-muted-foreground">
          {`Numeric: ${amount || '—'} · Phone: ${phone || '—'} · Pass: ${passcode.length} · Submitted: ${submitted}`}
        </p>
      </div>
    </div>
  );
}
