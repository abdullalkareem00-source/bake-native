import { useState } from 'react';
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from '../components/ui/pagination';

const PAGES = 10;

export function PaginationDemo() {
  const [page, setPage] = useState(2);
  const shown = [page - 1, page, page + 1].filter((p) => p >= 1 && p <= PAGES);
  return (
    <div className="flex flex-col items-center gap-3">
      <Pagination>
        <PaginationContent>
          <PaginationItem>
            <PaginationPrevious onClick={() => setPage(Math.max(1, page - 1))} />
          </PaginationItem>
          {shown.map((p) => (
            <PaginationItem key={p}>
              <PaginationLink isActive={p === page} onClick={() => setPage(p)}>
                {p}
              </PaginationLink>
            </PaginationItem>
          ))}
          {page + 1 < PAGES && (
            <PaginationItem>
              <PaginationEllipsis />
            </PaginationItem>
          )}
          <PaginationItem>
            <PaginationNext onClick={() => setPage(Math.min(PAGES, page + 1))} />
          </PaginationItem>
        </PaginationContent>
      </Pagination>
      <p role="status" className="text-sm text-muted-foreground">
        Page {page} of {PAGES}
      </p>
    </div>
  );
}
