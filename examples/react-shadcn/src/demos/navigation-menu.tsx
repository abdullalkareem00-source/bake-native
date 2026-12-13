import { useState } from 'react';
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
  navigationMenuTriggerStyle,
} from '../components/ui/navigation-menu';

const LINKS = [
  ['Introduction', 'Re-usable components built using Radix UI and Tailwind CSS.'],
  ['Installation', 'How to install dependencies and structure your app.'],
  ['Typography', 'Styles for headings, paragraphs, lists...etc'],
];

export function NavigationMenuDemo() {
  const [section, setSection] = useState('');
  return (
    <>
      <NavigationMenu viewport={false}>
        <NavigationMenuList>
          <NavigationMenuItem>
            <NavigationMenuTrigger>Getting started</NavigationMenuTrigger>
            <NavigationMenuContent>
              <ul className="grid w-[300px] gap-2">
                {LINKS.map(([title, text]) => (
                  <li key={title}>
                    <NavigationMenuLink asChild>
                      <button type="button" onClick={() => setSection(title)}>
                        <div className="text-sm leading-none font-medium">{title}</div>
                        <p className="line-clamp-2 text-sm leading-snug text-muted-foreground">{text}</p>
                      </button>
                    </NavigationMenuLink>
                  </li>
                ))}
              </ul>
            </NavigationMenuContent>
          </NavigationMenuItem>
          <NavigationMenuItem>
            <NavigationMenuLink asChild className={navigationMenuTriggerStyle()}>
              <button type="button" onClick={() => setSection('Docs')}>
                Docs
              </button>
            </NavigationMenuLink>
          </NavigationMenuItem>
        </NavigationMenuList>
      </NavigationMenu>
      {section && <p role="status">Reading {section}</p>}
    </>
  );
}
