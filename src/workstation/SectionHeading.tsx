import React, { type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

export function SectionHeading({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: LucideIcon;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <header className="screenHeading">
      <Icon className="screenIcon" aria-hidden="true" />
      <div className="screenCopy">
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {action}
    </header>
  );
}
