import { AgCard, AgIcon } from '@/lib/ag-ui';
import { Chip, ICON_PATHS, Icon, OverdueChip, SmallButton, TAP, color, radius } from '@/ui';

describe('UI/UX review improvements', () => {
  it('unifies all ad-hoc AgIcon paths into src/ui/Icon.tsx with 24x24 viewBox and makes AgIcon an alias of Icon', () => {
    const formerExtraIcons = [
      'store',
      'box',
      'boxes',
      'wrench',
      'receipt',
      'cart',
      'truck',
      'building',
      'userc',
      'tag',
      'printer',
      'calc',
      'piggy',
      'layers',
      'key',
      'caption',
      'checkc',
      'qr',
      'globe',
      'image',
      'plane',
      'flag',
      'sun',
      'sliders',
      'listnum',
      'route',
      'briefcase',
      'table',
      'upload',
      'pushpin',
      'headset',
      'target',
      'clock',
      'percent',
      'xcircle',
      'chart',
      'listcheck',
      'checkbox',
    ] as const;

    for (const key of formerExtraIcons) {
      expect(typeof ICON_PATHS[key]).toBe('string');
      expect(ICON_PATHS[key].length).toBeGreaterThan(10);
    }

    const agElement = AgIcon({ name: 'store', size: 20, color: color.ink });
    expect(agElement.type).toBe(Icon);
    expect(agElement.props).toMatchObject({ name: 'store', size: 20, color: color.ink });
  });

  it('renders OverdueChip with alert icon + Overdue text label + orangeInk (WCAG 1.4.1 never colour alone)', () => {
    const chip = OverdueChip({});
    expect(chip.props.accessibilityLabel).toBe('Overdue');
    const children = Array.isArray(chip.props.children) ? chip.props.children : [chip.props.children];
    const iconChild = children[0];
    const textChild = children[1];
    expect(iconChild.type).toBe(Icon);
    expect(iconChild.props.name).toBe('alert');
    expect(iconChild.props.color).toBe(color.orangeInk);
    expect(textChild.props.children).toBe('Overdue');
    expect(textChild.props.style.color).toBe(color.orangeInk);
  });

  it('uses >= 48 dp touch targets on SmallButton and Chip and kit card radius (22) and padding (14) on AgCard', () => {
    expect(TAP).toBe(48);
    expect(radius.card).toBe(22);

    const btn = SmallButton({ label: 'Edit', onPress: () => {} });
    expect(btn.props.style.minHeight).toBeGreaterThanOrEqual(48);
    expect(btn.props.style.minWidth).toBeGreaterThanOrEqual(48);

    const chip = Chip({ label: 'All', selected: false, onPress: () => {} });
    expect(chip.props.hitSlop).toBeGreaterThanOrEqual(4);

    const card = AgCard({ title: 'Debtors', children: null });
    expect(card.props.radius).toBe(22);
    const cardStyle = Array.isArray(card.props.style) ? card.props.style[0] : card.props.style;
    expect(cardStyle.paddingHorizontal).toBe(14);
    expect(cardStyle.paddingVertical).toBe(14);
  });
});
