import * as Menubar from "@radix-ui/react-menubar";

type Item = { label: string; shortcut?: string; action?: () => void; disabled?: boolean } | "sep";

export type MenuActions = {
  refresh: () => void;
  findPatient: () => void;
  newPatient: () => void;
  editPatient: () => void;
  newAppointment: () => void;
  goToday: () => void;
  setView: (view: "Day" | "Week") => void;
  openModule: (module: string) => void;
  about: () => void;
};

export function MenuBar({ actions }: { actions: MenuActions }) {
  const menus: { label: string; items: Item[] }[] = [
    {
      label: "File",
      items: [
        { label: "Refresh", shortcut: "F5", action: actions.refresh },
        { label: "Find patient…", shortcut: "Ctrl+F", action: actions.findPatient },
        "sep",
        { label: "Log off", disabled: true },
        { label: "Exit", disabled: true },
      ],
    },
    {
      label: "Schedule",
      items: [
        { label: "Today", shortcut: "T", action: actions.goToday },
        { label: "Day view", action: () => actions.setView("Day") },
        { label: "Week view", action: () => actions.setView("Week") },
        "sep",
        { label: "New appointment", shortcut: "Ctrl+N", action: actions.newAppointment },
        { label: "New patient", action: actions.newPatient },
      ],
    },
    {
      label: "Family",
      items: [
        { label: "Patient list", action: () => actions.openModule("Family") },
        { label: "Edit patient…", action: actions.editPatient },
        { label: "Patient registry…", disabled: true },
      ],
    },
    {
      label: "Chart",
      items: [{ label: "Open chart", action: () => actions.openModule("Chart") }],
    },
    {
      label: "Account",
      items: [{ label: "Open account", action: () => actions.openModule("Account") }],
    },
    {
      label: "Treatment Plan",
      items: [{ label: "Open treatment plan", action: () => actions.openModule("Treatment Plan") }],
    },
    {
      label: "Reports",
      items: [{ label: "Reports", action: () => actions.openModule("Reports") }],
    },
    {
      label: "Setup",
      items: [
        { label: "Definitions…", disabled: true },
        { label: "Preferences…", disabled: true },
        { label: "Users…", disabled: true },
      ],
    },
    {
      label: "Help",
      items: [{ label: "About odclinic", action: actions.about }],
    },
  ];

  return (
    <Menubar.Root className="menubar">
      {menus.map((menu) => (
        <Menubar.Menu key={menu.label}>
          <Menubar.Trigger className="menubar-trigger">{menu.label}</Menubar.Trigger>
          <Menubar.Portal>
            <Menubar.Content className="menu-content" align="start" sideOffset={0} alignOffset={-2}>
              {menu.items.map((item, index) =>
                item === "sep" ? (
                  <Menubar.Separator key={`sep-${index}`} className="menu-sep" />
                ) : (
                  <Menubar.Item
                    key={item.label}
                    className="menu-item"
                    disabled={item.disabled}
                    onSelect={() => item.action?.()}
                  >
                    <span>{item.label}</span>
                    {item.shortcut && <span className="menu-shortcut">{item.shortcut}</span>}
                  </Menubar.Item>
                ),
              )}
            </Menubar.Content>
          </Menubar.Portal>
        </Menubar.Menu>
      ))}
    </Menubar.Root>
  );
}
