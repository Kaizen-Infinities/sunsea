import React from "react";
import { NavLink } from "react-router-dom";
import { FaHeadset, FaUsers } from "react-icons/fa";
import { usePermission } from "../../../hooks/usePermission";

export const TelecallerTabs: React.FC = () => {
  const { can } = usePermission();

  const tabs = [
    {
      label: "Telecaller Workspace",
      path: "/telecallers/workspace",
      permission: "telecaller-calls.view",
      icon: <FaHeadset />,
    },
    {
      label: "Telecallers Master",
      path: "/telecallers",
      permission: "telecallers.view",
      icon: <FaUsers />,
      end: true,
    },
  ];

  const visibleTabs = tabs.filter((t) => can(t.permission));

  // If only 1 tab is visible (e.g., Telecaller role), keep it as a clean single page without extra tab bar
  if (visibleTabs.length <= 1) return null;

  return (
    <div className="w-full px-4 pt-3 sm:px-5">
      <div className="border-b border-line bg-card rounded-t-2xl px-4 pt-1 border-x border-t">
        <nav className="-mb-px flex flex-wrap gap-1 overflow-x-auto" aria-label="Telecaller Tabs">
          {visibleTabs.map((tab) => (
            <NavLink
              key={tab.path}
              to={tab.path}
              end={tab.end}
              className={({ isActive }) =>
                `flex items-center gap-2 whitespace-nowrap border-b-2 px-3.5 py-2.5 text-xs sm:text-sm font-semibold transition-colors ${
                  isActive
                    ? "border-accent text-accent"
                    : "border-transparent text-ink-subtle hover:border-line hover:text-ink"
                }`
              }
            >
              {tab.icon}
              <span>{tab.label}</span>
            </NavLink>
          ))}
        </nav>
      </div>
    </div>
  );
};

export default TelecallerTabs;
