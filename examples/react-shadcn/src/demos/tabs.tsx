import { useState } from 'react';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '../components/ui/card';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';

export function TabsDemo() {
  const [name, setName] = useState('Pedro Duarte');
  const [draft, setDraft] = useState(name);
  const [password, setPassword] = useState('');
  const [result, setResult] = useState('');
  return (
    <Tabs
      onValueChange={() => {
        setDraft(name);
        setResult('');
        setPassword('');
      }}
      defaultValue="account"
      className="w-full max-w-sm"
    >
      <TabsList>
        <TabsTrigger value="account">Account</TabsTrigger>
        <TabsTrigger value="password">Password</TabsTrigger>
      </TabsList>
      <TabsContent value="account">
        <Card>
          <CardHeader>
            <CardTitle>Account</CardTitle>
            <CardDescription>Make changes to your account here.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3">
            <Label htmlFor="tabs-name">Name</Label>
            <Input id="tabs-name" value={draft} onChange={(e) => setDraft(e.target.value)} />
          </CardContent>
          <CardFooter>
            <Button
              disabled={!draft.trim()}
              onClick={() => {
                setName(draft.trim());
                setResult('Saved as ' + draft.trim());
              }}
            >
              Save changes
            </Button>
          </CardFooter>
        </Card>
      </TabsContent>
      <TabsContent value="password">
        <Card>
          <CardHeader>
            <CardTitle>Password</CardTitle>
            <CardDescription>Change your password here.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3">
            <Label htmlFor="tabs-current">New password</Label>
            <Input id="tabs-current" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </CardContent>
          <CardFooter>
            <Button
              disabled={!password}
              onClick={() => {
                setPassword('');
                setResult('Demo password updated');
              }}
            >
              Save password
            </Button>
          </CardFooter>
        </Card>
      </TabsContent>
      {result && <p role="status">{result}</p>}
    </Tabs>
  );
}
