'use client';

import type { ReactNode } from 'react';
import {
  ChevronRight,
  Cpu,
  ExternalLink,
  Globe,
  Keyboard,
  Laptop,
  Lock,
  Monitor,
  QrCode,
  Radio,
  RefreshCw,
  Settings,
  Share,
  Shield,
  Sliders,
  Smartphone,
  Sparkles,
  Wifi,
  Zap,
} from 'lucide-react';

export interface SwiftUiNode {
  id: number;
  kind: string;
  props?: Record<string, any>;
  text?: string;
  children?: SwiftUiNode[];
}

export function parseSwiftUiPayload(payload: string): SwiftUiNode | null {
  if (!payload) return null;
  try {
    return JSON.parse(payload) as SwiftUiNode;
  } catch {
    return null;
  }
}

export function isHiddenSwiftUiSheet(node: SwiftUiNode | null): {
  isSheet: boolean;
  isPresented: boolean;
  fullScreen: boolean;
  title: string;
} {
  if (!node) return { isSheet: false, isPresented: false, fullScreen: false, title: 'SwiftUI' };
  const findSheet = (n: SwiftUiNode): SwiftUiNode | null => {
    if (n.kind === 'bottomsheet' || n.kind === 'sheet') return n;
    for (const c of n.children ?? []) {
      const hit = findSheet(c);
      if (hit) return hit;
    }
    return null;
  };
  const findTitle = (n: SwiftUiNode): string | null => {
    const mods = (n.props?.modifiers as Array<Record<string, any>> | undefined) ?? [];
    for (const m of mods) {
      if (m.$type === 'navigationTitle' && typeof m.title === 'string') return m.title;
    }
    for (const c of n.children ?? []) {
      const t = findTitle(c);
      if (t) return t;
    }
    return null;
  };
  const sheet = findSheet(node);
  const title = findTitle(node) ?? 'SwiftUI View';
  if (!sheet) return { isSheet: false, isPresented: true, fullScreen: false, title };
  return {
    isSheet: true,
    isPresented: Boolean(sheet.props?.isPresented),
    fullScreen: Boolean(sheet.props?.fullScreen),
    title,
  };
}

function getModifier(node: SwiftUiNode, type: string): Record<string, any> | undefined {
  const mods = node.props?.modifiers as Array<Record<string, any>> | undefined;
  return mods?.find((m) => m.$type === type);
}

function SfSymbolIcon({ name, size = 18, color }: { name?: string; size?: number; color?: string }) {
  if (!name) return null;
  const props = { size, strokeWidth: 1.75, style: color ? { color } : undefined, className: 'shrink-0' };
  const lower = name.toLowerCase();
  if (lower.includes('laptop') && lower.includes('iphone')) return <Laptop {...props} />;
  if (lower.includes('laptop') || lower.includes('macbook')) return <Laptop {...props} />;
  if (lower.includes('display') || lower.includes('desktop')) return <Monitor {...props} />;
  if (lower.includes('iphone')) return <Smartphone {...props} />;
  if (lower.includes('qrcode')) return <QrCode {...props} />;
  if (lower.includes('arrow.up') || lower.includes('share')) return <Share {...props} />;
  if (lower.includes('antenna') || lower.includes('radiowaves')) return <Radio {...props} />;
  if (lower.includes('wifi')) return <Wifi {...props} />;
  if (lower.includes('gear') || lower.includes('settings')) return <Settings {...props} />;
  if (lower.includes('keyboard')) return <Keyboard {...props} />;
  if (lower.includes('slider')) return <Sliders {...props} />;
  if (lower.includes('lock')) return <Lock {...props} />;
  if (lower.includes('shield')) return <Shield {...props} />;
  if (lower.includes('globe')) return <Globe {...props} />;
  if (lower.includes('bolt') || lower.includes('zap')) return <Zap {...props} />;
  if (lower.includes('cpu')) return <Cpu {...props} />;
  if (lower.includes('arrow.clockwise') || lower.includes('refresh')) return <RefreshCw {...props} />;
  if (lower.includes('link') || lower.includes('external')) return <ExternalLink {...props} />;
  return <Sparkles {...props} />;
}

interface ThemeColors {
  dark: boolean;
  bg: string;
  card: string;
  fg: string;
  muted: string;
  sep: string;
  tint: string;
  inputBg: string;
}

