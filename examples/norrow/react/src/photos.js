// Product photos: bundle assets (bake build copies and hashes them and records their size, so the
// baked first screen lays them out and draws them before JS). The images are copies of
// ../../src/images (bake build bundles media from inside the project only); CC0, see
// images/CREDITS.md.
import mug from './images/mug.jpg';
import lamp from './images/lamp.jpg';
import chair from './images/chair.jpg';
import plant from './images/plant.jpg';
import candle from './images/candle.jpg';
import tote from './images/tote.jpg';
import sneaker from './images/sneaker.jpg';
import glasses from './images/glasses.jpg';
import headphones from './images/headphones.jpg';
import watch from './images/watch.jpg';
import backpack from './images/backpack.jpg';
import bottle from './images/bottle.jpg';
import hero from './images/hero.jpg';

export const PHOTOS = { mug, lamp, chair, plant, candle, tote, sneaker, glasses, headphones, watch, backpack, bottle };
export const HERO = hero;
