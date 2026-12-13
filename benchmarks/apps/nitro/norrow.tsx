import { useMemo, useState } from 'react';
import {
  Image,
  ScrollView,
  ScrollViewContent,
  TapGestureRecognizer,
  Text,
  useSafeAreaInsets,
  View,
} from 'nitro-ui-renderer';
// @ts-ignore untyped JS module
import { CATEGORIES, groupN, money, PAST_ORDERS, POPULAR, PRODUCTS } from './norrow/data.js';
import heroImg from './norrow/images/hero.jpg';
import mugImg from './norrow/images/mug.jpg';
import lampImg from './norrow/images/lamp.jpg';
import chairImg from './norrow/images/chair.jpg';
import plantImg from './norrow/images/plant.jpg';
import candleImg from './norrow/images/candle.jpg';
import toteImg from './norrow/images/tote.jpg';
import sneakerImg from './norrow/images/sneaker.jpg';
import glassesImg from './norrow/images/glasses.jpg';
import headphonesImg from './norrow/images/headphones.jpg';
import watchImg from './norrow/images/watch.jpg';
import backpackImg from './norrow/images/backpack.jpg';
import bottleImg from './norrow/images/bottle.jpg';

const PHOTOS: Record<string, typeof heroImg> = {
  mug: mugImg,
  lamp: lampImg,
  chair: chairImg,
  plant: plantImg,
  candle: candleImg,
  tote: toteImg,
  sneaker: sneakerImg,
  glasses: glassesImg,
  headphones: headphonesImg,
  watch: watchImg,
  backpack: backpackImg,
  bottle: bottleImg,
};

type Product = {
  id: string;
  name: string;
  maker: string;
  cat: string;
  art: string;
  price: number;
  was: number;
  rating: string;
};

function TabItem({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  const gestures = useMemo(() => {
    const tap = new TapGestureRecognizer();
    tap.onTap = onPress;
    return [tap];
  }, [onPress]);
  return (
    <View
      layout={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 8, gap: 2 }}
      gestureRecognizers={gestures}
    >
      <View
        layout={{ width: 20, height: 20 }}
        style={{ background: active ? '#111827' : '#d1d5db', cornerRadius: 10 }}
      />
      <Text fontSize={11} fontWeight={active ? 'semibold' : 'regular'} color={active ? '#111827' : '#6b7280'}>
        {label}
      </Text>
    </View>
  );
}

