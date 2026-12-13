import { useState } from 'react';
import { Slider } from '../components/ui/slider';

export function SliderDemo() {
  const [volume, setVolume] = useState([50]);
  const [range, setRange] = useState([25, 75]);
  return (
    <div className="flex w-full max-w-sm flex-col gap-8">
      <Slider value={volume} onValueChange={setVolume} max={100} step={1} aria-label="Volume" />
      <Slider value={range} onValueChange={setRange} max={100} step={5} aria-label="Price range" />
      <p role="status" className="text-sm text-muted-foreground">
        Volume {volume[0]} · Range {range[0]}–{range[1]}
      </p>
    </div>
  );
}
