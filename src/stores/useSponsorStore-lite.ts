import { create } from 'zustand';
import type { SponsorModuleState } from '../types/sponsor';

const EMPTY_STATE: SponsorModuleState = { sponsorModule: null };

type LiteSponsorStore = {
  state: SponsorModuleState;
  loading: boolean;
  initialized: boolean;
  fetchState: () => Promise<SponsorModuleState>;
};

export const useSponsorStore = create<LiteSponsorStore>(() => ({
  state: EMPTY_STATE,
  loading: false,
  initialized: true,
  fetchState: async () => EMPTY_STATE,
}));
