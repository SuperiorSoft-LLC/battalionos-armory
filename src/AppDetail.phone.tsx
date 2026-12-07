// SPDX-License-Identifier: Apache-2.0
// ARMORY-UI-1: an app's page on a phone, the sibling of AppDetail.tsx. The same sections, one column: the header, a full-width
// install button, the facts to swipe, screenshots, About, What's new, permissions, source and trust, then Manage at the bottom.
import { About, BackButton, DetailHeader, DetailStatus, Facts, Manage, Permissions, PrimaryActions, Screenshots, Tools, Trust, useDetail, WhatsNew, type DetailProps } from "./AppDetail";

export function AppDetailPhone(p: DetailProps) {
  const d = useDetail(p);
  return (
    <div data-app-page={p.id} className="flex flex-col gap-4 p-3">
      <BackButton back={p.back} />
      <DetailHeader d={d} phone />
      <PrimaryActions d={d} wide />
      <DetailStatus d={d} />
      <Facts d={d} />
      <Screenshots d={d} phone />
      <About d={d} />
      <Tools d={d} />
      <WhatsNew d={d} />
      <Permissions d={d} />
      <Trust d={d} />
      <Manage d={d} />
    </div>
  );
}
