import { useState } from 'react';
import { Button } from '../components/ui/button';
import { Checkbox } from '../components/ui/checkbox';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from '../components/ui/field';
import { Input } from '../components/ui/input';
import { Textarea } from '../components/ui/textarea';

export function FormDemo() {
  const [username, setUsername] = useState('');
  const [submitted, setSubmitted] = useState('');
  const [tried, setTried] = useState(false);
  const invalid = tried && username.trim().length < 2;
  // Native targets deliver no `submit` on <form>: the button saves.
  const save = () => {
    setTried(true);
    if (username.trim().length >= 2) setSubmitted(username.trim());
  };
  return (
    <form className="w-full max-w-sm">
      <FieldSet>
        <FieldLegend>Profile</FieldLegend>
        <FieldDescription>This is how others see you on the site.</FieldDescription>
        <FieldGroup>
          <Field data-invalid={invalid || undefined}>
            <FieldLabel htmlFor="form-username">Username</FieldLabel>
            <Input
              id="form-username"
              value={username}
              aria-invalid={invalid || undefined}
              aria-errormessage={invalid ? 'form-username-error' : undefined}
              onChange={(e) => setUsername(e.target.value)}
            />
            {invalid ? (
              <FieldError id="form-username-error">Username must be at least 2 characters.</FieldError>
            ) : (
              <FieldDescription>Your public display name.</FieldDescription>
            )}
          </Field>
          <Field>
            <FieldLabel htmlFor="form-bio">Bio</FieldLabel>
            <Textarea id="form-bio" placeholder="Tell us a little bit about yourself" />
          </Field>
          <Field orientation="horizontal">
            <FieldLabel className="font-normal">
              <Checkbox defaultChecked />
              Send me product updates
            </FieldLabel>
          </Field>
          <Field orientation="horizontal">
            <Button type="button" onClick={save}>
              Submit
            </Button>
          </Field>
        </FieldGroup>
      </FieldSet>
      <p role="status" className="mt-4 text-sm text-muted-foreground">
        {submitted ? `Saved as ${submitted}` : 'Not saved yet'}
      </p>
    </form>
  );
}
