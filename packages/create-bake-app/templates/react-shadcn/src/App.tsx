import { useState } from 'react';
import { Badge } from './components/ui/badge';
import { Button } from './components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from './components/ui/card';

const APP = '__TITLE__';

export default function App() {
  const [count, setCount] = useState(0);
  const [dark, setDark] = useState(false);

  return (
    <div
      className={
        dark ? 'dark min-h-screen bg-background text-foreground' : 'min-h-screen bg-background text-foreground'
      }
    >
      <main className="mx-auto flex max-w-lg flex-col gap-5 px-6 py-12">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight">{APP}</h1>
            <Badge variant="secondary">shadcn/ui</Badge>
          </div>
          <Button variant="outline" size="sm" onClick={() => setDark((d) => !d)}>
            {dark ? 'Light' : 'Dark'}
          </Button>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Tailwind v4 + shadcn/ui</CardTitle>
            <CardDescription>
              Edit src/App.tsx and src/styles.css. Add more components with the shadcn CLI.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex items-center justify-between gap-4">
            <div className="flex flex-col gap-0.5">
              <span className="text-sm font-medium">Counter</span>
              <span className="text-xs text-muted-foreground">Shared UI across every target</span>
            </div>
            <span className="text-3xl font-semibold tracking-tight">{count}</span>
          </CardContent>
          <CardFooter className="justify-end">
            <Button variant="outline" onClick={() => setCount(0)}>
              Reset
            </Button>
            <Button onClick={() => setCount((n) => n + 1)}>Increment</Button>
          </CardFooter>
        </Card>
      </main>
    </div>
  );
}
