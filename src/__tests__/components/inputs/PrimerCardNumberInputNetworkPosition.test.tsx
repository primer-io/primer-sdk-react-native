// @ts-expect-error
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

import { createElement } from 'react';
import { I18nManager, StyleSheet } from 'react-native';
// @ts-expect-error
import renderer, { act } from 'react-test-renderer';
import type { CardNetworkSelectorPosition } from '../../../models/PrimerSettings';

let mockPosition: CardNetworkSelectorPosition | undefined;
let mockSelectorVisible = false;

jest.mock('../../../Components/hooks/usePrimerCheckout', () => ({
  usePrimerCheckout: () => ({
    settings: { uiOptions: { cardFormUIOptions: { networkSelectorPosition: mockPosition } } },
  }),
}));

jest.mock('../../../Components/hooks/usePrimerCardForm', () => ({
  usePrimerCardForm: () => ({ cardNumber: '', errors: {} }),
}));

jest.mock('../../../Components/hooks/usePrimerCardNetwork', () => ({
  usePrimerCardNetwork: () => ({ network: null, iconSource: null }),
}));

jest.mock('../../../Components/hooks/usePrimerCardNetworkSelection', () => ({
  usePrimerCardNetworkSelection: () => ({ isSelectorVisible: mockSelectorVisible, isDualBadge: false }),
}));

jest.mock('../../../Components/internal/localization', () => ({
  usePrimerLocalization: () => ({ t: (key: string) => key }),
}));

jest.mock('../../../Components/PrimerCardNetworkSelector', () => {
  const react = jest.requireActual('react');
  const { InputFieldAnchorContext } = jest.requireActual('../../../Components/internal/inputFieldAnchor');
  return {
    PrimerCardNetworkSelector: () =>
      react.createElement('NetworkSelector', { fieldAnchor: react.useContext(InputFieldAnchorContext) }),
  };
});

import { PrimerCardNumberInput } from '../../../Components/inputs/PrimerCardNumberInput';
import { PrimerTextInput } from '../../../Components/inputs/PrimerTextInput';

function renderInput(position?: CardNetworkSelectorPosition) {
  mockPosition = position;
  let tree: any;
  act(() => {
    tree = renderer.create(createElement(PrimerCardNumberInput, { testID: 'card' }));
  });
  return tree;
}

const fieldProps = (tree: any) => tree.root.findByType(PrimerTextInput).props;

describe('PrimerCardNumberInput network position', () => {
  beforeEach(() => {
    mockSelectorVisible = false;
  });

  it('shows the network after the number by default, spaced from it', () => {
    const { leadingContent, trailingContent } = fieldProps(renderInput());

    expect(leadingContent).toBeUndefined();
    expect(trailingContent.props.testID).toBe('card-network-icon');
    expect(StyleSheet.flatten(trailingContent.props.style)).toMatchObject({ marginLeft: 8 });
  });

  it('shows the network before the number with START, spaced from it', () => {
    const { leadingContent, trailingContent } = fieldProps(renderInput('START'));

    expect(trailingContent).toBeUndefined();
    expect(leadingContent.props.testID).toBe('card-network-icon');
    expect(StyleSheet.flatten(leadingContent.props.style)).toMatchObject({ marginLeft: 0, marginRight: 8 });
  });

  it.each([
    ['LEFT', false, 'leadingContent'],
    ['LEFT', true, 'trailingContent'],
    ['RIGHT', false, 'trailingContent'],
    ['RIGHT', true, 'leadingContent'],
  ] as const)('keeps %s on its side when right-to-left is %s', (position, isRTL, side) => {
    const replaced = jest.replaceProperty(I18nManager, 'isRTL', isRTL);

    expect(fieldProps(renderInput(position))[side].props.testID).toBe('card-network-icon');
    replaced.restore();
  });

  it('anchors a leading network selector to the field, so its menu opens below the field', () => {
    mockSelectorVisible = true;
    const tree = renderInput('START');

    expect(tree.root.find((node: any) => node.type === 'NetworkSelector').props.fieldAnchor).not.toBeNull();
  });
});
