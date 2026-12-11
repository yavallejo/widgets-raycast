import { Widget } from "@raycast/api";

export default function WidgetTokenMeter() {
  return (
    <Widget.Status
      isLoading={false}
      title="Token Meter"
      subtitle="Scaffold — account readers not wired yet"
    />
  );
}
