import {
  Action,
  ActionPanel,
  Color,
  getPreferenceValues,
  Icon,
  openCommandPreferences,
  Widget,
} from "@raycast/api";
import { useCachedPromise } from "@raycast/utils";

import {
  dueAccessoryLabel,
  isValidSite,
  normalizeSite,
  peopleLabel,
} from "../lib/format";
import { visibleCardItems, type BucketKind } from "../lib/grouping";
import {
  fetchMyTasks,
  siteUrl,
  taskUrl,
  TeamworkAuthError,
  type TeamworkUser,
} from "../lib/teamwork";

interface Prefs {
  site?: string;
  apiToken?: string;
}

interface MyTasksData {
  tasks: Awaited<ReturnType<typeof fetchMyTasks>>["tasks"];
  usersById: Map<number, TeamworkUser>;
}

const EMPTY: MyTasksData = { tasks: [], usersById: new Map() };

const BUCKET_LABEL: Record<BucketKind, string> = {
  late: "Late",
  today: "Today",
  later: "Later",
};

const BUCKET_COLOR: Record<BucketKind, Color.ColorLike | undefined> = {
  late: Color.Red,
  today: Color.Orange,
  later: undefined,
};

export default function WidgetMyTasks() {
  const prefs = getPreferenceValues<Prefs>();
  const site = normalizeSite(prefs.site ?? "");
  const token = prefs.apiToken?.trim() ?? "";
  const siteValid = isValidSite(site);
  const siteInvalid = site.length > 0 && !siteValid;
  const configured = siteValid && Boolean(token);

  const { data, isLoading, error, revalidate } = useCachedPromise(
    async (s?: string, t?: string): Promise<MyTasksData> => {
      if (!s || !t) return EMPTY;
      const { tasks, usersById } = await fetchMyTasks({ site: s, token: t });
      return { tasks, usersById };
    },
    [configured ? site : undefined, configured ? token : undefined],
    { keepPreviousData: true },
  );

  const now = new Date();
  const items = data ? visibleCardItems(data.tasks, now, Boolean(error)) : [];
  const authRejected = error instanceof TeamworkAuthError;

  const emptyState = siteInvalid ? (
    <Widget.EmptyState
      title="Invalid site"
      subtitle="Use yourcompany or https://yourcompany.teamwork.com (projects site, not Desk)"
    />
  ) : !configured ? (
    <Widget.EmptyState
      title="Configure Teamwork"
      subtitle="Add your site and API token in Preferences"
    />
  ) : authRejected ? (
    <Widget.EmptyState
      title="Token rejected"
      subtitle="Check your API key in Preferences"
    />
  ) : error ? (
    <Widget.EmptyState
      title="Couldn't load tasks"
      subtitle={error instanceof Error ? error.message : "Refresh to retry"}
    />
  ) : (
    <Widget.EmptyState
      title="No pending tasks"
      subtitle="You're all caught up"
    />
  );

  return (
    <Widget.List
      isLoading={isLoading}
      layout={Widget.List.Layout.Rows}
      actions={
        <ActionPanel>
          <Action
            title="Refresh"
            icon={Icon.ArrowClockwise}
            onAction={revalidate}
          />
          {configured && (
            <Action.OpenInBrowser
              title="Open Teamwork"
              icon={Icon.Globe}
              url={siteUrl(site)}
            />
          )}
          <Action
            title="Configure Teamwork"
            icon={Icon.Gear}
            onAction={async () => {
              await openCommandPreferences();
            }}
          />
        </ActionPanel>
      }
    >
      {emptyState}
      {items.map(({ task, bucket }) => {
        const people = task.assigneeUserIds
          .map((id) => data?.usersById.get(id))
          .filter((u): u is TeamworkUser => Boolean(u));
        const label = peopleLabel(people);
        const head = BUCKET_LABEL[bucket];
        const subtitleText = label ? `${head} · ${label}` : head;
        const fullNames = people
          .map((p) => `${p.firstName} ${p.lastName}`.trim())
          .filter(Boolean)
          .join(", ");
        const avatar = people.find((p) => p.avatarUrl)?.avatarUrl;

        return (
          <Widget.List.Item
            key={task.id}
            id={String(task.id)}
            title={task.name || "(Untitled task)"}
            subtitle={{ value: subtitleText, color: BUCKET_COLOR[bucket] }}
            icon={
              avatar
                ? { source: avatar, tooltip: fullNames || undefined }
                : undefined
            }
            accessories={[
              {
                text: dueAccessoryLabel(task.dueDate, bucket, now),
                tooltip: fullNames || task.dueDate || undefined,
              },
            ]}
            actions={
              <ActionPanel>
                <Action.OpenInBrowser
                  title="Open Task"
                  icon={Icon.Globe}
                  url={taskUrl(site, task.id)}
                />
              </ActionPanel>
            }
          />
        );
      })}
    </Widget.List>
  );
}
