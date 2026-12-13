import { useEffect, useState } from 'react';
import { NativeModuleRegistry } from '@bake-native/react';
import { VARIANTS, money } from '../../src/data.js';
import {
  bagTotal,
  addToBag,
  removeFromBag,
  checkOut,
  bag$,
  checkout$,
  useSig,
  CARD_LIMIT,
  type Product,
} from './store';
import { Photo } from './Photo';
import { PHOTOS } from './photos.js';
import { IconBag, IconGift, IconAlert, IconMinus, IconPlus } from './Icons';

// The React version of ../src/Sheets.tsrx. Two <dialog>s: iOS and macOS present a SwiftUI sheet,
// Android a bottom sheet, the browser pins it to the bottom. The controls inside are the
// platform's own: a menu picker, a switch and a date picker.

// Share: Norrow's own native module, the Octane app's spec (native/norrow-share, a copy). The
// Octane app ships its implementation in Norrow.xcframework (`bake package`); this app has none,
// so it shares where a host registers one, and every other host (the Brownfield app, the web)
// hides the action.
function share(p: Product) {
  const norrowShare = NativeModuleRegistry.get<{ share(text: string, url: string): Promise<void> }>('NorrowShare');
  if (!norrowShare) return;
  norrowShare.share(p.name + ' · ' + money(p.price), 'https://norrow.example/p/' + p.id).catch(() => {});
}