function renderSwiftNode(node: SwiftUiNode, theme: ThemeColors): ReactNode {
  const kind = node.kind.toLowerCase();
  const props = node.props ?? {};
  const kids = node.children ?? [];
  const tintMod = getModifier(node, 'tint');
  const nextTheme: ThemeColors = tintMod?.color ? { ...theme, tint: String(tintMod.color) } : theme;

  if (kind === 'host') {
    const dark = props.colorScheme ? props.colorScheme === 'dark' : theme.dark;
    const hostTheme: ThemeColors = dark
      ? {
          dark: true,
          bg: '#000000',
          card: '#1c1c1e',
          fg: '#f5f5f7',
          muted: '#8e8e93',
          sep: 'rgba(255,255,255,0.1)',
          tint: '#0a84ff',
          inputBg: '#2c2c2e',
        }
      : {
          dark: false,
          bg: '#f2f2f7',
          card: '#ffffff',
          fg: '#1c1c1e',
          muted: '#6c6c70',
          sep: 'rgba(0,0,0,0.09)',
          tint: '#007aff',
          inputBg: '#efeff4',
        };
    return (
      <div
        key={node.id}
        style={{
          width: '100%',
          height: '100%',
          backgroundColor: hostTheme.bg,
          color: hostTheme.fg,
          display: 'flex',
          flexDirection: 'column',
          fontFamily: "-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Inter Variable', sans-serif",
          overflow: 'auto',
        }}
      >
        {kids.map((c) => renderSwiftNode(c, hostTheme))}
      </div>
    );
  }

  if (kind === 'bottomsheet' || kind === 'sheet') {
    return (
      <div
        key={node.id}
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          backgroundColor: theme.bg,
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'center',
            paddingTop: 8,
            paddingBottom: 4,
            backgroundColor: theme.bg,
          }}
        >
          <div style={{ width: 36, height: 4, borderRadius: 99, backgroundColor: theme.sep }} />
        </div>
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
          {kids.map((c) => renderSwiftNode(c, nextTheme))}
        </div>
      </div>
    );
  }

  if (kind === 'navigationstack') {
    const formChild = kids.find((c) => c.kind === 'form' || c.kind === 'list' || getModifier(c, 'navigationTitle'));
    const navTitle = formChild ? getModifier(formChild, 'navigationTitle')?.title : undefined;
    const toolbars = kids.filter((c) => c.kind === 'toolbar' || c.kind === 'toolbaritem');
    const toolbarItems: SwiftUiNode[] = [];
    for (const tb of toolbars) {
      if (tb.kind === 'toolbaritem') {
        toolbarItems.push(...(tb.children ?? []));
      } else {
        toolbarItems.push(...(tb.children ?? []));
      }
    }
    const bodyKids = kids.filter((c) => c.kind !== 'toolbar' && c.kind !== 'toolbaritem');

    return (
      <div key={node.id} style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
        <div
          style={{
            padding: '14px 18px 10px 18px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: `1px solid ${theme.sep}`,
          }}
        >
          <span style={{ fontSize: 24, fontWeight: 700, letterSpacing: '-0.02em', color: theme.fg }}>
            {navTitle ?? ''}
          </span>
          {toolbarItems.length > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, color: nextTheme.tint }}>
              {toolbarItems.map((tb) => (
                <span
                  key={tb.id}
                  title={String(tb.props?.label ?? tb.text ?? '')}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 14, color: nextTheme.tint }}
                >
                  <SfSymbolIcon name={tb.props?.systemImage} size={18} color={nextTheme.tint} />
                  {!tb.props?.systemImage && String(tb.props?.label ?? tb.text ?? '')}
                </span>
              ))}
            </div>
          )}
        </div>
        <div style={{ flex: 1, overflowY: 'auto', padding: '14px 16px 24px 16px' }}>
          {bodyKids.map((c) => renderSwiftNode(c, nextTheme))}
        </div>
      </div>
    );
  }

  if (kind === 'form' || kind === 'list') {
    return (
      <div key={node.id} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
        {kids.map((c) => renderSwiftNode(c, nextTheme))}
      </div>
    );
  }

  if (kind === 'section') {
    return (
      <div key={node.id} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        {props.title && (
          <div
            style={{
              paddingInline: 14,
              fontSize: 12,
              fontWeight: 500,
              textTransform: 'uppercase',
              letterSpacing: '0.03em',
              color: theme.muted,
            }}
          >
            {String(props.title)}
          </div>
        )}
        <div
          style={{
            backgroundColor: theme.card,
            borderRadius: 14,
            overflow: 'hidden',
            border: `1px solid ${theme.sep}`,
          }}
        >
          {kids.map((c, idx) => (
            <div
              key={c.id}
              style={{
                borderTop: idx > 0 ? `1px solid ${theme.sep}` : undefined,
                padding: c.kind === 'contentunavailableview' ? '20px 16px' : '11px 14px',
              }}
            >
              {renderSwiftNode(c, nextTheme)}
            </div>
          ))}
        </div>
        {props.footer && (
          <div style={{ paddingInline: 14, fontSize: 12, lineHeight: '16px', color: theme.muted }}>
            {String(props.footer)}
          </div>
        )}
      </div>
    );
  }

  if (kind === 'contentunavailableview') {
    return (
      <div
        key={node.id}
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center',
          gap: 10,
          paddingBlock: 8,
        }}
      >
        {props.systemImage && (
          <div style={{ color: theme.muted }}>
            <SfSymbolIcon name={String(props.systemImage)} size={40} />
          </div>
        )}
        {props.title && <div style={{ fontSize: 18, fontWeight: 700, color: theme.fg }}>{String(props.title)}</div>}
        {props.description && (
          <div style={{ fontSize: 13, lineHeight: '18px', color: theme.muted, maxWidth: 290 }}>
            {String(props.description)}
          </div>
        )}
      </div>
    );
  }

  if (kind === 'button') {
    const disabled = Boolean(getModifier(node, 'disabled')?.value ?? props.disabled);
    const label = props.label ?? node.text ?? '';
    return (
      <div
        key={node.id}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          color: disabled ? theme.muted : nextTheme.tint,
          opacity: disabled ? 0.5 : 1,
          fontSize: 15,
          fontWeight: 500,
        }}
      >
        {props.systemImage && <SfSymbolIcon name={String(props.systemImage)} size={17} />}
        <span>{String(label)}</span>
        {kids.map((c) => renderSwiftNode(c, nextTheme))}
      </div>
    );
  }

  if (kind === 'textfield') {
    return (
      <div
        key={node.id}
        style={{
          fontSize: 15,
          color: props.text ? theme.fg : theme.muted,
          lineHeight: '22px',
        }}
      >
        {String(props.text || props.placeholder || '')}
      </div>
    );
  }

  if (kind === 'toggle') {
    const isOn = Boolean(props.isOn ?? props.checked);
    return (
      <div key={node.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <span style={{ fontSize: 15, color: theme.fg }}>{String(props.label ?? node.text ?? '')}</span>
        <div
          style={{
            width: 46,
            height: 28,
            borderRadius: 99,
            backgroundColor: isOn ? '#34c759' : theme.inputBg,
            padding: 2,
            display: 'flex',
            justifyContent: isOn ? 'flex-end' : 'flex-start',
            alignItems: 'center',
          }}
        >
          <div style={{ width: 24, height: 24, borderRadius: 99, backgroundColor: '#ffffff' }} />
        </div>
      </div>
    );
  }

  if (kind === 'picker') {
    const selected = kids.find((c) => getModifier(c, 'tag')?.value === props.selection) ?? kids[0];
    return (
      <div key={node.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <span style={{ fontSize: 15, color: theme.fg }}>{String(props.label ?? '')}</span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 15, color: theme.muted }}>
          {selected?.text ?? String(props.selection ?? '')}
          <ChevronRight size={15} />
        </span>
      </div>
    );
  }

  if (kind === 'label') {
    return (
      <div key={node.id} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 15, color: theme.fg }}>
        <SfSymbolIcon name={props.systemImage} size={18} color={nextTheme.tint} />
        <span>{String(props.title ?? node.text ?? '')}</span>
      </div>
    );
  }

  if (kind === 'image') {
    return (
      <div key={node.id} style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
        <SfSymbolIcon
          name={props.systemName ?? props.systemImage}
          size={Number(props.size ?? 24)}
          color={props.color ? String(props.color) : theme.fg}
        />
      </div>
    );
  }

  if (kind === 'text') {
    const fontMod = getModifier(node, 'font');
    const alignMod = getModifier(node, 'multilineTextAlignment');
    const fgMod = getModifier(node, 'foregroundStyle');
    const sizeMap: Record<string, number> = {
      largeTitle: 30,
      title: 24,
      title2: 20,
      title3: 18,
      headline: 16,
      subheadline: 14,
      footnote: 12,
      caption: 12,
      caption2: 11,
    };
    const fontSize = fontMod?.size ?? sizeMap[fontMod?.textStyle ?? ''] ?? 15;
    const fontWeight =
      fontMod?.weight === 'bold' || fontMod?.textStyle === 'headline'
        ? 700
        : fontMod?.weight === 'semibold'
          ? 600
          : 400;
    return (
      <div
        key={node.id}
        style={{
          fontSize,
          fontWeight,
          textAlign: (alignMod?.alignment as any) ?? 'left',
          color: fgMod?.color ? String(fgMod.color) : theme.fg,
          lineHeight: `${Math.round(fontSize * 1.32)}px`,
        }}
      >
        {node.text ?? ''}
      </div>
    );
  }

  if (kind === 'link') {
    const label = props.label ?? node.text ?? props.destination ?? '';
    return (
      <div
        key={node.id}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          fontSize: 15,
          color: theme.fg,
        }}
      >
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          {props.systemImage && <SfSymbolIcon name={String(props.systemImage)} size={16} color={nextTheme.tint} />}
          <span>{String(label)}</span>
        </span>
        <ExternalLink size={14} style={{ color: theme.muted }} />
      </div>
    );
  }

  if (kind === 'progressview') {
    return (
      <div
        key={node.id}
        className="animate-spin"
        style={{
          width: 16,
          height: 16,
          borderRadius: 99,
          border: `2px solid ${theme.muted}`,
          borderTopColor: 'transparent',
          flexShrink: 0,
        }}
      />
    );
  }

  if (kind === 'vstack' || kind === 'hstack' || kind === 'zstack') {
    const isH = kind === 'hstack';
    return (
      <div
        key={node.id}
        style={{
          display: 'flex',
          flexDirection: isH ? 'row' : 'column',
          alignItems: 'center',
          justifyContent: isH ? 'flex-start' : 'center',
          gap: Number(props.spacing ?? 8),
          width: '100%',
        }}
      >
        {kids.map((c) => renderSwiftNode(c, nextTheme))}
      </div>
    );
  }

  if (kind === 'spacer') {
    return <div key={node.id} style={{ flex: 1 }} />;
  }

  if (kind === 'divider') {
    return <div key={node.id} style={{ height: 1, width: '100%', backgroundColor: theme.sep }} />;
  }

  if (kind === 'toolbar' || kind === 'toolbaritem') return null;

  return (
    <div key={node.id} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      {node.text && <span style={{ fontSize: 14, color: theme.fg }}>{node.text}</span>}
      {kids.map((c) => renderSwiftNode(c, nextTheme))}
    </div>
  );
}

