// SPDX-License-Identifier: Apache-2.0
// The Armory app: owns the model, reads the lists from the OS and keeps them fresh from its events, and runs every action
// through the one runner (install, update, roll back, remove). Ported from the Armory wiring of the OS shell's App.tsx.
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { Armory } from "./Armory";
import { errText, type ArmoryApi } from "./api";
import { refusedNotice, refusedText, runOsUpdate, withoutRefused, type OsPhase, type OsUpdateInfo } from "./osUpdate";
import { initial, reduce, runAppOp } from "./store";
import type { ArmoryOp, NoticesState } from "./types";
import { routeEffect, type RouteEffect } from "./pcLink";

export function App({ api }: { api: ArmoryApi }) {
  const [m, dispatch] = useReducer(reduce, initial);
  const [osInfo, setOsInfo] = useState<OsUpdateInfo | null>(null);
  const [osPhase, setOsPhase] = useState<OsPhase>({ kind: "idle" });
  // ARMORY-OSUPD-1: the OS builds refused while this page runs (never offered again), and the OS-reported refusal last dismissed.
  const [refusedBuilds, setRefusedBuilds] = useState<ReadonlySet<string>>(new Set());
  const [refusalDismissed, setRefusalDismissed] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadInstalled = useCallback(async () => {
    try {
      dispatch({ type: "installed-loaded", apps: await api.listApps() });
    } catch (e) {
      dispatch({ type: "installed-failed", error: errText(e) });
    }
    // ARMORY-TOOLONLY-1: an OS that cannot list tools leaves the list empty; that is no error of the page.
    void api.tools?.().then((tools) => dispatch({ type: "tools-loaded", tools }), () => {});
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
  // FIX-TOOL-UPDATE-1: the passive looks (the window gets focus, the Installed tab opens) read the catalog and the feeds again, so
  // a version published since the last look shows as an update without a reload (the OS reads remote sources only every
  // armory.sourcesPollMs). One read at a time: a look while one runs is the same look.
  const looking = useRef<Promise<void> | null>(null);
  const look = useCallback(() => {
    if (!looking.current) looking.current = loadCatalog().finally(() => void (looking.current = null));
  }, [loadCatalog]);

  useEffect(() => {
    void loadInstalled();
    void loadCatalog();
    // The OS's own update: a host without it (or a feed that is down) leaves the row hidden; nothing is shown as an error.
    void api.osUpdateState().then(setOsInfo, () => {});
    void api.osUpdateCheck().then(setOsInfo, () => {});
    const offs = [api.onChanged(() => void loadInstalled()), api.onProgress((p) => dispatch({ type: "progress", p })), api.onOsUpdate(setOsInfo)];
    // SOURCES-LIVE-1: Browse and the update marks follow the sources. The OS notices any change by itself (a repo, os.json, a
    // catalog, a feed) and tells every app page; a page that comes back into view reads them again too.
    // OS-LOCAL-CHANNEL-2: a local repo added or removed changes the BattalionOS row's channels (`local` is offered only while a
    // local repo is added): the OS state is read again with the sources, so an open row never keeps its old channel list.
    if (api.onSourcesChanged)
      offs.push(
        api.onSourcesChanged(() => {
          void loadCatalog();
          void api.osUpdateState().then(setOsInfo, () => {});
        }),
      );
    // FIX-ARMORY-REFRESH-2: under the OS the window is raised without the frame getting focus; the OS says so with its window event.
    if (api.onWinFocus) offs.push(api.onWinFocus(look));
    const doc = (globalThis as { document?: Document }).document;
    if (doc) {
      const seen = () => doc.visibilityState === "visible" && look();
      doc.addEventListener("visibilitychange", seen);
      offs.push(() => doc.removeEventListener("visibilitychange", seen));
    }
    // FIX-TOOL-UPDATE-1: a window that stayed visible behind another one gets no visibilitychange; it gets focus.
    const win = globalThis as { addEventListener?: Window["addEventListener"]; removeEventListener?: Window["removeEventListener"] };
    if (win.addEventListener && win.removeEventListener) {
      win.addEventListener("focus", look);
      offs.push(() => win.removeEventListener!("focus", look));
    }
    return () => offs.forEach((off) => off());
  }, [api, loadInstalled, loadCatalog, look]);

  // ARMORY-PC-1: Your PC, when the OS serves it to this app (it marks this Armory `armoryPc`). The OS hands over what only it can
  // catch (Connect to PC, a deep link, a scan, a PC notice, a package file) as routes, taken at the start and on each event.
  const pcApi = api.pc;
  const pcOn = !!pcApi && m.installed.some((x) => x.manager && x.armoryPc);
  const [device, setDevice] = useState<{ scan: boolean; notices: boolean; pick: boolean }>({ scan: false, notices: false, pick: false });
  const [notices, setNotices] = useState<NoticesState | null>(null);
  const [route, setRoute] = useState<(RouteEffect & { n: number }) | null>(null);
  const [incoming, setIncoming] = useState<{ path: string; name: string; n: number } | { error: string; n: number } | null>(null);
  const routeN = useRef(0);
  useEffect(() => {
    if (!pcOn || !pcApi) return;
    void pcApi.device().then(setDevice, () => {});
    void pcApi.notices().then(setNotices, () => {});
    const take = () =>
      void pcApi.takeRoutes().then((rs) => {
        if (!rs.length) return;
        const e = routeEffect(rs);
        const n = ++routeN.current;
        setRoute({ ...e, n });
        if (e.pkg) setIncoming({ ...e.pkg, n });
      }, () => {});
    take();
    const offs = [pcApi.onRoute(take), pcApi.onNotices(setNotices)];
    return () => offs.forEach((off) => off());
  }, [pcOn, pcApi]);

  const op = useCallback(
    (id: string, kind: ArmoryOp) => {
      const run = { update: (i: string) => api.update(i), rollback: (i: string) => api.rollback(i), remove: (i: string) => api.remove(i), install: (i: string) => api.install(i) }[kind];
      void runAppOp({ run, listApps: () => api.listApps() }, dispatch, id, kind, errText).then((ok) => ok && void loadCatalog());
    },
    [api, loadCatalog],
  );
  // APP-COMPAT-1: "Update x (local build: <repo>)". The first build from a repo under another key answers the trust question:
  // it is kept in the model (the confirm shows it) and nothing changed; the confirm calls again with the fingerprint.
  const updateLocal = useCallback(
    (id: string, source: string, fingerprint?: string) => {
      if (!api.updateLocal) return;
      void runAppOp(
        {
          run: async (i) => {
            const r = await api.updateLocal!(i, source, fingerprint);
            if (r && "fingerprint" in r) dispatch({ type: "trust-asked", id: i, ask: r });
            else return r;
          },
          listApps: () => api.listApps(),
        },
        dispatch,
        id,
        "update",
        errText,
      ).then((ok) => ok && void loadCatalog());
    },
    [api, loadCatalog],
  );
  const backToRelease = useCallback(
    (id: string) => api.backToRelease && void runAppOp({ run: (i) => api.backToRelease!(i), listApps: () => api.listApps() }, dispatch, id, "update", errText).then((ok) => ok && void loadCatalog()),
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

  // ARMORY-OSUPD-1: a refused installer clears its offer for good, and the OS state is read again (it may offer an older valid
  // build, and it reports the refusal itself).
  // A refusal said here already is not said twice when the OS reports the same build.
  const osRefusal = osInfo?.refused && refusedBuilds.has(osInfo.refused.version) ? null : refusedNotice(osInfo);
  const takeOsPhase = (p: OsPhase) => {
    setOsPhase(p);
    if (p.kind !== "refused") return;
    if (p.version) setRefusedBuilds((s) => new Set(s).add(p.version));
    void api.osUpdateState().then(setOsInfo, () => {});
  };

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
        folder={{ install: (req) => api.installFromFolder(req), changed: () => void loadCatalog(), settled: (id) => dispatch({ type: "op-done", id }), pick: pcOn && device.pick ? () => void pcApi!.pickPackage().catch((e) => setError(errText(e))) : undefined, incoming }}
        pc={pcOn ? { api: pcApi!, canScan: device.scan, notices: device.notices ? notices : null, changed: () => void loadCatalog() } : undefined}
        route={route}
        osRow={{
          info: withoutRefused(osInfo, refusedBuilds),
          phase: osPhase,
          refused: osPhase.kind === "refused" ? refusedText(osPhase.version, osPhase.reason) : osPhase.kind === "idle" && osRefusal && osRefusal.key !== refusalDismissed ? osRefusal.text : null,
          install: () => void runOsUpdate(api, takeOsPhase, errText, osInfo?.available?.version ?? ""),
          dismiss: () => {
            if (osRefusal) setRefusalDismissed(osRefusal.key);
            setOsPhase({ kind: "idle" });
          },
          setChannel: (c) => void api.osUpdateSetChannel(c).then(setOsInfo, (e) => setOsPhase({ kind: "failed", error: errText(e) })),
          check: () => {
            setOsInfo((i) => (i ? { ...i, checking: true } : i));
            void api.osUpdateCheck().then(setOsInfo, (e) => setOsPhase({ kind: "failed", error: errText(e) }));
          },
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
          updateLocal,
          cancelTrust: (id) => dispatch({ type: "trust-cleared", id }),
          backToRelease,
          open: (id) => void api.open(id).catch((e) => setError(`Could not open ${id}: ${errText(e)}`)),
          reload: () => void loadCatalog(),
          look,
        }}
      />
    </div>
  );
}