export function ProductSheet({
  open,
  product: p,
  onClose,
}: {
  open: boolean;
  product: Product | null;
  onClose: () => void;
}) {
  const [variant, setVariant] = useState<string>(VARIANTS[0]);
  const [qty, setQty] = useState(1);
  const [gift, setGift] = useState(false);
  const [date, setDate] = useState('2026-11-28');

  // A newly opened product starts from the defaults.
  useEffect(() => {
    if (!open) return;
    setVariant(VARIANTS[0]);
    setQty(1);
    setGift(false);
  }, [open, p?.id]);

  const total = p ? p.price * qty + (gift ? 4 : 0) : 0;
  // Whether the host shares: false on the first screen (the bake cannot know what the host
  // installed), looked up after the first render.
  const [canShare, setCanShare] = useState(false);
  useEffect(() => setCanShare(NativeModuleRegistry.get('NorrowShare') !== null), []);

  return (
    <dialog open={open && !!p} aria-label="Product" onClose={onClose}>
      {p && (
        <div className="sheet">
          <div className="tile hero-tile">
            <Photo art={p.art} />
          </div>
          <div className="p-head">
            <div>
              <p className="p-name">{p.name}</p>
              <p className="muted">{p.maker + ' · ' + p.rating + ' rating'}</p>
            </div>
            <div className="p-price-col">
              <p className="p-price">{money(p.price)}</p>
              {p.was ? <p className="was">{'was ' + money(p.was)}</p> : null}
              {canShare && (
                <div role="button" className="share-link" aria-label="Share" onClick={() => share(p)}>
                  <span>Share</span>
                </div>
              )}
            </div>
          </div>
          <div className="opts">
            <label className="opt">
              <span className="opt-label">Color</span>
              <select value={variant} aria-label="Color" onChange={(e) => setVariant(e.currentTarget.value)}>
                {VARIANTS.map((v: string) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <div className="opt">
              <span className="opt-label">Quantity</span>
              <div className="stepper">
                <div
                  role="button"
                  className={qty > 1 ? 'step-btn' : 'step-btn off'}
                  aria-label="One fewer"
                  onClick={() => setQty(Math.max(1, qty - 1))}
                >
                  <IconMinus size={18} />
                </div>
                <span className="qty-value">{qty}</span>
                <div
                  role="button"
                  className={qty < 9 ? 'step-btn' : 'step-btn off'}
                  aria-label="One more"
                  onClick={() => setQty(Math.min(9, qty + 1))}
                >
                  <IconPlus size={18} />
                </div>
              </div>
            </div>
            <label className="opt">
              <span className="opt-label">
                <IconGift size={18} />
                <span>Gift wrap · $4</span>
              </span>
              <input
                type="checkbox"
                switch=""
                checked={gift}
                aria-label="Gift wrap"
                onChange={(e) => setGift(e.currentTarget.checked)}
              />
            </label>
            <label className="opt">
              <span className="opt-label">Deliver on</span>
              <input
                type="date"
                value={date}
                aria-label="Delivery date"
                onChange={(e) => setDate(e.currentTarget.value)}
              />
            </label>
          </div>
          <div className="actions">
            <div role="button" className="btn" onClick={onClose}>
              <span>Cancel</span>
            </div>
            <div
              role="button"
              className="btn btn-primary"
              onClick={() => {
                addToBag(p, variant, qty, gift);
                onClose();
              }}
            >
              <span>{'Add to bag · ' + money(total)}</span>
            </div>
          </div>
        </div>
      )}
    </dialog>
  );
}

export function BagSheet({
  open,
  onClose,
  onBrowse,
  onPlaced,
}: {
  open: boolean;
  onClose: () => void;
  onBrowse: () => void;
  onPlaced: () => void;
}) {
  const bag = useSig(bag$);
  const checkout = useSig(checkout$);
  const paying = checkout === 'paying';
  const declined = checkout === 'declined';
  const subtotal = bagTotal(bag);
  const delivery = subtotal >= 50 || subtotal === 0 ? 0 : 6;

  return (
    <dialog open={open} aria-label="Bag" onClose={onClose}>
      <div className="sheet">
        <p className="bag-title">Bag</p>
        {bag.length === 0 ? (
          <div className="empty">
            <div className="empty-icon">
              <IconBag />
            </div>
            <p className="empty-title">Your bag is empty</p>
            <p className="empty-body">Things you add show up here, ready to check out.</p>
            <div role="button" className="btn btn-sm" onClick={onBrowse}>
              <span>Browse products</span>
            </div>
          </div>
        ) : (
          <>
            <div>
              {bag.map((i) => (
                <div className="line" key={i.key}>
                  <div className="tile" style={{ width: '56px', height: '56px' }}>
                    <img className="photo" src={PHOTOS[i.product.art as keyof typeof PHOTOS]} alt="" />
                  </div>
                  <div className="line-body">
                    <p className="line-name">{i.product.name}</p>
                    <p className="muted">
                      {i.variant + ' · ' + i.qty + ' × ' + money(i.product.price) + (i.gift ? ' · gift wrap' : '')}
                    </p>
                  </div>
                  <div
                    role="button"
                    className="remove"
                    aria-label={'Remove ' + i.product.name}
                    aria-disabled={paying ? 'true' : 'false'}
                    onClick={() => {
                      if (!paying) removeFromBag(i.key);
                    }}
                  >
                    <svg
                      className="icon"
                      width={18}
                      height={18}
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.75"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M6.5 6.5l11 11" />
                      <path d="M17.5 6.5l-11 11" />
                    </svg>
                  </div>
                </div>
              ))}
            </div>
            <div className="sums">
              <div className="sum">
                <span>Subtotal</span>
                <span>{money(subtotal)}</span>
              </div>
              <div className="sum">
                <span>Delivery</span>
                <span>{delivery === 0 ? 'Free' : money(delivery)}</span>
              </div>
              <div className="sum sum-total">
                <span>Total</span>
                <span>{money(subtotal + delivery)}</span>
              </div>
            </div>
            {declined && (
              <div className="notice" role="alert">
                <IconAlert className="icon notice-icon" />
                <p className="notice-text">
                  {'Your card was declined for ' +
                    money(subtotal + delivery) +
                    '. It covers up to ' +
                    money(CARD_LIMIT) +
                    '; remove an item and try again. Your bag is saved.'}
                </p>
              </div>
            )}
            <div
              role="button"
              className="btn btn-primary btn-block"
              aria-disabled={paying ? 'true' : 'false'}
              onClick={() => {
                if (!paying) checkOut(subtotal + delivery, onPlaced);
              }}
            >
              {paying ? (
                <>
                  <progress className="pay-spinner" aria-label="Paying"></progress>
                  <span>Paying…</span>
                </>
              ) : (
                <span>{'Check out · ' + money(subtotal + delivery)}</span>
              )}
            </div>
          </>
        )}
      </div>
    </dialog>
  );
}
