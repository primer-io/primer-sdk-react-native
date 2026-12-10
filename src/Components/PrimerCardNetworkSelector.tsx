import { Fragment, useContext, useEffect, useRef, useState, type ComponentRef } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { usePrimerCardNetworkSelection } from './hooks/usePrimerCardNetworkSelection';
import { usePrimerCheckout } from './hooks/usePrimerCheckout';
import { Popover, type PopoverAnchor } from './internal/Popover';
import { CardNetworkBadge } from './internal/CardNetworkBadge';
import { InputFieldAnchorContext } from './internal/inputFieldAnchor';
import { usePrimerTheme } from './internal/theme';
import { toTextStyle } from './internal/theme/typography';
import { TRAILING_ICON_MARGIN } from './inputs/dimensions';
import { isNetworkSelectorAtStart } from './internal/cardNetwork';

const LOG = '[PrimerCardNetworkSelector]';

const CHEVRON_SIZE = 24;
const CHEVRON_GAP = 4;
const chevronDownIcon = require('./internal/screens/assets/chevron-down.png');

const isSameAnchor = (a: PopoverAnchor | null, b: PopoverAnchor) =>
  a != null && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;

function measureAnchor(
  trigger: ComponentRef<typeof View> | null,
  field: ComponentRef<typeof View> | null | undefined,
  onMeasured: (anchor: PopoverAnchor) => void
) {
  const anchorView = field ?? trigger;
  anchorView?.measureInWindow((x: number, y: number, width: number, height: number) =>
    onMeasured({ x, y, width, height })
  );
}

export interface PrimerCardNetworkSelectorProps {
  testID?: string;
}

