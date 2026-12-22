import { type CleanupEntry, type CleanupRecorder, cleanupRecorders } from "../dom/cleanup.js";
import { describe } from "../dom/describe.js";
import { type GlobalRecorder, recordGlobals } from "./globals.js";

export type LeakCheck = { assertClean(): void };

/**
 * Starts recording. `assertClean()` stops, restores the browser functions it
 * wrapped, and throws if anything created since is still alive.
 */
export function checkLeaks(): LeakCheck {
  const cleanups = new Set<CleanupEntry>();
  const globals = new Map<unknown, string>();

  const cleanupRecorder: CleanupRecorder = {
    registered: (entry) => cleanups.add(entry),
    ran: (entry) => cleanups.delete(entry)
  };
  const globalRecorder: GlobalRecorder = {
    started: (id, label) => globals.set(id, label),
    ended: (id) => globals.delete(id)
  };

  cleanupRecorders.add(cleanupRecorder);
  const stopGlobals = recordGlobals(globalRecorder);

  return {
    assertClean() {
      cleanupRecorders.delete(cleanupRecorder);
      stopGlobals();

      const leaks = [
        ...[...cleanups].map(({ node }) => `cleanup on ${describe(node)} has not run; remove the node with replace or list`),
        ...globals.values()
      ];
      if (leaks.length === 0) return;
      throw new Error(`checkLeaks: ${leaks.length} still alive.\n${leaks.map((leak) => `- ${leak}`).join("\n")}`);
    }
  };
}
