import React, { useState } from 'react';
import { Image, Pressable, ScrollView, StatusBar, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
// @ts-ignore untyped JS module
import { CATEGORIES, groupN, money, PAST_ORDERS, POPULAR, PRODUCTS } from './norrow/data.js';

const HERO = require('./norrow/images/hero.jpg');
const PHOTOS: Record<string, number> = {
  mug: require('./norrow/images/mug.jpg'),
  lamp: require('./norrow/images/lamp.jpg'),
  chair: require('./norrow/images/chair.jpg'),
  plant: require('./norrow/images/plant.jpg'),
  candle: require('./norrow/images/candle.jpg'),
  tote: require('./norrow/images/tote.jpg'),
  sneaker: require('./norrow/images/sneaker.jpg'),
  glasses: require('./norrow/images/glasses.jpg'),
  headphones: require('./norrow/images/headphones.jpg'),
  watch: require('./norrow/images/watch.jpg'),
  backpack: require('./norrow/images/backpack.jpg'),
  bottle: require('./norrow/images/bottle.jpg'),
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

export function NorrowScreen() {
  const [tab, setTab] = useState<'shop' | 'browse' | 'orders' | 'saved' | 'bag'>('shop');
  const popular = POPULAR as Product[];
  const categories = CATEGORIES as Array<{ id: string; label: string; art: string }>;
  const pairs: Array<[Product, Product | undefined]> = [
    [popular[0], popular[1]],
    [popular[2], popular[3]],
    [popular[4], popular[5]],
  ];

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <StatusBar barStyle="dark-content" />
      <View style={styles.header}>
        <Text style={styles.brand}>Norrow</Text>
        <Text style={styles.count}>{groupN(PRODUCTS.length) + ' items'}</Text>
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.body}>
        {tab === 'orders' ? (
          <View style={styles.section}>
            <View>
              <Text style={styles.sectionTitle}>Past orders</Text>
              <Text style={styles.muted}>{`${PAST_ORDERS.length} recent deliveries`}</Text>
            </View>
            {(PAST_ORDERS as Array<{ id: string; when: string; items: number; total: number; art: string }>).map((o) => (
              <View key={o.id} style={styles.perk}>
                <Image
                  source={PHOTOS[o.art] ?? PHOTOS.mug}
                  style={{ width: 52, height: 52, borderRadius: 10 }}
                  resizeMode="cover"
                  fadeDuration={0}
                />
                <View style={styles.perkBody}>
                  <Text style={styles.perkTitle}>{`#${o.id} · ${money(o.total)}`}</Text>
                  <Text style={styles.muted}>{`${o.when} · ${o.items} ${o.items === 1 ? 'item' : 'items'}`}</Text>
                </View>
              </View>
            ))}
          </View>
        ) : (
          <>
            <View style={styles.search}>
          <View style={styles.searchDot} />
          <Text style={styles.searchText}>{'Search ' + groupN(PRODUCTS.length) + ' products'}</Text>
        </View>

        <View style={styles.banner}>
          <View style={styles.bannerBody}>
            <Text style={styles.bannerEyebrow}>THE WINTER EDIT</Text>
            <Text style={styles.bannerTitle}>Warm layers, made to last.</Text>
            <View style={styles.bannerBtn}>
              <Text style={styles.bannerBtnText}>Shop the edit</Text>
            </View>
          </View>
          <Image source={HERO} style={styles.bannerPhoto} resizeMode="cover" fadeDuration={0} />
        </View>

        <View style={styles.cats}>
          {categories.map((c) => (
            <View key={c.id} style={styles.cat}>
              <Image source={PHOTOS[c.art] ?? PHOTOS.lamp} style={styles.catTile} resizeMode="cover" fadeDuration={0} />
              <Text style={styles.catLabel}>{c.label}</Text>
            </View>
          ))}
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHead}>
            <View>
              <Text style={styles.sectionTitle}>Popular this week</Text>
              <Text style={styles.muted}>Updated just now</Text>
            </View>
            <Text style={styles.link}>See all</Text>
          </View>
          {pairs.map(([a, b]) => (
            <View key={a.id} style={styles.gridRow}>
              <View style={styles.card}>
                <Image source={PHOTOS[a.art] ?? PHOTOS.mug} style={styles.cardImg} resizeMode="cover" fadeDuration={0} />
                <Text style={styles.cardName} numberOfLines={1}>{a.name}</Text>
                <Text style={styles.cardMaker} numberOfLines={1}>{a.maker}</Text>
                <View style={styles.priceRow}>
                  <Text style={styles.price}>{money(a.price)}</Text>
                  {a.was > 0 ? <Text style={styles.was}>{'was ' + money(a.was)}</Text> : null}
                </View>
              </View>
              {b ? (
                <View style={styles.card}>
                  <Image source={PHOTOS[b.art] ?? PHOTOS.mug} style={styles.cardImg} resizeMode="cover" fadeDuration={0} />
                  <Text style={styles.cardName} numberOfLines={1}>{b.name}</Text>
                  <Text style={styles.cardMaker} numberOfLines={1}>{b.maker}</Text>
                  <View style={styles.priceRow}>
                    <Text style={styles.price}>{money(b.price)}</Text>
                    {b.was > 0 ? <Text style={styles.was}>{'was ' + money(b.was)}</Text> : null}
                  </View>
                </View>
              ) : (
                <View style={styles.card} />
              )}
            </View>
          ))}
        </View>

        <View style={styles.perk}>
          <View style={styles.perkDot} />
          <View style={styles.perkBody}>
            <Text style={styles.perkTitle}>Free courier delivery over $75</Text>
            <Text style={styles.muted}>{`${PAST_ORDERS.length} past orders · Live tracking on every drop`}</Text>
          </View>
        </View>
          </>
        )}
      </ScrollView>

      <View style={styles.tabBar}>
        {(['shop', 'browse', 'orders', 'saved', 'bag'] as const).map((t) => {
          const active = tab === t;
          const label = t[0].toUpperCase() + t.slice(1);
          return (
            <Pressable
              key={t}
              style={styles.tabItem}
              accessible
              accessibilityRole="button"
              accessibilityLabel={label}
              accessibilityActions={[{ name: 'activate' }]}
              onAccessibilityAction={(e) => {
                if (e.nativeEvent.actionName === 'activate') setTab(t);
              }}
              onPress={() => setTab(t)}
            >
              <View style={[styles.tabDot, active && styles.tabDotActive]} />
              <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#ffffff' },
  header: { height: 48, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brand: { fontSize: 22, fontWeight: '700', color: '#111827' },
  count: { fontSize: 12, color: '#6b7280' },
  scroll: { flex: 1 },
  body: { paddingHorizontal: 16, paddingBottom: 24, gap: 16 },
  search: { height: 44, paddingHorizontal: 14, borderRadius: 12, backgroundColor: '#f3f4f6', flexDirection: 'row', alignItems: 'center', gap: 10 },
  searchDot: { width: 16, height: 16, borderRadius: 8, backgroundColor: '#9ca3af' },
  searchText: { fontSize: 14, color: '#6b7280' },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 16, backgroundColor: '#111827' },
  bannerBody: { flex: 1, gap: 6, alignItems: 'flex-start' },
  bannerEyebrow: { fontSize: 11, fontWeight: '600', color: '#9ca3af' },
  bannerTitle: { fontSize: 20, fontWeight: '700', color: '#ffffff' },
  bannerBtn: { marginTop: 4, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, backgroundColor: '#ffffff' },
  bannerBtnText: { fontSize: 13, fontWeight: '600', color: '#111827' },
  bannerPhoto: { width: 104, height: 128, borderRadius: 12 },
  cats: { flexDirection: 'row', gap: 8 },
  cat: { flex: 1, alignItems: 'center', gap: 6 },
  catTile: { width: '100%', height: 72, borderRadius: 12, backgroundColor: '#f3f4f6' },
  catLabel: { fontSize: 12, fontWeight: '500', color: '#111827' },
  section: { gap: 12 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { fontSize: 17, fontWeight: '700', color: '#111827' },
  muted: { fontSize: 12, color: '#6b7280' },
  link: { fontSize: 13, fontWeight: '600', color: '#111827' },
  gridRow: { flexDirection: 'row', gap: 12 },
  card: { flex: 1, gap: 4 },
  cardImg: { width: '100%', height: 156, borderRadius: 12, backgroundColor: '#f3f4f6' },
  cardName: { fontSize: 14, fontWeight: '600', color: '#111827', marginTop: 2 },
  cardMaker: { fontSize: 12, color: '#6b7280' },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  price: { fontSize: 14, fontWeight: '600', color: '#111827' },
  was: { fontSize: 12, color: '#9ca3af' },
  perk: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 14, backgroundColor: '#f9fafb', borderWidth: 1, borderColor: '#e5e7eb' },
  perkDot: { width: 28, height: 28, borderRadius: 14, backgroundColor: '#111827' },
  perkBody: { flex: 1, gap: 2 },
  perkTitle: { fontSize: 14, fontWeight: '600', color: '#111827' },
  tabBar: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#e5e7eb', backgroundColor: '#ffffff', paddingTop: 6, paddingBottom: 4 },
  tabItem: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3, paddingVertical: 4 },
  tabDot: { width: 20, height: 20, borderRadius: 10, backgroundColor: '#d1d5db' },
  tabDotActive: { backgroundColor: '#111827' },
  tabLabel: { fontSize: 11, color: '#6b7280' },
  tabLabelActive: { color: '#111827', fontWeight: '600' },
});