// Leading or trailing adornment for the card-number input when 2+ networks are detected.
// Rendering modes (decided by usePrimerCardNetworkSelection and networkSelectorStyle):
//   - none      → returns null (caller falls back to its single-network icon)
//   - dual-badge → side-by-side badges, no chevron (EFTPOS + Visa case)
//   - inline     → one button per network, the selected one outlined
//   - selectable → selected badge + chevron, popover list on tap
export function PrimerCardNetworkSelector({ testID }: PrimerCardNetworkSelectorProps) {
  const tokens = usePrimerTheme();
  const cardFormOptions = usePrimerCheckout().settings?.uiOptions?.cardFormUIOptions;
  const isStart = isNetworkSelectorAtStart(cardFormOptions?.networkSelectorPosition);
  const numberSideGap = isStart ? styles.gapRight : styles.gapLeft;
  const { availableNetworks, displayedIdentifier, isSelectorVisible, isDualBadge, selectNetwork } =
    usePrimerCardNetworkSelection();
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [anchor, setAnchor] = useState<PopoverAnchor | null>(null);
  const anchorRef = useRef<PopoverAnchor | null>(null);
  const triggerRef = useRef<ComponentRef<typeof View>>(null);
  const fieldRef = useContext(InputFieldAnchorContext);

  const placeAnchor = (next: PopoverAnchor) => {
    if (isSameAnchor(anchorRef.current, next)) return;
    anchorRef.current = next;
    setAnchor(next);
  };

  useEffect(() => {
    if (!popoverOpen) return;
    let following = true;
    const follow = () =>
      measureAnchor(triggerRef.current, fieldRef?.current, (next) => {
        if (!following) return;
        placeAnchor(next);
        frame = requestAnimationFrame(follow);
      });
    let frame = requestAnimationFrame(follow);
    return () => {
      following = false;
      cancelAnimationFrame(frame);
    };
  }, [popoverOpen, fieldRef]);

  if (!isSelectorVisible && !isDualBadge) return null;

  if (isDualBadge) {
    return (
      <View style={[styles.row, numberSideGap]} testID={testID}>
        {availableNetworks.map((n, idx) => (
          <CardNetworkBadge
            key={n.identifier}
            identifier={n.identifier}
            marginLeft={idx === 0 ? undefined : 4}
            testID={testID ? `${testID}-badge-${n.identifier}` : undefined}
          />
        ))}
      </View>
    );
  }

  if (cardFormOptions?.networkSelectorStyle === 'INLINE') {
    return (
      <View style={[styles.row, numberSideGap]} testID={testID}>
        <View
          style={[
            styles.row,
            {
              borderColor: tokens.colors.borderOutlinedDefault,
              borderRadius: tokens.radii.small,
              borderWidth: tokens.widths.default,
            },
          ]}
        >
          {availableNetworks.map((n, idx) => {
            const isSelected = displayedIdentifier === n.identifier;
            const startRadius = idx === 0 ? tokens.radii.small : 0;
            const endRadius = idx === availableNetworks.length - 1 ? tokens.radii.small : 0;
            return (
              <Fragment key={n.identifier}>
                {idx === 0 ? null : (
                  <View
                    style={[
                      styles.divider,
                      { backgroundColor: tokens.colors.borderOutlinedDefault, width: tokens.widths.default },
                    ]}
                  />
                )}
                <Pressable
                  onPress={() => selectNetwork(n.identifier).catch(() => undefined)}
                  style={[
                    styles.inlineOption,
                    isSelected
                      ? {
                          borderBottomEndRadius: endRadius,
                          borderBottomStartRadius: startRadius,
                          borderColor: tokens.colors.borderOutlinedSelected,
                          borderTopEndRadius: endRadius,
                          borderTopStartRadius: startRadius,
                          borderWidth: tokens.widths.default,
                        }
                      : null,
                  ]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  accessibilityLabel={n.displayName}
                  testID={testID ? `${testID}-option-${n.identifier}` : undefined}
                >
                  <CardNetworkBadge identifier={n.identifier} />
                </Pressable>
              </Fragment>
            );
          })}
        </View>
      </View>
    );
  }

  const openPopover = () => {
    measureAnchor(triggerRef.current, fieldRef?.current, (measured) => {
      placeAnchor(measured);
      setPopoverOpen(true);
    });
  };
  const closePopover = () => setPopoverOpen(false);

  return (
    <View ref={triggerRef} collapsable={false}>
      <Pressable
        onPress={openPopover}
        style={[styles.trigger, numberSideGap]}
        testID={testID ? `${testID}-trigger` : undefined}
        accessibilityRole="button"
        accessibilityLabel="Select card network"
      >
        {displayedIdentifier ? <CardNetworkBadge identifier={displayedIdentifier} /> : null}
        <Image
          source={chevronDownIcon}
          style={[styles.chevron, { tintColor: tokens.colors.iconPrimary }]}
          resizeMode="contain"
        />
      </Pressable>
      <Popover
        visible={popoverOpen}
        onDismiss={closePopover}
        anchor={anchor}
        align={isStart ? 'start' : 'end'}
        testID={testID ? `${testID}-popover` : undefined}
      >
        {availableNetworks.map((n, idx) => {
          const isSelected = displayedIdentifier === n.identifier;
          const isLast = idx === availableNetworks.length - 1;
          return (
            <View key={n.identifier}>
              <Pressable
                onPress={async () => {
                  closePopover();
                  try {
                    await selectNetwork(n.identifier);
                  } catch (err) {
                    console.warn(`${LOG} selectNetwork failed: ${String(err)}`);
                  }
                }}
                style={({ pressed }) => [
                  styles.option,
                  pressed ? { backgroundColor: tokens.colors.backgroundSecondary } : null,
                ]}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                accessibilityLabel={n.displayName}
                testID={testID ? `${testID}-option-${n.identifier}` : undefined}
              >
                <View style={styles.checkSlot}>
                  {isSelected ? (
                    <Text
                      style={{
                        color: tokens.colors.textPrimary,
                        // A glyph, not text, so only the typeface follows the style.
                        fontFamily: tokens.typography.bodyLarge.fontFamily,
                        fontSize: tokens.typography.bodyLarge.fontSize,
                      }}
                    >
                      ✓
                    </Text>
                  ) : null}
                </View>
                <Text
                  style={{
                    color: tokens.colors.textPrimary,
                    ...toTextStyle(tokens.typography.bodyLarge),
                  }}
                >
                  {n.displayName}
                </Text>
              </Pressable>
              {isLast ? null : (
                <View style={[styles.separator, { backgroundColor: tokens.colors.borderOutlinedDefault }]} />
              )}
            </View>
          );
        })}
      </Popover>
    </View>
  );
}

const styles = StyleSheet.create({
  checkSlot: {
    alignItems: 'center',
    width: 20,
  },
  chevron: {
    height: CHEVRON_SIZE,
    marginHorizontal: CHEVRON_GAP,
    width: CHEVRON_SIZE,
  },
  divider: {
    alignSelf: 'stretch',
  },
  gapLeft: {
    paddingLeft: TRAILING_ICON_MARGIN,
  },
  gapRight: {
    paddingRight: TRAILING_ICON_MARGIN,
  },
  inlineOption: {
    alignItems: 'center',
    height: 26,
    justifyContent: 'center',
    width: 34,
  },
  option: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  row: {
    alignItems: 'center',
    flexDirection: 'row',
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 16,
  },
  trigger: {
    alignItems: 'center',
    flexDirection: 'row',
  },
});
