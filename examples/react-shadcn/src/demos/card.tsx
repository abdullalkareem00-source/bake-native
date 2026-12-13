import { useState } from 'react';
import { Button } from '../components/ui/button';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '../components/ui/card';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';

export function CardDemo() {
  const [signup, setSignup] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [result, setResult] = useState('');
  const submit = () => {
    if (!email.trim() || !password) return setResult('Enter your email and password.');
    setPassword('');
    setResult(signup ? 'Demo account created' : 'Demo signed in');
  };
  return (
    <Card className="w-full max-w-sm">
      <CardHeader>
        <CardTitle>{signup ? 'Create a demo account' : 'Login to your account'}</CardTitle>
        <CardDescription>Demo only. Use sample credentials.</CardDescription>
        <CardAction>
          <Button
            variant="link"
            onClick={() => {
              setSignup(!signup);
              setResult('');
              setPassword('');
            }}
          >
            {signup ? 'Back to login' : 'Sign Up'}
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent>
        <div className="flex flex-col gap-6">
          <div className="grid gap-2">
            <Label htmlFor="card-email">Email</Label>
            <Input
              id="card-email"
              type="email"
              inputMode="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="m@example.com"
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="card-password">Password</Label>
            <Input id="card-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
        </div>
      </CardContent>
      <CardFooter className="flex-col gap-2">
        <Button onClick={submit} className="w-full">
          {signup ? 'Create account' : 'Login'}
        </Button>
        {!signup && (
          <Button
            variant="outline"
            className="w-full"
            onClick={() => {
              setResult('Demo signed in with Google');
              setPassword('');
            }}
          >
            Login with Google
          </Button>
        )}
        {result && <p role="status">{result}</p>}
      </CardFooter>
    </Card>
  );
}
