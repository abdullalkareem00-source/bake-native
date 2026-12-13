import { useState, useEffect } from 'octane';
import { VARIANTS, money } from './data.js';
import { bag$, bagTotal, addToBag, removeFromBag, checkout$, checkOut } from './store.tsrx';
import { Photo } from './Photo.tsrx';
import { PHOTOS } from './photos.js';
import { CARD_LIMIT } from './store.tsrx';
import { IconBag, IconGift, IconAlert, IconMinus, IconPlus } from './Icons.tsrx';
import { NativeModuleRegistry } from '@bake-native/octane';

// Share: Norrow's own native module (native/ios/NorrowShareModule.swift, shipped in Norrow.xcframework
// by `bake package`). Hosts without it (web, the other native hosts) hide the action.
function share(p) {
  const norrowShare = NativeModuleRegistry.get('NorrowShare');
  if (!norrowShare) return;
  norrowShare.share(p.name + ' · ' + money(p.price), 'https://norrow.example/p/' + p.id).catch(() => {});
}

// Two <dialog>s: iOS and macOS present a SwiftUI sheet, Android a bottom sheet, the browser pins
// it to the bottom. The controls inside are the platform's own: a menu picker, a switch
// and a date picker.


export function ProductSheet(props) @{
  const p = props.product;
  const [variant, setVariant] = useState(VARIANTS[0]);
  const [qty, setQty] = useState(1);
  const [gift, setGift] = useState(false);
  const [date, setDate] = useState('2026-11-28');

  // A newly opened product starts from the defaults.
  useEffect(() => {
    if (!props.open) return;
    setVariant(VARIANTS[0]);
    setQty(1);
    setGift(false);
  }, [props.open, p?.id]);

  const total = p ? p.price * qty + (gift ? 4 : 0) : 0;
  // Whether the host shares: false on the first screen (the bake cannot know what the host
  // installed), looked up after the first render.
  const [canShare, setCanShare] = useState(false);
  useEffect(() => setCanShare(NativeModuleRegistry.get('NorrowShare') !== null), []);

  <dialog open={props.open && !!p} aria-label="Product" onClose={props.onClose}>
    <style>
      .sheet { display: flex; flex-direction: column; gap: var(--s-2); padding: var(--s-1) var(--s-2) var(--s-2);
        color: var(--text); font-family: var(--font-sans, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif); accent-color: var(--accent); }
      .hero-tile { height: 168px; }
      .p-head { display: flex; align-items: flex-start; justify-content: space-between; gap: var(--s-2); }
      .p-name { font-size: var(--t-title); font-weight: 700; line-height: 1.2; letter-spacing: -0.02em; }
      .p-price-col { display: flex; flex-direction: column; align-items: flex-end; gap: var(--s-half); }
      .p-price { font-size: var(--t-headline); font-weight: 600; }
      .opts { display: flex; flex-direction: column; border-top: 1px solid var(--border); }
      .opt { display: flex; align-items: center; justify-content: space-between; gap: var(--s-2); min-height: 52px;
        border-bottom: 1px solid var(--border); }
      .opt-label { display: flex; align-items: center; gap: var(--s-1); font-size: var(--t-body); font-weight: 500; }
      .stepper { display: flex; align-items: center; gap: var(--s-1); }
      .step-btn { display: flex; align-items: center; justify-content: center; width: var(--control-sm); height: var(--control-sm);
        border: 1px solid var(--fill-strong); border-radius: var(--r-md); color: var(--text); cursor: pointer; }
      .step-btn.off { opacity: 0.4; }
      .qty-value { width: 24px; text-align: center; font-size: var(--t-body); font-weight: 600; }
      .actions { display: grid; grid-template-columns: 1fr 2fr; gap: var(--s-1); }
      .share-link { font-size: var(--t-label); font-weight: 600; color: var(--accent); cursor: pointer; }
    </style>
    @if (p) {
      <div class="sheet">
        <div class="tile hero-tile"><Photo art={p.art} /></div>
        <div class="p-head">
          <div>
            <p class="p-name">{p.name}</p>
            <p class="muted">{p.maker + ' · ' + p.rating + ' rating'}</p>
          </div>
          <div class="p-price-col">
            <p class="p-price">{money(p.price)}</p>
            @if (p.was) {
              <p class="was">{'was ' + money(p.was)}</p>
            }
            @if (canShare) {
              <div role="button" class="share-link" aria-label="Share" onClick={() => share(p)}><span>Share</span></div>
            }
          </div>
        </div>
        <div class="opts">
          <label class="opt">
            <span class="opt-label">Color</span>
            <select value={variant} aria-label="Color" onChange={(e) => setVariant(e.target.value)}>
              @for (const v of VARIANTS; key v) {
                <option value={v}>{v as string}</option>
              }
            </select>
          </label>
          <div class="opt">
            <span class="opt-label">Quantity</span>
            <div class="stepper">
              <div role="button" class={qty > 1 ? 'step-btn' : 'step-btn off'} aria-label="One fewer" onClick={() => setQty(Math.max(1, qty - 1))}>
                <IconMinus size={18} />
              </div>
              <span class="qty-value">{qty}</span>
              <div role="button" class={qty < 9 ? 'step-btn' : 'step-btn off'} aria-label="One more" onClick={() => setQty(Math.min(9, qty + 1))}>
                <IconPlus size={18} />
              </div>
            </div>
          </div>
          <label class="opt">
            <span class="opt-label"><IconGift size={18} /><span>Gift wrap · $4</span></span>
            <input type="checkbox" switch checked={gift} aria-label="Gift wrap" onChange={(e) => setGift(e.target.checked)} />
          </label>
          <label class="opt">
            <span class="opt-label">Deliver on</span>
            <input type="date" value={date} aria-label="Delivery date" onChange={(e) => setDate(e.target.value)} />
          </label>
        </div>
        <div class="actions">
          <div role="button" class="btn" onClick={props.onClose}><span>Cancel</span></div>
          <div role="button" class="btn btn-primary" onClick={() => { addToBag(p, variant, qty, gift); props.onClose(); }}>
            <span>{'Add to bag · ' + money(total)}</span>
          </div>
        </div>
      </div>
    }
  </dialog>
}

