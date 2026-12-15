import { create } from "zustand";

type Connectivity = { available: boolean | null };
export const useConnectivity = create<Connectivity>(() => ({ available: null }));

export function updateConnectivity(available: boolean | null) {
  useConnectivity.setState({ available });
}
