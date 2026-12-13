import { useState } from 'react';
import { InputOTP, InputOTPGroup, InputOTPSeparator, InputOTPSlot } from '../components/ui/input-otp';

export function InputOTPDemo() {
  const [value, setValue] = useState('');
  return (
    <div className="flex flex-col items-start gap-3">
      <InputOTP maxLength={6} value={value} onChange={setValue} aria-label="One-time password">
        <InputOTPGroup>
          <InputOTPSlot index={0} />
          <InputOTPSlot index={1} />
          <InputOTPSlot index={2} />
        </InputOTPGroup>
        <InputOTPSeparator />
        <InputOTPGroup>
          <InputOTPSlot index={3} />
          <InputOTPSlot index={4} />
          <InputOTPSlot index={5} />
        </InputOTPGroup>
      </InputOTP>
      <p role="status" className="text-sm text-muted-foreground">
        {value ? `Entered ${value}` : 'Enter your one-time password.'}
      </p>
    </div>
  );
}
