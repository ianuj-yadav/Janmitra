"use client";

/* Recharts components live in this module so the admin page can lazy-load
   them with next/dynamic — recharts then ships as a separate chunk that
   citizen pages never download. */

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const CHART_COLORS = ["#7aa95d", "#8347ed", "#ec8e39", "#347aea", "#e978c2", "#b2c176"];

const tooltipStyle = {
  background: "var(--color-surface)",
  border: "1px solid var(--color-border)",
  borderRadius: 10,
  color: "var(--color-fg)",
};

export interface TopSearchedDatum {
  name: string;
  full: string;
  count: number;
}

export interface DistrictDatum {
  name: string;
  users: number;
}

export function TopSearchedChart({ data }: { data: TopSearchedDatum[] }) {
  return (
    <div className="h-72">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 4, right: 8, left: -18, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
          <XAxis dataKey="name" tick={{ fontSize: 11, fill: "var(--color-fg-muted)" }} interval={0} angle={-18} dy={8} />
          <YAxis tick={{ fontSize: 11, fill: "var(--color-fg-muted)" }} allowDecimals={false} />
          <Tooltip
            formatter={(value) => [value, "searches"]}
            labelFormatter={(_, payload) =>
              (payload?.[0]?.payload as { full?: string })?.full ?? ""
            }
            contentStyle={tooltipStyle}
          />
          <Bar dataKey="count" radius={[6, 6, 0, 0]}>
            {data.map((_, i) => (
              <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function UsersByStateChart({ data }: { data: DistrictDatum[] }) {
  return (
    <div className="h-72">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 12, left: 8, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
          <XAxis type="number" tick={{ fontSize: 11, fill: "var(--color-fg-muted)" }} allowDecimals={false} />
          <YAxis type="category" dataKey="name" width={92} tick={{ fontSize: 11, fill: "var(--color-fg-muted)" }} />
          <Tooltip formatter={(value) => [value, "users"]} contentStyle={tooltipStyle} />
          <Bar dataKey="users" radius={[0, 6, 6, 0]} fill="#347aea" />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
