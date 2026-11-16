"use client";

import { createContext, useContext, useEffect, useId } from "react";

export type WorkspaceHeaderOptions = {
  title?: string;
  backHref?: string;
  backLabel?: string;
  onBack?: () => void;
};

export const WorkspaceHeaderContext = createContext<{
  register: (owner: string, options: WorkspaceHeaderOptions) => () => void;
} | null>(null);

/** Detail views can put their local back action in the shared app header. */
export function useWorkspaceHeader(
  options: WorkspaceHeaderOptions,
  enabled = true,
) {
  const context = useContext(WorkspaceHeaderContext);
  const owner = useId();
  const { title, backHref, backLabel, onBack } = options;
  useEffect(() => {
    if (!context || !enabled) return;
    return context.register(owner, { title, backHref, backLabel, onBack });
  }, [context, owner, enabled, title, backHref, backLabel, onBack]);
  return context !== null;
}
