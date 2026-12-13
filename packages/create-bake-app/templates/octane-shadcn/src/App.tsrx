import { useState } from 'octane';
import { Badge } from './components/ui/badge.tsrx';
import { Button } from './components/ui/button.tsrx';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from './components/ui/card.tsrx';

const APP = '__TITLE__';

export function App() @{
  const [count, setCount] = useState(0);
  const [dark, setDark] = useState(false);

  <div class={dark ? 'dark min-h-screen bg-background text-foreground' : 'min-h-screen bg-background text-foreground'}>
    <main class="mx-auto flex max-w-lg flex-col gap-5 px-6 py-12">
      <div class="flex items-center justify-between gap-3">
        <div class="flex items-center gap-2.5">
          <h1 class="text-2xl font-semibold tracking-tight">{APP}</h1>
          <Badge variant="secondary">shadcn/ui</Badge>
        </div>
        <Button variant="outline" size="sm" onClick={() => setDark(!dark)}>
          {dark ? 'Light' : 'Dark'}
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Tailwind v4 + shadcn/ui</CardTitle>
          <CardDescription>
            Edit src/App.tsrx and src/styles.css to customize your app across every target.
          </CardDescription>
        </CardHeader>
        <CardContent class="flex items-center justify-between gap-4">
          <div class="flex flex-col gap-0.5">
            <span class="text-sm font-medium">Counter</span>
            <span class="text-xs text-muted-foreground">Shared UI across every target</span>
          </div>
          <span class="text-3xl font-semibold tracking-tight">{count}</span>
        </CardContent>
        <CardFooter class="justify-end">
          <Button variant="outline" onClick={() => setCount(0)}>
            Reset
          </Button>
          <Button onClick={() => setCount(count + 1)}>Increment</Button>
        </CardFooter>
      </Card>
    </main>
  </div>
}