export function BagSheet(props) @{
  const bag = bag$.get();
  const paying = checkout$.get() === 'paying';
  const declined = checkout$.get() === 'declined';
  const subtotal = bagTotal(bag);
  const delivery = subtotal >= 50 || subtotal === 0 ? 0 : 6;

  <dialog open={props.open} aria-label="Bag" onClose={props.onClose}>
    <style>
      .sheet { display: flex; flex-direction: column; gap: var(--s-2); padding: var(--s-1) var(--s-2) var(--s-2);
        color: var(--text); font-family: var(--font-sans, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif); accent-color: var(--accent); }
      .bag-title { font-size: var(--t-title); font-weight: 700; letter-spacing: -0.02em; }
      .line { display: flex; align-items: center; gap: var(--s-2); height: 72px; border-bottom: 1px solid var(--border); }
      .line-body { flex: 1; display: flex; flex-direction: column; gap: var(--s-half); min-width: 0; }
      .line-name { font-size: var(--t-body); font-weight: 600; }
      .remove { display: flex; align-items: center; justify-content: center; width: var(--control-sm); height: var(--control-sm);
        padding: 0; border: 0; border-radius: var(--r-md); background: var(--fill); color: var(--text); cursor: pointer; }
      .sums { display: flex; flex-direction: column; gap: var(--s-1); margin-top: var(--s-1); }
      .sum { display: flex; justify-content: space-between; font-size: var(--t-body); color: var(--text-2); }
      .sum-total { margin-top: var(--s-half); padding-top: var(--s-2); border-top: 1px solid var(--border); color: var(--text); font-weight: 600; font-size: var(--t-headline); }
      .pay-spinner { width: 18px; height: 18px; }
    </style>
    <div class="sheet">
      <p class="bag-title">Bag</p>
      @if (bag.length === 0) {
        <div class="empty">
          <div class="empty-icon"><IconBag /></div>
          <p class="empty-title">Your bag is empty</p>
          <p class="empty-body">Things you add show up here, ready to check out.</p>
          <div role="button" class="btn btn-sm" onClick={() => props.onBrowse()}><span>Browse products</span></div>
        </div>
      } @else {
        <>
          <div>
            @for (const i of bag; key i.key) {
              <div class="line">
                <div class="tile" style={{ width: '56px', height: '56px' }}><img class="photo" src={PHOTOS[i.product.art]} alt="" /></div>
                <div class="line-body">
                  <p class="line-name">{i.product.name}</p>
                  <p class="muted">{i.variant + ' · ' + i.qty + ' × ' + money(i.product.price) + (i.gift ? ' · gift wrap' : '')}</p>
                </div>
                <div role="button" class="remove" aria-label={'Remove ' + i.product.name} aria-disabled={paying ? 'true' : 'false'} onClick={() => { if (!paying) removeFromBag(i.key); }}>
                  <svg class="icon" width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M6.5 6.5l11 11" />
                    <path d="M17.5 6.5l-11 11" />
                  </svg>
                </div>
              </div>
            }
          </div>
          <div class="sums">
            <div class="sum"><span>Subtotal</span><span>{money(subtotal)}</span></div>
            <div class="sum"><span>Delivery</span><span>{delivery === 0 ? 'Free' : money(delivery)}</span></div>
            <div class="sum sum-total"><span>Total</span><span>{money(subtotal + delivery)}</span></div>
          </div>
          @if (declined) {
            <div class="notice" role="alert">
              <IconAlert class="icon notice-icon" />
              <p class="notice-text">{'Your card was declined for ' + money(subtotal + delivery) + '. It covers up to ' + money(CARD_LIMIT) + '; remove an item and try again. Your bag is saved.'}</p>
            </div>
          }
          <div role="button" class="btn btn-primary btn-block" aria-disabled={paying ? 'true' : 'false'} onClick={() => { if (!paying) checkOut(subtotal + delivery, props.onPlaced); }}>
            @if (paying) {
              <>
                <progress class="pay-spinner" aria-label="Paying"></progress>
                <span>Paying…</span>
              </>
            } @else {
              <span>{'Check out · ' + money(subtotal + delivery)}</span>
            }
          </div>
        </>
      }
    </div>
  </dialog>
}
