import { useState } from 'octane';
import { ArrangementView, Primary, Secondary, useArrangementLayout, useSystemLayout } from '../native/arrangement-view/index.tsrx';
import { useHinge } from '../native/hinge/index.tsrx';

function Counter() @{
  const [count, setCount] = useState(0);
  const layout = useArrangementLayout();
  const system = useSystemLayout();
  const hinge = useHinge();
  <div style={{ backgroundColor: '#dbeafe', padding: 10, height: '100%', color: '#142345' }}>
    <button class="btn" data-testid="fold-count" onClick={() => setCount(n => n + 1)}>{'Count ' + count}</button>
    <p data-testid="fold-axis">{layout?.hingeSplit ? 'Fold ' + layout.axis : layout?.isOverlapping ? 'Overlay' : layout?.axis ?? 'Single'}</p>
    <p data-testid="fold-state">{(hinge ? Math.round(hinge.angle) + '° ' + hinge.status : 'No angle') + ' · ' + (system?.folds.length ?? 0) + ' folds'}</p>
  </div>
}

export function FoldDemo() @{
  const [open, setOpen] = useState(false);
  const [overlay, setOverlay] = useState(true);
  const [preview, setPreview] = useState(false);
  const split = () => {
    setPreview(false);
    setOverlay(false);
  };
  <div>
    <button class="btn" data-testid="fold-demo" onClick={() => setOpen(value => !value)}>{open ? 'Close panes' : 'Try foldable panes'}</button>
    @if (open) { <>
      <button class="btn" data-testid="fold-mode" onClick={() => overlay ? split() : setOverlay(true)}>{overlay ? 'Use split' : 'Use overlay'}</button>
      @if (overlay) { <button class="btn" data-testid="fold-switch" onClick={() => setPreview(value => !value)}>{preview ? 'Show editor' : 'Show preview'}</button> }
      <ArrangementView arrangement={overlay ? 'overlay' : 'split'} axes="both" style={{ width: '100%', height: 190 }}>
        <Primary hidden={preview}><Counter /></Primary>
        <Secondary>
          <div data-testid="fold-preview" style={{ backgroundColor: '#ccfbf1', color: '#134e4a', padding: 10, height: '100%' }}>
            @if (preview) { <button class="btn" data-testid="fold-restore" onClick={split}>{'Back to split'}</button> } @else { <span>{'Preview'}</span> }
          </div>
        </Secondary>
      </ArrangementView></>
    }
  </div>
}
