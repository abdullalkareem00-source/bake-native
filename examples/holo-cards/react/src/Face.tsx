import { AFFINITY, CREATURES, RARITY, SET, type Creature, type Rarity, type Technique } from '../../shared/creatures';
import { Glyph, Illustration } from './art';

// A card's printed face, laid out at one design size (FACE_WIDTH × FACE_HEIGHT) and scaled to the
// card as a whole. The layout is this set's own: a light card stock framed in the affinity's
// color, the name on a band over an arched illustration window, HP and affinity on a strip under
// it, two techniques with triangular charge marks, and the weakness, resistance and rarity bars
// along the foot.

export const FACE_WIDTH = 360;
export const FACE_HEIGHT = 502;

function Charges({ n, color }: { n: number; color: string }) {
  return (
    <svg className="charges" width={n * 11} height="12" viewBox={`0 0 ${n * 11} 12`}>
      {Array.from({ length: n }, (_, i) => (
        <path key={i} d={`M${i * 11 + 1} 11 L${i * 11 + 5} 1 L${i * 11 + 9} 11 Z`} fill={color} />
      ))}
    </svg>
  );
}

/** One to three rising bars; a secret rare's are gold. */
export function RarityBars({ rarity }: { rarity: Rarity }) {
  const bars = RARITY[rarity].bars;
  return (
    <svg className="rarity-bars" width="18" height="12" viewBox="0 0 18 12">
      {[0, 1, 2].map((i) => (
        <rect
          key={i}
          x={i * 6}
          y={8 - i * 4}
          width="4"
          height={4 + i * 4}
          rx="1"
          fill={i < bars ? (rarity === 'secret' ? '#d79a12' : '#2a2433') : '#d8cfc0'}
        />
      ))}
    </svg>
  );
}

function TechniqueRow({ t, ink }: { t: Technique; ink: string }) {
  return (
    <div className="tech">
      <div className="tech-head">
        <Charges n={t.cost} color={ink} />
        <span className="tech-name">{t.name}</span>
        <span className="tech-damage">{t.damage}</span>
      </div>
      {t.text ? <p className="tech-text">{t.text}</p> : null}
    </div>
  );
}

export function Face({ c }: { c: Creature }) {
  const a = AFFINITY[c.affinity];
  return (
    <div className="face" style={{ position: 'absolute', borderColor: a.color }}>
      <div className="face-head" style={{ backgroundImage: `linear-gradient(90deg, ${a.color}, ${a.glow})` }}>
        <span className="face-name">{c.name}</span>
        <span className="face-kind">{c.kind}</span>
      </div>
      <div className="window" style={{ borderColor: a.color }}>
        <Illustration c={c} />
      </div>
      <div className="strip" style={{ backgroundColor: a.light }}>
        <span className="strip-hp">{`HP ${c.hp}`}</span>
        <span className="strip-affinity">
          <Glyph affinity={c.affinity} size={14} />
          <span className="strip-label" style={{ color: a.ink }}>
            {a.label}
          </span>
        </span>
      </div>
      <TechniqueRow t={c.techniques[0]} ink={a.ink} />
      <TechniqueRow t={c.techniques[1]} ink={a.ink} />
      <div className="foot">
        <div className="foot-cell">
          <span className="foot-label">Weak</span>
          <Glyph affinity={c.weak} size={12} />
          <span className="foot-value">×2</span>
        </div>
        <div className="foot-cell">
          <span className="foot-label">Resist</span>
          {c.resist ? (
            <>
              <Glyph affinity={c.resist} size={12} />
              <span className="foot-value">−20</span>
            </>
          ) : (
            <span className="foot-value">—</span>
          )}
        </div>
        <div className="foot-cell">
          <RarityBars rarity={c.rarity} />
          <span className="foot-value">{RARITY[c.rarity].label}</span>
        </div>
      </div>
      <div className="imprint">
        <span>{SET}</span>
        <span>{`${String(c.number).padStart(2, '0')} / ${CREATURES.length}`}</span>
      </div>
    </div>
  );
}
