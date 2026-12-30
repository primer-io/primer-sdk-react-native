import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { I18nManager, Image, Platform, StyleSheet, Text, View, type TextInputProps } from 'react-native';
import { PrimerTextInput } from './PrimerTextInput';
import { caretFromDigitIndex, countDigits, countDigitsBefore, targetDigitIndex } from './caret';
import { PLACEHOLDER_ICON_HEIGHT, PLACEHOLDER_ICON_WIDTH, TRAILING_ICON_MARGIN } from './dimensions';
import { usePrimerLocalization } from '../internal/localization';
import { usePrimerTheme } from '../internal/theme';
import { toTextStyle } from '../internal/theme/typography';
import { usePrimerCardForm } from '../hooks/usePrimerCardForm';
import { usePrimerCheckout } from '../hooks/usePrimerCheckout';
import { usePrimerCardNetwork } from '../hooks/usePrimerCardNetwork';
import { usePrimerCardNetworkSelection } from '../hooks/usePrimerCardNetworkSelection';
import { PrimerCardNetworkSelector } from '../PrimerCardNetworkSelector';
import { getNetworkAbbreviation, isNetworkSelectorAtStart } from '../internal/cardNetwork';
import { useShownNetworkSurcharge } from '../internal/useShownNetworkSurcharge';
import type { PrimerCardNumberInputProps, PrimerTextInputRef } from '../types/CardInputTypes';

type SelectionChangeHandler = NonNullable<TextInputProps['onSelectionChange']>;

const placeholderSource = require('../../assets/images/ic-card-placeholder.png');