export function SwiftUiPreview({
  payload,
  darkMode,
  forceShowSheet,
}: {
  payload: string;
  darkMode: boolean;
  forceShowSheet?: boolean;
}) {
  const tree = parseSwiftUiPayload(payload);
  if (!tree) {
    return (
      <div className="flex h-full w-full items-center justify-center p-4 text-xs text-neutral-400">SwiftUI payload</div>
    );
  }
  const sheetInfo = isHiddenSwiftUiSheet(tree);
  if (sheetInfo.isSheet && !sheetInfo.isPresented && !forceShowSheet) {
    return null;
  }

  const baseTheme: ThemeColors = darkMode
    ? {
        dark: true,
        bg: '#000000',
        card: '#1c1c1e',
        fg: '#f5f5f7',
        muted: '#8e8e93',
        sep: 'rgba(255,255,255,0.1)',
        tint: '#0a84ff',
        inputBg: '#2c2c2e',
      }
    : {
        dark: false,
        bg: '#f2f2f7',
        card: '#ffffff',
        fg: '#1c1c1e',
        muted: '#6c6c70',
        sep: 'rgba(0,0,0,0.09)',
        tint: '#007aff',
        inputBg: '#efeff4',
      };

  return <>{renderSwiftNode(tree, baseTheme)}</>;
}
