import { requirePermission } from "@/lib/admin/auth";
import { getStore } from "@/lib/db";
import { SettingsForm } from "@/components/admin/settings-form";

export default async function AdminSettingsPage() {
  await requirePermission("settings");
  const settings = await getStore().getSettings();

  return (
    <div>
      <h1 className="font-display text-3xl font-light text-ivory">Настройки</h1>
      <p className="mt-1 text-[13px] text-muted">Контакты, анонсы, доставка и размерная сетка</p>
      <div className="mt-8">
        <SettingsForm settings={settings} />
      </div>
    </div>
  );
}