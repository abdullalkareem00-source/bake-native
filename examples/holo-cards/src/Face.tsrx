import { AFFINITY, CREATURES, RARITY, SET, type Creature, type Rarity, type Technique } from '../shared/creatures';
import { Glyph, Illustration } from './Art.tsrx';

// A card's printed face, laid out at one design size (360 × 502) and scaled to the
// card as a whole. The layout is this set's own: a light card stock framed in the affinity's
// color, the name on a band over an arched illustration window, HP and affinity on a strip under
// it, two techniques with triangular charge marks, and the weakness, resistance and rarity bars
// along the foot.

export const FACE_WIDTH = 360;

function Charges({ n, color }: { n: number; color: string }) @{
  <svg class="charges" width={n * 11} height="12" viewBox={`0 0 ${n * 11} 12`}>
    @for (const i of Array.from({ length: n }, (_, i) => i); key i) {
      <path d={`M${i * 11 + 1} 11 L${i * 11 + 5} 1 L${i * 11 + 9} 11 Z`} fill={color} />
    }
  </svg>
}

/** One to three rising bars; a secret rare's are gold. */
function RarityBars({ rarity }: { rarity: Rarity }) @{
  const bars = RARITY[rarity].bars;
  <svg class="rarity-bars" width="18" height="12" viewBox="0 0 18 12">
    @for (const i of [0, 1, 2]; key i) {
      <rect x={i * 6} y={8 - i * 4} width="4" height={4 + i * 4} rx="1"
        fill={i < bars ? (rarity === 'secret' ? '#d79a12' : '#2a2433') : '#d8cfc0'} />
    }
  </svg>
}

function TechniqueRow({ t, ink }: { t: Technique; ink: string }) @{
  <div class="tech">
    <div class="tech-head">
      <Charges n={t.cost} color={ink} />
      <span class="tech-name">{t.name}</span>
      <span class="tech-damage">{t.damage}</span>
    </div>
    @if (t.text) { <p class="tech-text">{t.text}</p> }
  </div>
}

export function Face({ c }: { c: Creature }) @{
  const a = AFFINITY[c.affinity];
  <div class="face" style={{ position: 'absolute', borderColor: a.color }}>
    <div class="face-head" style={{ backgroundImage: `linear-gradient(90deg, ${a.color}, ${a.glow})` }}>
      <span class="face-name">{c.name}</span>
      <span class="face-kind">{c.kind}</span>
    </div>
    <div class="window" style={{ borderColor: a.color }}>
      <Illustration c={c} />
    </div>
    <div class="strip" style={{ backgroundColor: a.light }}>
      <span class="strip-hp">{`HP ${c.hp}`}</span>
      <span class="strip-affinity"><Glyph affinity={c.affinity} size={14} /><span class="strip-label" style={{ color: a.ink }}>{a.label}</span></span>
    </div>
    <TechniqueRow t={c.techniques[0]} ink={a.ink} />
    <TechniqueRow t={c.techniques[1]} ink={a.ink} />
    <div class="foot">
      <div class="foot-cell"><span class="foot-label">Weak</span><Glyph affinity={c.weak} size={12} /><span class="foot-value">×2</span></div>
      <div class="foot-cell"><span class="foot-label">Resist</span>
        @if (c.resist) { <><Glyph affinity={c.resist} size={12} /><span class="foot-value">−20</span></> }
        @else { <span class="foot-value">—</span> }
      </div>
      <div class="foot-cell"><RarityBars rarity={c.rarity} /><span class="foot-value">{RARITY[c.rarity].label}</span></div>
    </div>
    <div class="imprint"><span>{SET}</span><span>{`${String(c.number).padStart(2, '0')} / ${CREATURES.length}`}</span></div>
  </div>
}
