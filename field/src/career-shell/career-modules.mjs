/* GeoLab · Карьера геодезиста — lightweight ES-module bridge.
   Imports code only: ZERO JSON or OGG fetches happen on import.
   Wires career-radio-assets, career-flight-camera, and career-mobile-budget
   into the existing career-shell without adding a second core or radio card. */
import { createRadioCatalog, loadRadioCatalog } from '../career-radio/radio-catalog.mjs';
import { createRadioSfx } from '../career-radio/radio-sfx.mjs';
import { planFlight, sampleFlight, playFlight } from '../career-flight/flight-planner.mjs';
import { createGovernor, TIERS, DECOR } from '../career-mobile-budget/frame-budget.mjs';
import { createAssetQueue } from '../career-mobile-budget/asset-queue.mjs';

export const RADIO_CONTENT_URL = new URL('../career-radio/radio-content.json', import.meta.url).href;
export const RADIO_SFX_BASE_URL = new URL('../career-radio/sfx/', import.meta.url).href;

export function createShellModules() {
  return Object.freeze({
    createRadioCatalog,
    loadRadioCatalog,
    createRadioSfx,
    planFlight,
    sampleFlight,
    playFlight,
    createGovernor,
    createAssetQueue,
    TIERS,
    DECOR,
    RADIO_CONTENT_URL,
    RADIO_SFX_BASE_URL
  });
}

const api = createShellModules();
if (typeof window !== 'undefined') {
  window.GeoCareerModules = api;
  window.dispatchEvent(new Event('career:modules-ready'));
}
