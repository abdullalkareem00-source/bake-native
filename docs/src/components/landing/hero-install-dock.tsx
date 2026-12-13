'use client';

import { ArrowRight, Layers } from 'lucide-react';
import { Link } from '@/components/prefetch-link';
import { AppPrompt } from './app-prompt';

export function HeroInstallDock() {
  return (
    <div className="lp-hero-cta">
      <AppPrompt />
      <div className="lp-hero-actions">
        <Link to="/docs/quick-start" className="lp-btn lp-btn-secondary">
          Get started
          <ArrowRight size={16} aria-hidden="true" />
        </Link>

        <Link to="/playground?sample=norrow" className="lp-btn lp-btn-secondary">
          <Layers size={16} aria-hidden="true" />
          Inspect .baked
        </Link>
      </div>
    </div>
  );
}
