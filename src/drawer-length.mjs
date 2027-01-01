import { tandemCutSizes } from './tandem.mjs';
import { moventoCutSizes } from './movento.mjs';
import { antaroNominalLength } from './antaro.mjs';
import { ballBearingCutSizes } from './ball-bearing-drawer.mjs';

// A null length means there is no valid drawer for the supplied space and settings.
export function effectiveDrawerLength(bounds, item) {
  if (!bounds || !item) return null;
  if (item.type === 'tandem') {
    const cut = tandemCutSizes(bounds, item);
    return cut ? (item.variant === 'tray' ? cut.nominalLength : cut.length + 10) : null;
  }
  if (item.type === 'movento') return moventoCutSizes(bounds,item)?.nominalLength ?? null;
  if (item.type === 'antaro') return antaroNominalLength(bounds, item);
  if (item.type === 'ballBearing') return ballBearingCutSizes(bounds, item)?.length ?? null;
  return null;
}