export const PrimerCardNumberInput = forwardRef<PrimerTextInputRef, PrimerCardNumberInputProps>(
  function PrimerCardNumberInput({ placeholder, label, inputStyle, ...rest }, ref) {
    const cardForm = usePrimerCardForm();
    const { t } = usePrimerLocalization();
    const resolvedLabel = label ?? t('primer_card_form_label_number');
    const resolvedPlaceholder = placeholder ?? t('primer_card_form_placeholder_number');
    const { network, iconSource } = usePrimerCardNetwork();
    const { isSelectorVisible, isDualBadge } = usePrimerCardNetworkSelection();
    const showSelector = isSelectorVisible || isDualBadge;
    const { surchargeAmount } = useShownNetworkSurcharge();
    const tokens = usePrimerTheme();
    const isNetworkLeading = isNetworkSelectorAtStart(
      usePrimerCheckout().settings?.uiOptions?.cardFormUIOptions?.networkSelectorPosition
    );
    const abbreviation = iconSource == null && network ? getNetworkAbbreviation(network) : '';

    const innerRef = useRef<PrimerTextInputRef>(null);
    const lastSelectionRef = useRef({ start: 0, end: 0 });
    const pendingDigitIndexRef = useRef<number | null>(null);

    // Proxy focus/blur/setCaret to parent while keeping caret logic using innerRef.
    useImperativeHandle(
      ref,
      () => ({
        focus: () => innerRef.current?.focus(),
        blur: () => innerRef.current?.blur(),
        setCaret: (start: number, end?: number) => innerRef.current?.setCaret(start, end),
      }),
      []
    );

    useEffect(() => {
      if (pendingDigitIndexRef.current == null) return;
      const pos = caretFromDigitIndex(cardForm.cardNumber, pendingDigitIndexRef.current);
      innerRef.current?.setCaret(pos);
      pendingDigitIndexRef.current = null;
    }, [cardForm.cardNumber]);

    const handleChangeText = (text: string) => {
      const prev = cardForm.cardNumber;
      const prevCaret = lastSelectionRef.current.start;
      const prevDigits = countDigits(prev);
      const nextDigits = countDigits(text);

      // Smart separator-delete: backspacing a space deletes the digit before it.
      if (prevDigits === nextDigits && text.length < prev.length) {
        const digitsBefore = countDigitsBefore(prev, prevCaret);
        if (digitsBefore > 0) {
          const raw = text.replace(/\D/g, '');
          const adjusted = raw.slice(0, digitsBefore - 1) + raw.slice(digitsBefore);
          pendingDigitIndexRef.current = digitsBefore - 1;
          cardForm.updateCardNumber(adjusted);
          return;
        }
      }

      pendingDigitIndexRef.current = targetDigitIndex(prev, prevCaret, text);
      cardForm.updateCardNumber(text);
    };

    const handleSelectionChange: SelectionChangeHandler = (e) => {
      lastSelectionRef.current = e.nativeEvent.selection;
    };

    const testID = (suffix: string) => (rest.testID ? `${rest.testID}-${suffix}` : undefined);

    // Three mutually exclusive network states, read top to bottom.
    const renderNetworkContent = () => {
      if (showSelector) {
        return <PrimerCardNetworkSelector testID={testID('network-selector')} />;
      }

      if (abbreviation) {
        return (
          <View
            style={[
              styles.abbreviationChip,
              isNetworkLeading && styles.leading,
              {
                borderColor: tokens.colors.borderOutlinedDefault,
                borderRadius: tokens.radii.small,
                borderWidth: tokens.widths.default,
              },
            ]}
            testID={testID('network-abbreviation')}
          >
            <Text
              style={{
                color: tokens.colors.textPrimary,
                ...toTextStyle(tokens.typography.bodySmall),
              }}
            >
              {abbreviation}
            </Text>
          </View>
        );
      }

      return (
        <Image
          source={iconSource ?? placeholderSource}
          style={[styles.placeholder, isNetworkLeading && styles.leading]}
          resizeMode="contain"
          testID={testID('network-icon')}
        />
      );
    };

    const surcharge = surchargeAmount ? (
      <View
        style={[
          styles.surcharge,
          isNetworkLeading && styles.leading,
          {
            backgroundColor: tokens.colors.backgroundSecondary,
            borderRadius: tokens.radii.xsmall,
            paddingHorizontal: tokens.spacing.xsmall,
            paddingVertical: tokens.spacing.xxsmall,
          },
        ]}
      >
        <Text
          style={{ color: tokens.colors.textPrimary, ...toTextStyle(tokens.typography.bodySmall) }}
          testID={testID('surcharge')}
        >
          {surchargeAmount}
        </Text>
      </View>
    ) : null;

    return (
      <PrimerTextInput
        ref={innerRef}
        value={cardForm.cardNumber}
        onChangeText={handleChangeText}
        onFocus={() => cardForm.markFieldFocused('cardNumber')}
        onBlur={() => cardForm.markFieldBlurred('cardNumber')}
        keyboardType="number-pad"
        maxLength={cardForm.cardNumberMaxLength}
        autoComplete="cc-number"
        textContentType="creditCardNumber"
        label={resolvedLabel}
        placeholder={resolvedPlaceholder}
        error={cardForm.errors.cardNumber}
        onSelectionChange={handleSelectionChange}
        inputStyle={[Platform.OS === 'android' && I18nManager.isRTL && styles.leftToRight, inputStyle]}
        leadingContent={
          isNetworkLeading ? (
            <>
              {renderNetworkContent()}
              {surcharge}
            </>
          ) : undefined
        }
        trailingContent={
          isNetworkLeading ? undefined : (
            <>
              {surcharge}
              {renderNetworkContent()}
            </>
          )
        }
        {...rest}
      />
    );
  }
);

const styles = StyleSheet.create({
  abbreviationChip: {
    alignItems: 'center',
    height: PLACEHOLDER_ICON_HEIGHT,
    justifyContent: 'center',
    marginLeft: TRAILING_ICON_MARGIN,
    width: PLACEHOLDER_ICON_WIDTH,
  },
  leading: {
    marginLeft: 0,
    marginRight: TRAILING_ICON_MARGIN,
  },
  leftToRight: {
    direction: 'ltr',
    textAlign: 'right',
  },
  placeholder: {
    height: PLACEHOLDER_ICON_HEIGHT,
    marginLeft: TRAILING_ICON_MARGIN,
    width: PLACEHOLDER_ICON_WIDTH,
  },
  surcharge: {
    marginLeft: TRAILING_ICON_MARGIN,
  },
});
