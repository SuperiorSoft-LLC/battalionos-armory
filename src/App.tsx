// SPDX-License-Identifier: MPL-2.0
// The Armory app: owns the model, reads the lists from the OS and keeps them fresh from its events, and runs every action
// through the one runner (install, update, roll back, remove). Ported from the Armory wiring of the OS shell's App.tsx.
import { useCallback, useEffect, useReducer, useState } from "react";
import { Armory } from "./Armory";
import { errText, type ArmoryApi } from "./api";
import { runOsUpdate, type OsPhase, type OsUpdateInfo } from "./osUpdate";
import { initial, reduce, runAppOp } from "./store";
import type { ArmoryOp } from "./types";

export function App({ api }: { api: ArmoryApi }) {
  const [m, dispatch] = useReducer(reduce, initial);
  const [osInfo, setOsInfo] = useState<OsUpdateInfo | null>(null);
  const [osPhase, setOsPhase] = useState<OsPhase>({ kind: "idle" });
  const [error, setError] = useState<string | null>(null);

  const loadInstalled = useCallback(async () => {
    try {
      dispatch({ type: "installed-loaded", apps: await api.listApps() });
    } catch (e) {
      dispatch({ type: "installed-failed", error: errText(e) });
    }
  }, [api]);
  const loadCatalog = useCallback(async () => {
    dispatch({ type: "catalog-loading" });
    try {
      dispatch({ type: "catalog-loaded", catalog: await api.catalog() });
      // The OS works out each installed app's `available` from the feed it just read: read the installed list again.
      void loadInstalled();
    } catch (e) {
      dispatch({ type: "catalog-failed", error: errText(e) });
    }
  }, [api, loadInstalled]);

  useEffect(() => {
    void loadInstalled();
    void loadCatalog();
    // The OS's own update: a host without it (or a feed that is down) leaves the row hidden; nothing is shown as an error.
    void api.osUpdateState().then(setOsInfo, () => {});
    void api.osUpdateCheck().then(setOsInfo, () => {});
    const offs = [api.onChanged(() => void loadInstalled()), api.onProgress((p) => dispatch({ type: "progress", p })), api.onOsUpdate(setOsInfo)];
    // SVC-APP-2 (gap 6): Browse follows the catalog. The OS says when a local repo changed (from any window: the shell, an agent),
    // and a page that comes back into view reads it again (a folder linked by a script while the Armory was hidden).
    if (api.onCatalogChanged) offs.push(api.onCatalogChanged(() => void loadCatalog()));
    const doc = (globalThis as { document?: Document }).document;
    if (doc) {
      const seen = () => doc.visibilityState === "visible" && void loadCatalog();
      doc.addEventListener("visibilitychange", seen);
      offs.push(() => doc.removeEventListener("visibilitychange", seen));
    }
    return () => offs.forEach((off) => off());
  }, [api, loadInstalled, loadCatalog]);

  const op = useCallback(
    (id: string, kind: ArmoryOp) => {
      const run = { update: (i: string) => api.update(i), rollback: (i: string) => api.rollback(i), remove: (i: string) => api.remove(i), install: (i: string) => api.install(i) }[kind];
      void runAppOp({ run, listApps: () => api.listApps() }, dispatch, id, kind, errText).then((ok) => ok && void loadCatalog());
    },
    [api, loadCatalog],
  );
  const updateNow = useCallback((id: string) => void runAppOp({ run: (i) => api.update(i, true), listApps: () => api.listApps() }, dispatch, id, "update", errText).then((ok) => ok && void loadCatalog()), [api, loadCatalog]);
  const later = useCallback(
    (id: string) =>
      void api.updateLater(id).then(
        async () => {
          dispatch({ type: "op-dismissed", id });
          dispatch({ type: "installed-loaded", apps: await api.listApps() });
        },
        (e) => dispatch({ type: "op-failed", id, op: "update", error: errText(e) }),
      ),
    [api],
  );
  const setChannel = useCallback(
    (id: string, channel: string) =>
      void api.setChannel(id, channel).then(
        async () => dispatch({ type: "installed-loaded", apps: await api.listApps() }),
        (e) => dispatch({ type: "op-failed", id, op: "update", error: errText(e) }),
      ),
    [api],
  );

  return (
    <div className="flex h-screen flex-col">
      {error && (
        <div role="alert" className="border-b bg-destructive/10 px-4 py-2 text-xs">
          {error}{" "}
          <button type="button" className="underline" onClick={() => setError(null)}>
            Dismiss
          </button>
        </div>
      )}
      <Armory
        m={m}
        repos={{ list: () => api.localRepos(), add: (n) => api.addLocalRepo(n), rename: (n, to) => api.renameLocalRepo(n, to), remove: (n) => api.removeLocalRepo(n), link: (n, p) => api.linkLocalRepo(n, p), changed: () => void loadCatalog() }}
        folder={{ install: (req) => api.installFromFolder(req), changed: () => void loadCatalog(), settled: (id) => dispatch({ type: "op-done", id }) }}
        osRow={{
          info: osInfo,
          phase: osPhase,
          install: () => void runOsUpdate(api, setOsPhase, errText),
          dismiss: () => setOsPhase({ kind: "idle" }),
          setChannel: (c) => void api.osUpdateSetChannel(c).then(setOsInfo, (e) => setOsPhase({ kind: "failed", error: errText(e) })),
        }}
        a={{
          install: (id) => op(id, "install"),
          update: (id) => op(id, "update"),
          updateNow,
          later,
          rollback: (id) => op(id, "rollback"),
          setChannel,
          remove: (id) => op(id, "remove"),
          dismiss: (id) => dispatch({ type: "op-dismissed", id }),
          open: (id) => void api.open(id).catch((e) => setError(`Could not open ${id}: ${errText(e)}`)),
          reload: () => void loadCatalog(),
        }}
      />
    </div>
  );
}
