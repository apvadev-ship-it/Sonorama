import React from "react";
import { CalendarDays, ChevronRight, Users } from "lucide-react";
import { weeklyOrder, type Service } from "./model";
import { timeLabel } from "./Plans";

export function WeeklyAgenda({
  services,
  selected,
  select,
}: {
  services: Service[];
  selected: string;
  select: (id: string) => void;
}) {
  return (
    <section className="catalogPanel weekAgenda">
      <h2 className="eyebrow">
        <CalendarDays /> Agenda semanal
      </h2>
      <div className="weeklyCards">
        {weeklyOrder(services).map((service) => {
          const date = new Date(service.date + "T12:00");
          return (
            <button
              key={service.id}
              className="schedule-agenda-item"
              aria-pressed={service.id === selected}
              onClick={() => select(service.id)}
            >
              <span className="schedule-date">
                <span>
                  {date
                    .toLocaleDateString("es-CO", { weekday: "short" })
                    .replace(".", "")}
                </span>
                <strong>{date.getDate()}</strong>
                <span>
                  {date
                    .toLocaleDateString("es-CO", { month: "short" })
                    .replace(".", "")}
                </span>
              </span>
              <span className="schedule-agenda-title">
                <strong>{service.name}</strong>
                <small>
                  {timeLabel(service.time)} · {service.entries.length}{" "}
                  {service.entries.length === 1 ? "canción" : "canciones"}
                </small>
                {service.culto?.leader && (
                  <small className="agendaLeader">
                    <Users /> {service.culto.leader}
                  </small>
                )}
              </span>
              <ChevronRight className="schedule-chevron" />
            </button>
          );
        })}
      </div>
    </section>
  );
}
