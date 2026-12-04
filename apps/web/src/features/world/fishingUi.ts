import { create } from 'zustand';

/** Which fishing panel is open: your bag, or the anglers' board. */
export const useFishingUi = create<{ open: 'bag' | 'board' | null }>(() => ({ open: null }));

export const openFishing = (open: 'bag' | 'board') => useFishingUi.setState({ open });
export const toggleFishing = (tab: 'bag' | 'board') =>
  useFishingUi.setState((s) => ({ open: s.open === tab ? null : tab }));
export const closeFishing = () => useFishingUi.setState({ open: null });