function ProductCard({ product }: { product: Product }) {
  const img = PHOTOS[product.art] ?? mugImg;
  return (
    <View layout={{ flex: 1, gap: 6 }}>
      <View layout={{ width: '100%', height: 156, overflow: 'hidden' }} style={{ background: '#f3f4f6', cornerRadius: 12 }}>
        <Image image={img} resizeMode="cover" layout={{ width: '100%', height: 156 }} />
      </View>
      <View layout={{ gap: 2 }}>
        <Text fontSize={14} fontWeight="semibold" color="#111827" numberOfLines={1}>
          {product.name}
        </Text>
        <Text fontSize={12} color="#6b7280" numberOfLines={1}>
          {product.maker}
        </Text>
      </View>
      <View layout={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Text fontSize={14} fontWeight="semibold" color="#111827">
          {money(product.price)}
        </Text>
        {product.was > 0 ? (
          <Text fontSize={12} color="#9ca3af">
            {'was ' + money(product.was)}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

export function App() {
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<'shop' | 'browse' | 'orders' | 'saved' | 'bag'>('shop');
  const popular = POPULAR as Product[];
  const categories = CATEGORIES as Array<{ id: string; label: string; art: string }>;
  const pairs: Array<[Product, Product | undefined]> = [
    [popular[0], popular[1]],
    [popular[2], popular[3]],
    [popular[4], popular[5]],
  ];

  return (
    <View layout={{ flex: 1, paddingTop: insets.top }} style={{ background: '#ffffff' }}>
      <View
        layout={{
          height: 48,
          paddingHorizontal: 16,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
        style={{ background: '#ffffff' }}
      >
        <Text fontSize={22} fontWeight="bold" color="#111827">
          Norrow
        </Text>
        <Text fontSize={12} color="#6b7280">
          {groupN(PRODUCTS.length) + ' items'}
        </Text>
      </View>

      <ScrollView layout={{ flex: 1 }} contentInsetAdjustmentBehavior="never">
        <ScrollViewContent layout={{ width: '100%', paddingHorizontal: 16, paddingBottom: 24, gap: 16 }}>
          {tab === 'orders' ? (
            <View layout={{ gap: 12, paddingTop: 4 }}>
              <View layout={{ gap: 2 }}>
                <Text fontSize={17} fontWeight="bold" color="#111827">
                  Past orders
                </Text>
                <Text fontSize={12} color="#6b7280">
                  {`${PAST_ORDERS.length} recent deliveries`}
                </Text>
              </View>
              {(PAST_ORDERS as Array<{ id: string; when: string; items: number; total: number; art: string }>).map((o) => (
                <View
                  key={o.id}
                  layout={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 }}
                  style={{ background: '#f9fafb', cornerRadius: 12 }}
                >
                  <Image
                    image={PHOTOS[o.art] ?? mugImg}
                    resizeMode="cover"
                    layout={{ width: 52, height: 52 }}
                  />
                  <View layout={{ flex: 1, gap: 2 }}>
                    <Text fontSize={14} fontWeight="semibold" color="#111827">
                      {`#${o.id} · ${money(o.total)}`}
                    </Text>
                    <Text fontSize={12} color="#6b7280">
                      {`${o.when} · ${o.items} ${o.items === 1 ? 'item' : 'items'}`}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          ) : (
            <>
              {/* Search bar */}
          <View
            layout={{
              height: 44,
              paddingHorizontal: 14,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
            }}
            style={{ background: '#f3f4f6', cornerRadius: 12 }}
          >
            <View layout={{ width: 16, height: 16 }} style={{ background: '#9ca3af', cornerRadius: 8 }} />
            <Text fontSize={14} color="#6b7280">
              {'Search ' + groupN(PRODUCTS.length) + ' products'}
            </Text>
          </View>

          {/* Hero banner */}
          <View
            layout={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
              padding: 16,
            }}
            style={{ background: '#111827', cornerRadius: 16 }}
          >
            <View layout={{ flex: 1, gap: 6, alignItems: 'flex-start' }}>
              <Text fontSize={11} fontWeight="semibold" color="#9ca3af">
                THE WINTER EDIT
              </Text>
              <Text fontSize={20} fontWeight="bold" color="#ffffff">
                Warm layers, made to last.
              </Text>
              <View
                layout={{ paddingHorizontal: 12, paddingVertical: 8, marginTop: 4 }}
                style={{ background: '#ffffff', cornerRadius: 8 }}
              >
                <Text fontSize={13} fontWeight="semibold" color="#111827">
                  Shop the edit
                </Text>
              </View>
            </View>
            <View layout={{ width: 104, height: 128, overflow: 'hidden' }} style={{ cornerRadius: 12 }}>
              <Image image={heroImg} resizeMode="cover" layout={{ width: 104, height: 128 }} />
            </View>
          </View>

          {/* 4 Categories */}
          <View layout={{ flexDirection: 'row', gap: 8 }}>
            {categories.map((c) => (
              <View key={c.id} layout={{ flex: 1, alignItems: 'center', gap: 6 }}>
                <View
                  layout={{ width: '100%', height: 72, overflow: 'hidden' }}
                  style={{ background: '#f3f4f6', cornerRadius: 12 }}
                >
                  <Image image={PHOTOS[c.art] ?? lampImg} resizeMode="cover" layout={{ width: '100%', height: 72 }} />
                </View>
                <Text fontSize={12} fontWeight="medium" color="#111827">
                  {c.label}
                </Text>
              </View>
            ))}
          </View>

          {/* Popular this week */}
          <View layout={{ gap: 12 }}>
            <View layout={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <View layout={{ gap: 2 }}>
                <Text fontSize={17} fontWeight="bold" color="#111827">
                  Popular this week
                </Text>
                <Text fontSize={12} color="#6b7280">
                  Updated just now
                </Text>
              </View>
              <Text fontSize={13} fontWeight="semibold" color="#111827">
                See all
              </Text>
            </View>
            {pairs.map(([a, b]) => (
              <View key={a.id} layout={{ flexDirection: 'row', gap: 12 }}>
                <ProductCard product={a} />
                {b ? <ProductCard product={b} /> : <View layout={{ flex: 1 }} />}
              </View>
            ))}
          </View>

          {/* Free shipping perk */}
          <View
            layout={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
              padding: 14,
            }}
            style={{ background: '#f9fafb', cornerRadius: 14 }}
          >
            <View layout={{ width: 28, height: 28 }} style={{ background: '#111827', cornerRadius: 14 }} />
            <View layout={{ flex: 1, gap: 2 }}>
              <Text fontSize={14} fontWeight="semibold" color="#111827">
                Free courier delivery over $75
              </Text>
              <Text fontSize={12} color="#6b7280">
                {`${PAST_ORDERS.length} past orders · Live tracking on every drop`}
              </Text>
            </View>
          </View>
            </>
          )}
        </ScrollViewContent>
      </ScrollView>

      {/* Bottom 5-tab bar */}
      <View layout={{ height: 1 }} style={{ background: '#e5e7eb' }} />
      <View
        layout={{
          flexDirection: 'row',
          paddingBottom: Math.max(8, insets.bottom),
          paddingTop: 4,
        }}
        style={{ background: '#ffffff' }}
      >
        <TabItem label="Shop" active={tab === 'shop'} onPress={() => setTab('shop')} />
        <TabItem label="Browse" active={tab === 'browse'} onPress={() => setTab('browse')} />
        <TabItem label="Orders" active={tab === 'orders'} onPress={() => setTab('orders')} />
        <TabItem label="Saved" active={tab === 'saved'} onPress={() => setTab('saved')} />
        <TabItem label="Bag" active={tab === 'bag'} onPress={() => setTab('bag')} />
      </View>
    </View>
  );
}
