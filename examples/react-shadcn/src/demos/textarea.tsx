import { useState } from 'react';
import { Button } from '../components/ui/button';
import { Label } from '../components/ui/label';
import { Textarea } from '../components/ui/textarea';

export function TextareaDemo() {
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState(false);
  return (
    <div className="grid w-full max-w-sm gap-3">
      <Label htmlFor="textarea-message">Your message</Label>
      <Textarea
        id="textarea-message"
        placeholder="Type your message here."
        value={message}
        onChange={(e) => {
          setMessage(e.target.value);
          setSent(false);
        }}
      />
      <Button
        disabled={!message.trim()}
        onClick={() => {
          setMessage('');
          setSent(true);
        }}
      >
        Send message
      </Button>
      <p role="status" className="text-sm text-muted-foreground">
        {sent ? 'Message sent' : message.length + ' characters'}
      </p>
    </div>
  );
}
