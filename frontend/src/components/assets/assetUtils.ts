import { toast } from "sonner";

export type AssetStatus = "IN_STOCK" | "ASSIGNED" | "IN_REPAIR" | "RETIRED";

export type InventoryAsset = {
  id: string;
  tagNo: string;
  name: string;
  serialNo: string | null;
  status: AssetStatus;
  condition: string | null;
  purchaseDate: string | null;
  warrantyUntil: string | null;
  notes: string | null;
  details: { key: string; value: string }[];
  assignedOn: string | null;
  category: { id: string; name: string } | null;
  assignedTo: { id: string; name: string; employeeCode: string } | null;
  history?: AssetEvent[];
};

export type AssetEvent = {
  id: string;
  type: "ADDED" | "ASSIGNED" | "RETURNED" | "STATUS";
  employeeName: string | null;
  eventDate: string;
  condition: string | null;
  remarks: string | null;
  fromStatus: string | null;
  toStatus: string | null;
  byName: string | null;
  createdAt: string;
};

export const STATUS_LABEL: Record<AssetStatus, string> = {
  IN_STOCK: "In stock",
  ASSIGNED: "Assigned",
  IN_REPAIR: "In repair",
  RETIRED: "Retired",
};

export const STATUS_STYLE: Record<AssetStatus, string> = {
  IN_STOCK: "bg-emerald-50 text-emerald-700",
  ASSIGNED: "bg-indigo-50 text-indigo-700",
  IN_REPAIR: "bg-amber-50 text-amber-700",
  RETIRED: "bg-gray-100 text-gray-500",
};

export const CONDITIONS = ["New", "Good", "Fair", "Needs repair", "Damaged"];

/** Same field styling as the rest of the app. */
export const ic =
  "w-full px-3 py-2.5 bg-white border border-gray-200 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500/30 transition-all placeholder-gray-400 text-gray-900 disabled:bg-gray-50 disabled:text-gray-400";

export const unwrap = (res: any) => res?.data?.data ?? res?.data;

export const errMsg = (e: any, fallback: string) => {
  const m = e?.response?.data?.message;
  return Array.isArray(m) ? m[0] : m || fallback;
};

/** yyyy-mm-dd for <input type="date"> from an ISO string; '' when empty. */
export const day = (d: any) => (d ? String(d).slice(0, 10) : "");

export const showDate = (d: any) =>
  d
    ? new Date(d).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      })
    : "—";

export const todayYmd = () => {
  const n = new Date();
  const p = (x: number) => String(x).padStart(2, "0");
  return `${n.getFullYear()}-${p(n.getMonth() + 1)}-${p(n.getDate())}`;
};

/** Error toast that reuses the server message as its id, so it never shows twice with the global API toast. */
export const toastErr = (e: any, fallback: string) => {
  const m = errMsg(e, fallback);
  toast.error(m, { id: typeof m === "string" ? m : undefined });
};
