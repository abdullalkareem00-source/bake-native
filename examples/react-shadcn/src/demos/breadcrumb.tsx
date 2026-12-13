import { useState } from 'react';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '../components/ui/breadcrumb';

const TRAIL = ['Home', 'Components', 'Breadcrumb'];

export function BreadcrumbDemo() {
  const [depth, setDepth] = useState(TRAIL.length);
  const trail = TRAIL.slice(0, depth);
  return (
    <Breadcrumb>
      <BreadcrumbList>
        {trail.map((name, i) => (
          <BreadcrumbItem key={name}>
            {i < trail.length - 1 ? (
              <>
                <BreadcrumbLink asChild>
                  <button type="button" onClick={() => setDepth(i + 1)}>
                    {name}
                  </button>
                </BreadcrumbLink>
                <BreadcrumbSeparator />
              </>
            ) : (
              <BreadcrumbPage>{name}</BreadcrumbPage>
            )}
          </BreadcrumbItem>
        ))}
      </BreadcrumbList>
    </Breadcrumb>
  );
}
