import { Haptics } from '../native/haptics/Haptics.native';
import type { Feedback } from './frames';

export function feedback(event: Feedback) {
  switch (event) {
    case 'dash':
      return Haptics.selection();
    case 'shot':
      return Haptics.impact('light');
    case 'hit':
      return Haptics.impact('rigid');
    case 'kill':
      return Haptics.impact('heavy');
    case 'clear':
    case 'won':
      return Haptics.notification('success');
    case 'hurt':
      return Haptics.notification('warning');
    case 'overheat':
    case 'lost':
      return Haptics.notification('error');
  }
}
