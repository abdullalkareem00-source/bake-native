// The app's translations: a table in the bundle, picked synchronously by locale(). The first
// render reads nothing else that depends on the device (no Intl, dates, props or native
// reads), so each locale's baked first screen is exactly the screen JS renders.
export const STRINGS = {
  en: {
    title: 'Your orders',
    subtitle: 'Three deliveries this week',
    rows: ['Coffee beans, 1 kg', 'Oat milk, 6 pack', 'Paper filters'],
    action: 'Reorder all',
    saved: 'Restart to apply language',
  },
  ar: {
    title: 'طلباتك',
    subtitle: 'ثلاث عمليات توصيل هذا الأسبوع',
    rows: ['حبوب القهوة، 1 كجم', 'حليب الشوفان، عبوة من 6', 'فلاتر ورقية'],
    action: 'إعادة طلب الكل',
    saved: 'أعد التشغيل لتطبيق اللغة',
  },
  ko: {
    title: '주문 내역',
    subtitle: '이번 주 배송 3건',
    rows: ['원두 1kg', '귀리 우유 6개입', '종이 필터'],
    action: '모두 다시 주문',
    saved: '언어를 적용하려면 다시 시작하세요',
  },
};
