import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

import type { UserProfile } from "@/types";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso.endsWith("Z") ? iso : `${iso}Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso.endsWith("Z") ? iso : `${iso}Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatMoney(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return `₹${value.toLocaleString("en-IN")}`;
}

/** Backend match scores are 0–1 floats; normalize to a 0–100 percentage. */
export function normalizeScore(score: number | null | undefined): number {
  if (score === null || score === undefined || Number.isNaN(score)) return 0;
  return Math.round(score > 1 ? score : score * 100);
}

/** Compute profile completeness as a percentage across eligibility fields. */
export function profileCompleteness(profile?: UserProfile | null): number {
  if (!profile) return 0;
  const checks: boolean[] = [
    profile.age != null && profile.age > 0,
    Boolean(profile.gender),
    profile.annual_income != null,
    Boolean(profile.occupation),
    Boolean(profile.state),
    Boolean(profile.category),
    Boolean(profile.education),
    profile.disability ? profile.disability_percent != null : true,
    Boolean(profile.is_farmer) || !profile.is_farmer, // toggles count as answered
    Boolean(profile.is_student) || !profile.is_student,
  ];
  const done = checks.filter(Boolean).length;
  return Math.round((done / checks.length) * 100);
}

export const INDIAN_STATES = [
  "Andhra Pradesh",
  "Arunachal Pradesh",
  "Assam",
  "Bihar",
  "Chhattisgarh",
  "Delhi",
  "Goa",
  "Gujarat",
  "Haryana",
  "Himachal Pradesh",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Madhya Pradesh",
  "Maharashtra",
  "Manipur",
  "Meghalaya",
  "Mizoram",
  "Nagaland",
  "Odisha",
  "Punjab",
  "Rajasthan",
  "Sikkim",
  "Tamil Nadu",
  "Telangana",
  "Tripura",
  "Uttar Pradesh",
  "Uttarakhand",
  "West Bengal",
];

export const GENDERS = ["male", "female", "other"] as const;
export const CATEGORIES = ["GEN", "SC", "ST", "OBC", "EWS"] as const;
export const OCCUPATIONS = [
  "Farmer",
  "Student",
  "Daily Wage Labourer",
  "Self Employed",
  "Salaried",
  "Business",
  "Homemaker",
  "Unemployed",
  "Retired",
] as const;
export const EDUCATION_LEVELS = [
  "No formal education",
  "Primary",
  "Middle",
  "Secondary",
  "Senior Secondary",
  "Diploma",
  "Graduate",
  "Post Graduate",
] as const;
