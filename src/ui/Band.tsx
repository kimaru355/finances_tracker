import { View } from 'react-native';
import type { PurposeTotal } from '../data/summary';
import { hero, heroPurposes } from './theme';

const LAYERS = 3;
const SHOWN = 6;

/**
 * The month's spending as stacked, slanted layers like the logo's: each purpose takes a share of the width.
 * The list below the band carries the names and amounts.
 */
export function Band({ totals, spending }: { totals: PurposeTotal[]; spending: number }) {
  const labelled = totals.filter((total) => total.name !== null);
  const top = labelled.slice(0, SHOWN);
  const rest = spending - top.reduce((sum, total) => sum + total.amount, 0);
  // Purposes keep one order from month to month, so the band can be compared at a glance.
  const parts = [...top]
    .sort((a, b) => (a.colour ?? 99) - (b.colour ?? 99) || a.id! - b.id!)
    .map((total) => ({ key: String(total.id), amount: total.amount, colour: total.colour === null ? hero.rest : heroPurposes[total.colour] }));
  if (rest > 0) parts.push({ key: 'rest', amount: rest, colour: hero.rest });

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={
        spending > 0
          ? `Spending by purpose: ${totals.slice(0, SHOWN).map((t) => `${t.name ?? 'not labelled'} ${Math.round((t.amount / spending) * 100)}%`).join(', ')}`
          : 'No spending yet'
      }
      style={{ gap: 4 }}>
      {Array.from({ length: LAYERS }, (_, layer) => (
        <View key={layer} style={{ flexDirection: 'row', height: 14, gap: 3, marginHorizontal: 4, transform: [{ skewX: '-27deg' }] }}>
          {parts.length
            ? parts.map((part) => (
                <View key={part.key} style={{ flexGrow: part.amount, flexBasis: 0, minWidth: 3, backgroundColor: part.colour }} />
              ))
            : <View style={{ flex: 1, backgroundColor: hero.button }} />}
        </View>
      ))}
    </View>
  );
}
