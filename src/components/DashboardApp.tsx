"use client";

import type React from "react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { FaBars, FaTimes } from "react-icons/fa";
import useSWR from "swr";
import LedgerLoading from "@/components/LedgerLoading";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { firebaseAuth } from "@/lib/firebase-client";
import { api, verifyAdmin } from "@/lib/client-api";
import { isIdleExpired, useIdleSignOut } from "@/lib/useIdleSignOut";
import { Entry, EntryInput, EntryStatus, STATUSES } from "@/types";
import {
  advanceDateOf,
  commissionDateOf,
  commissionDue,
  commissionInMonth,
  dealInMonth,
  jobDate,
  money,
  monthKey,
  monthName,
  n,
  prettyDate,
  received,
  retained,
  remaining,
  today,
} from "@/lib/money";

type Props = { view: "dashboard" | "ledger" };
const ENTRIES_CACHE_KEY = "/api/entries";
const EMPTY_ENTRIES: Entry[] = [];
const fetchEntries = () => api<Entry[]>("/entries");
const blank: EntryInput = {
  date: today(),
  client: "",
  service: "",
  status: "Pending",
  deal: 0,
  advance: 0,
  payments: [],
  commission: 0,
  commissionPaid: false,
  reference: "",
  email: "",
  phone: "",
  notes: "",
};
const SERVICE_OPTIONS = [
  "Uber ID Recover",
  "Facebook ID Recover",
  "Gmail ID Recover",
  "Apple ID Recover",
  "Other",
];

function serviceTone(service: string) {
  const value = service.toLowerCase();
  if (value.includes("just eat")) return "service-tone-just-eat";
  if (value.includes("deliveroo") || value.includes("delevero"))
    return "service-tone-deliveroo";
  if (value.includes("vehicle")) return "service-tone-vehicle";
  return "service-tone-default";
}

function Badge({ status }: { status: EntryStatus }) {
  return (
    <span className={`badge badge-${status.toLowerCase().replace(" ", "-")}`}>
      {status}
    </span>
  );
}
function activeDate(entry: Entry) {
  const dates = [
    { date: entry.date, label: "", priority: 0 },
    ...(entry.payments || []).map((payment) => ({
      date: payment.date,
      label: "Additional payment",
      priority: 1,
    })),
    ...(entry.refunds || []).map((refund) => ({
      date: refund.date,
      label: "Refund",
      priority: 2,
    })),
    ...(entry.updateHistory || []).map((update) => ({
      date: update.date,
      label: update.description,
      priority: 3,
    })),
  ];
  return dates.reduce((latest, current) =>
    current.date > latest.date ||
    (current.date === latest.date && current.priority > latest.priority)
      ? current
      : latest,
  );
}
function formatActiveDate(entry: Entry) {
  const active = activeDate(entry);
  return `${prettyDate(active.date)}${active.label ? ` (${active.label})` : ""}`;
}
function Field({
  label,
  labelColor,
  dateToggle,
  labelExtra,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  labelColor?: string;
  dateToggle?: { open: boolean; onToggle: () => void; title: string };
  labelExtra?: React.ReactNode;
}) {
  return (
    <label className="field">
      <span style={labelColor ? { color: labelColor, fontWeight: 600 } : undefined}>
        {label}
        {dateToggle ? (
          <button
            type="button"
            className="date-edit-button"
            title={dateToggle.title}
            aria-label={dateToggle.title}
            onClick={(event) => {
              event.preventDefault();
              dateToggle.onToggle();
            }}
          >
            {dateToggle.open ? "✕" : "✎"}
          </button>
        ) : null}
        {labelExtra}
      </span>
      <input {...props} />
    </label>
  );
}
export default function DashboardApp({ view }: Props) {
  const [authorized, setAuthorized] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const {
    data: cachedEntries,
    error,
    isLoading: loading,
    mutate: mutateEntries,
  } = useSWR<Entry[]>(authorized ? ENTRIES_CACHE_KEY : null, fetchEntries, {
    dedupingInterval: 30_000,
    revalidateOnFocus: false,
    keepPreviousData: true,
  });
  const entries = cachedEntries ?? EMPTY_ENTRIES;
  const [filter, setFilterState] = useState("all");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("date-desc");
  const [dashboardMonth, setDashboardMonth] = useState("all");
  const [modal, setModal] = useState<"add" | "edit" | "details" | "pay" | "refund" | null>(
    null,
  );
  const [selected, setSelected] = useState<Entry | null>(null);
  const setFilter = (value: string) => {
    setFilterState(value);
    setMenuOpen(false);
    window.dispatchEvent(new CustomEvent("dashboard-filter", { detail: value }));
  };
  const [form, setForm] = useState<EntryInput>(blank);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(firebaseAuth, async (user) => {
      if (user && isIdleExpired()) await signOut(firebaseAuth).catch(() => undefined);
      if (!firebaseAuth.currentUser || !(await verifyAdmin()))
        window.location.replace("/login");
      else setAuthorized(true);
    });
    return unsubscribe;
  }, []);
  useIdleSignOut(authorized);

  const filtered = useMemo(() => {
    const result = entries.filter(
      (entry) =>
        (filter === "all" || entry.status === filter) &&
        (!query ||
          [
            entry.client,
            entry.service,
            entry.phone,
            entry.email,
            entry.reference,
            entry.notes,
            entry.status,
          ]
            .join(" ")
            .toLowerCase()
            .includes(query.toLowerCase())),
    );
    const sortDate = (entry: Entry) => activeDate(entry).date || "";
    const sorters: Record<string, (a: Entry, b: Entry) => number> = {
      "date-desc": (a, b) => sortDate(b).localeCompare(sortDate(a)),
      "date-asc": (a, b) => sortDate(a).localeCompare(sortDate(b)),
      "due-desc": (a, b) => remaining(b) - remaining(a),
      "deal-desc": (a, b) => b.deal - a.deal,
      "name-asc": (a, b) => a.client.localeCompare(b.client),
    };
    return result.sort(sorters[sort]);
  }, [entries, filter, query, sort]);
  const active = entries.filter(
    (entry) => !["Pending", "Cancelled"].includes(entry.status),
  );
  const dueEntries = active.filter((entry) =>
    ["Progress", "Due Later"].includes(entry.status),
  );
  const totals = {
    deal: active.reduce((sum, entry) => sum + entry.deal, 0),
    received: entries.reduce((sum, entry) => sum + retained(entry), 0),
    due: dueEntries.reduce((sum, entry) => sum + remaining(entry), 0),
    complete: active.filter((entry) => entry.status === "Complete").length,
  };

  const openAdd = () => {
    setForm({ ...blank, date: today() });
    setSelected(null);
    setModal("add");
  };
  const openEdit = (entry: Entry) => {
    setForm({
      ...entry,
      payments: [...entry.payments],
      email: entry.email || "",
      phone: entry.phone || "",
      notes: entry.notes || "",
      commissionDate: entry.commission > 0 ? commissionDateOf(entry) : "",
      commissionPaid: entry.commissionPaid !== false,
      advanceDate: entry.advance > 0 ? advanceDateOf(entry) : "",
    });
    setSelected(entry);
    setModal("edit");
  };
  // Show why a change was refused and load the latest entries, so reopening is up to date.
  const showFailure = async (reason: unknown) => {
    alert(reason instanceof Error ? reason.message : "Request failed");
    await mutateEntries();
  };
  const save = async () => {
    if (!form.client.trim() || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    try {
    // Payments and refunds are only changed through their own dialogs.
    const data: Partial<EntryInput> = { ...form, service: form.service.trim() || "Not set" };
    if (selected) {
      delete data.payments;
      delete data.refunds;
    }
    const result = selected
      ? await api<Entry>(`/entries/${selected._id}`, {
          method: "PUT",
          body: JSON.stringify(data),
        })
      : await api<Entry>("/entries", {
          method: "POST",
          body: JSON.stringify(data),
        });
    await mutateEntries((current = []) =>
      selected
        ? current.map((entry) => (entry._id === result._id ? result : entry))
        : [result, ...current],
      { revalidate: false },
    );
    setSelected(result);
    setModal(null);
    } catch (reason) {
      await showFailure(reason);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };
  const remove = async () => {
    if (!selected || !confirm("Delete this entry? It will be removed permanently after 30 days.")) return;
    try {
    await api(`/entries/${selected._id}`, { method: "DELETE" });
    await mutateEntries(
      (current = []) => current.filter((entry) => entry._id !== selected._id),
      { revalidate: false },
    );
    setModal(null);
    } catch (reason) {
      await showFailure(reason);
    }
  };
  const start = async (entry: Entry) => {
    try {
    const result = await api<Entry>(`/entries/${entry._id}`, {
      method: "PUT",
      body: JSON.stringify({ status: "Progress", __v: entry.__v }),
    });
    await mutateEntries(
      (current = []) =>
        current.map((item) => (item._id === result._id ? result : item)),
      { revalidate: false },
    );
    } catch (reason) {
      await showFailure(reason);
    }
  };
  const pay = async (amount: number, date: string) => {
    if (!selected || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    try {
    const result = await api<Entry>(`/entries/${selected._id}/payments`, {
      method: "POST",
      body: JSON.stringify({ amount, date }),
    });
    await mutateEntries(
      (current = []) =>
        current.map((entry) => (entry._id === result._id ? result : entry)),
      { revalidate: false },
    );
    setModal(null);
    } catch (reason) {
      await showFailure(reason);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };
  const refund = async (amount: number, date: string) => {
    if (!selected || savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    try {
    const result = await api<Entry>(`/entries/${selected._id}/refunds`, {
      method: "POST",
      body: JSON.stringify({ amount, date }),
    });
    await mutateEntries(
      (current = []) =>
        current.map((entry) => (entry._id === result._id ? result : entry)),
      { revalidate: false },
    );
    setSelected(result);
    setModal("details");
    } catch (reason) {
      await showFailure(reason);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  if (!authorized || loading) return <LedgerLoading view={view} />;

  return (
    <div className="app-shell">
      {menuOpen && (
        <button
          className="sidebar-scrim"
          aria-label="Close navigation menu"
          onClick={() => setMenuOpen(false)}
        />
      )}
      <aside
        className={`sidebar${menuOpen ? " sidebar-open" : ""}`}
        id="app-sidebar"
      >
        <div className="brand">
          <Image className="sidebar-company-logo" src="/Easy Tech solution logo.png" alt="EASY TECH LONDON LTD logo" width={40} height={40} />
          <div>
            <b>EASY TECH LONDON LTD</b>
            <small>Client & payment ledger</small>
          </div>
          <button
            className="mobile-sidebar-close"
            aria-label="Close navigation menu"
            onClick={() => setMenuOpen(false)}
          >
            <FaTimes />
          </button>
        </div>
        <nav>
          <Link className={view === "dashboard" ? "active" : ""} href="/dashboard" onClick={() => setMenuOpen(false)}>
            Dashboard
          </Link>
          <Link className={view === "ledger" ? "active" : ""} href="/ledger" onClick={() => setMenuOpen(false)}>
            All entries
          </Link>
          <Link href="/notifications" onClick={() => setMenuOpen(false)}>
            Notifications
          </Link>
        </nav>
        {view === "ledger" && <><p className="nav-label">Filter by status</p>
          {["all", ...STATUSES].map((status) => (
            <button
              key={status}
              className={filter === status ? "filter active" : "filter"}
              onClick={() => setFilter(status)}
            >
              {status === "all" ? "All entries" : status}
              <span>
                {status === "all"
                  ? entries.length
                  : entries.filter((entry) => entry.status === status).length}
              </span>
            </button>
          ))}
        </>}
        <div className="sidebar-bottom">
          <p>Collected so far</p>
          <strong>{money(totals.received)}</strong>
          <div className="progress">
            <i
              style={{
                width: `${totals.deal ? Math.min(100, (totals.received / totals.deal) * 100) : 0}%`,
              }}
            />
          </div>
          <button className="signout" onClick={() => signOut(firebaseAuth)}>
            Sign out
          </button>
        </div>
      </aside>
      <main className="content content-compact">
        <div className="mobile-topbar">
          <button
            className="menu-toggle"
            aria-label="Open navigation menu"
            aria-expanded={menuOpen}
            aria-controls="app-sidebar"
            onClick={() => setMenuOpen(true)}
          >
            <FaBars />
          </button>
          <Image src="/Easy Tech solution logo.png" alt="" width={32} height={32} />
          <strong>EASY TECH LONDON LTD</strong>
        </div>
        <header>
          <div>
            <p className="eyebrow">
              EASY TECH LONDON LTD /{" "}
              {view === "dashboard" ? "OVERVIEW" : "LEDGER"}
            </p>
            <h1>
              {view === "dashboard"
                ? "Good work, clearly seen."
                : "All client entries"}
            </h1>
            <p className="muted">
              {loading
                ? "Loading your ledger..."
                : `${entries.length} entries on the book`}
            </p>
          </div>
          <div
            style={{
              display: "flex",
              gap: "10px",
              alignItems: "center",
              flexWrap: "wrap",
            }}
          >
            <Link
              href="/notifications"
              className="secondary hide-on-mobile"
              style={{
                display: "inline-flex",
                alignItems: "center",
                padding: "10px 16px",
                borderRadius: "10px",
                border: "1px solid rgba(0,0,0,0.15)",
                fontWeight: 600,
                textDecoration: "none",
                color: "inherit",
                whiteSpace: "nowrap",
              }}
            >
              Notifications
            </Link>
            <button
              className="primary responsive-add-header"
              onClick={openAdd}
            >
              + Add entry
            </button>
          </div>
        </header>
        {error && (
          <div className="error banner">
            {error instanceof Error ? error.message : "Could not load entries"}
          </div>
        )}
        {view === "dashboard" ? (
          <Overview
            entries={entries}
            onAdd={openAdd}
            month={dashboardMonth}
            setMonth={setDashboardMonth}
            onPay={(entry) => {
              setSelected(entry);
              setModal("pay");
            }}
          />
        ) : (
          <Ledger
            entries={filtered}
            onAdd={openAdd}
            query={query}
            filter={filter}
            sort={sort}
            setQuery={setQuery}
            setFilter={setFilterState}
            setSort={setSort}
            onDetails={(entry) => {
              setSelected(entry);
              setModal("details");
            }}
            onEdit={openEdit}
            onPay={(entry) => {
              setSelected(entry);
              setModal("pay");
            }}
            onStart={start}
          />
        )}
      </main>
      {modal === "add" || modal === "edit" ? (
        <Editor
          form={form}
          setForm={setForm}
          selected={selected}
          onSave={save}
          saving={saving}
          onDelete={remove}
          onClose={() => setModal(null)}
        />
      ) : null}
      {modal === "details" && selected ? (
        <Details
          entry={selected}
          onClose={() => setModal(null)}
          onEdit={() => openEdit(selected)}
          onPay={() => setModal("pay")}
          onRefund={() => setModal("refund")}
          onStart={() => start(selected)}
        />
      ) : null}
      {modal === "pay" && selected ? (
        <Payment entry={selected} onClose={() => setModal(null)} onSave={pay} saving={saving} />
      ) : null}
      {modal === "refund" && selected ? (
        <RefundDialog entry={selected} onClose={() => setModal("details")} onSave={refund} saving={saving} />
      ) : null}
    </div>
  );
}

function Overview({
  entries,
  onAdd,
  month,
  setMonth,
  onPay,
}: {
  entries: Entry[];
  onAdd: () => void;
  month: string;
  setMonth: (value: string) => void;
  onPay: (entry: Entry) => void;
}) {
  const [statusFilter, setStatusFilter] = useState("all");
  const [showMonthlyDetails, setShowMonthlyDetails] = useState(true);
  const [half, setHalf] = useState<"first" | "second">(() =>
    Number(today().slice(5, 7)) <= 6 ? "first" : "second",
  );
  useEffect(() => {
    const handleFilter = (event: Event) => setStatusFilter((event as CustomEvent<string>).detail);
    window.addEventListener("dashboard-filter", handleFilter);
    return () => window.removeEventListener("dashboard-filter", handleFilter);
  }, []);
  const filteredEntries =
    statusFilter === "all"
      ? entries
      : entries.filter((entry) => entry.status === statusFilter);
  const monthKeys = [
    ...new Set(
      filteredEntries
        .flatMap((entry) => [
          jobDate(entry),
          commissionDateOf(entry),
          advanceDateOf(entry),
          ...(entry.dealAdjustments || []).map((adj) => adj.date),
          ...entry.payments.map((payment) => payment.date),
          ...(entry.refunds || []).map((refund) => refund.date),
        ])
        .map(monthKey)
        .filter(Boolean),
    ),
  ]
    .sort()
    .reverse();
  const isActive = (entry: Entry) =>
    !["Pending", "Cancelled"].includes(entry.status);
  const inJobMonth = (entry: Entry) =>
    month === "all" || monthKey(jobDate(entry)) === month;
  const activeJobs = filteredEntries.filter(
    (entry) => isActive(entry) && inJobMonth(entry),
  );
  const active = filteredEntries.filter(
    (entry) =>
      isActive(entry) &&
      (inJobMonth(entry) ||
        (entry.dealAdjustments || []).some(
          (adj) => monthKey(adj.date) === month,
        )),
  );
  const dueEntries = activeJobs.filter((entry) =>
    ["Progress", "Due Later"].includes(entry.status),
  );
  const deal = filteredEntries.reduce(
    (sum, entry) => sum + dealInMonth(entry, month),
    0,
  );
  const commission = filteredEntries.reduce(
    (sum, entry) => sum + commissionInMonth(entry, month),
    0,
  );
  const commissionDueTotal = filteredEntries.reduce(
    (sum, entry) => sum + commissionDue(entry),
    0,
  );
  const receivedInMonth = filteredEntries.reduce(
      (sum, entry) =>
        sum +
        (month === "all" || monthKey(advanceDateOf(entry)) === month
          ? n(entry.advance)
          : 0) +
        entry.payments.reduce(
          (paymentSum, payment) =>
            paymentSum +
            (month === "all" || monthKey(payment.date) === month
              ? n(payment.amount)
              : 0),
          0,
        ),
      0,
    );
  const refundsInMonth = filteredEntries.reduce(
      (sum, entry) =>
        sum + (entry.refunds || [])
          .filter((refund) => month === "all" || monthKey(refund.date) === month)
          .reduce((refundSum, refund) => refundSum + n(refund.amount), 0),
      0,
    );
  const netReceivedInMonth = receivedInMonth - refundsInMonth;
  const netBalance = netReceivedInMonth - commission;
  const due = dueEntries.reduce((sum, entry) => sum + remaining(entry), 0);
  const owingAll = dueEntries
    .filter((entry) => remaining(entry) > 0)
    .sort((a, b) => remaining(b) - remaining(a));
  const owing = owingAll.slice(0, 6);
  const monthlyPayments = filteredEntries
    .flatMap((entry) => [
      ...(month === "all" || monthKey(advanceDateOf(entry)) === month
        ? [{
            key: `${entry._id}-advance`,
            date: advanceDateOf(entry),
            client: entry.client,
            service: entry.service,
            type: "Advance",
            amount: n(entry.advance),
          }]
        : []),
      ...entry.payments
        .filter((payment) => month === "all" || monthKey(payment.date) === month)
        .map((payment, index) => ({
          key: `${entry._id}-payment-${payment.date}-${index}`,
          date: payment.date,
          client: entry.client,
          service: entry.service,
          type: "Later payment",
          amount: n(payment.amount),
        })),
      ...(entry.refunds || [])
        .filter((refund) => month === "all" || monthKey(refund.date) === month)
        .map((refund, index) => ({
          key: `${entry._id}-refund-${refund.date}-${index}`,
          date: refund.date,
          client: entry.client,
          service: entry.service,
          type: "Refund",
          amount: -n(refund.amount),
        })),
    ])
    .filter((payment) => payment.amount !== 0)
    .sort((a, b) => b.date.localeCompare(a.date));
  const latestYear = monthKeys.length
    ? Math.max(...monthKeys.map((key) => Number(key.slice(0, 4))))
    : Number(today().slice(0, 4));
  const halfMonths = (half === "first" ? [1, 2, 3, 4, 5, 6] : [7, 8, 9, 10, 11, 12]).map(
    (m) => `${latestYear}-${String(m).padStart(2, "0")}`,
  );
  const byMonth = halfMonths
    .filter((key) => monthKeys.includes(key))
    .map((key) => {
      const monthEntries = filteredEntries.filter(
        (entry) =>
          monthKey(jobDate(entry)) === key &&
          !["Pending", "Cancelled"].includes(entry.status),
      );
      const jobs = monthEntries.length;
      const done = monthEntries.filter(
        (entry) => entry.status === "Complete",
      ).length;
      const collected = filteredEntries.reduce(
        (sum, entry) =>
          sum +
          (monthKey(advanceDateOf(entry)) === key ? n(entry.advance) : 0) +
          entry.payments
            .filter((payment) => monthKey(payment.date) === key)
            .reduce((paymentSum, payment) => paymentSum + n(payment.amount), 0) -
          (entry.refunds || [])
            .filter((refund) => monthKey(refund.date) === key)
            .reduce((refundSum, refund) => refundSum + n(refund.amount), 0),
        0,
      );
      const monthDeal = filteredEntries.reduce(
        (sum, entry) => sum + dealInMonth(entry, key),
        0,
      );
      const monthDue = monthEntries
        .filter((entry) => ["Progress", "Due Later"].includes(entry.status))
        .reduce((sum, entry) => sum + remaining(entry), 0);
      return { key, jobs, done, collected, monthDeal, monthDue };
    });
  const peak = Math.max(1, ...byMonth.map((item) => item.jobs));
  return (
    <section className="stack">
      <div className="month-filter">
        <label htmlFor="dashboard-month">Showing month</label>
        <select
          id="dashboard-month"
          value={month}
          onChange={(event) => setMonth(event.target.value)}
        >
          <option value="all">All months</option>
          {monthKeys.map((key) => (
            <option key={key} value={key}>
              {monthName(key)}
            </option>
          ))}
        </select>
        <Link href="/notifications" className="month-filter-notifications">
          Notifications
        </Link>
      </div>
      <div className="stats">
        <article>
          <span>Active deal amount</span>
          <strong>{money(deal)}</strong>
          <small>{activeJobs.length} active jobs</small>
        </article>
        <article className="green">
          <span>Net received</span>
          <strong>{money(netReceivedInMonth)}</strong>
          <small>Gross {money(receivedInMonth)} · Refunds − {money(refundsInMonth)}</small>
        </article>
        <article className="red">
          <span>Remaining due</span>
          <strong>{money(due)}</strong>
          <small>{owingAll.length} clients owing</small>
        </article>
        <button className="add-entry-stat" onClick={onAdd}>
          <span>+</span>
          Add entry
        </button>
      </div>
      <div className="summary-grid">
        <section className="panel">
          <div className="panel-heading">
            <div>
              <h2>Money summary</h2>
              <p className="muted">
                {month === "all" ? "All recorded work" : monthName(month)}
              </p>
            </div>
          </div>
          <dl className="money-summary">
            <div>
              <dt className="money-deal">Deal amount</dt>
              <dd>{money(deal)}</dd>
            </div>
            <div>
              <dt className="money-received">Gross received</dt>
              <dd className="green-text">{money(receivedInMonth)}</dd>
            </div>
            <div>
              <dt className="money-refund">Refunds</dt>
              <dd className="red-text">− {money(refundsInMonth)}</dd>
            </div>
            <div>
              <dt className="money-net">Net received</dt>
              <dd className="green-text">{money(netReceivedInMonth)}</dd>
            </div>
            <div>
              <dt className="money-commission">Agent commission</dt>
              <dd>− {money(commission)}</dd>
            </div>
            {commissionDueTotal > 0 && (
              <div>
                <dt className="money-commission">Commission to pay</dt>
                <dd className="money-commission">{money(commissionDueTotal)}</dd>
              </div>
            )}
            <div>
              <dt className="money-due">Due to collect</dt>
              <dd className="red-text">{money(due)}</dd>
            </div>
            <div>
              <dt className="money-balance">Net balance</dt>
              <dd className={netBalance >= 0 ? "green-text" : "red-text"}>{money(netBalance)}</dd>
            </div>
          </dl>
        </section>
        <section className="panel month-by-month">
          <div className="panel-heading">
            <div>
              <h2>Month by month</h2>
              <p className="muted">
                Jobs finished and money collected in each month.
              </p>
            </div>
            <div className="half-toggle" role="group" aria-label="Months shown">
              <button
                type="button"
                className={half === "first" ? "active" : ""}
                onClick={() => setHalf("first")}
              >
                Jan – Jun
              </button>
              <button
                type="button"
                className={half === "second" ? "active" : ""}
                onClick={() => setHalf("second")}
              >
                Jul – Dec
              </button>
            </div>
          </div>
          <div className="month-list">
            {byMonth.length ? (
              byMonth.map((item) => (
                <div className="month-row" key={item.key}>
                  <div className="month-row-heading">
                    <b>{monthName(item.key)}</b>
                    <span>
                      {item.done}/{item.jobs} done · {money(item.collected)}{" "}
                      net received
                    </span>
                  </div>
                  <div className="month-bar">
                    <i
                      style={{
                        width: `${Math.max(18, (item.jobs / peak) * 100)}%`,
                      }}
                    >
                      <em
                        style={{
                          width: `${item.jobs ? (item.done / item.jobs) * 100 : 0}%`,
                        }}
                      >
                        {item.jobs && item.done / item.jobs > 0.14
                          ? `${Math.round((item.done / item.jobs) * 100)}%`
                          : ""}
                      </em>
                    </i>
                  </div>
                  <small>
                    <span className="money-deal">Deal {money(item.monthDeal)}</span>
                    {" · "}
                    <span className="money-due">Due {money(item.monthDue)}</span>
                  </small>
                </div>
              ))
            ) : (
              <p className="empty">No monthly records in this half of the year yet.</p>
            )}
          </div>
        </section>
      </div>
      <label className="monthly-details-toggle">
        <input
          type="checkbox"
          checked={showMonthlyDetails}
          onChange={(event) => setShowMonthlyDetails(event.target.checked)}
        />
        Show monthly details
      </label>
      {showMonthlyDetails && <section className="panel monthly-details">
        <div className="panel-heading">
          <div>
            <h2>{month === "all" ? "All monthly details" : `${monthName(month)} details`}</h2>
            <p className="muted">Work started and payments received in this period.</p>
          </div>
        </div>
        <div className="monthly-detail-block">
          <div className="monthly-detail-heading">
            <h3>Work and balances</h3>
            <span>{activeJobs.length} jobs · {money(deal)} deal · {money(commission)} commission</span>
          </div>
          {active.length ? (
            <>
            <div className="monthly-table-wrap">
              <table>
                <thead>
                  <tr><th>Date</th><th>Client / service</th><th>Status</th><th>Deal</th><th>Commission</th><th>Current due</th></tr>
                </thead>
                <tbody>
                  {active.map((entry) => (
                    <tr key={entry._id}>
                      <td>{prettyDate(jobDate(entry))}</td>
                      <td><b>{entry.client}</b><small>{entry.service}</small></td>
                      <td>{entry.status}</td>
                      <td className="money-deal">{money(dealInMonth(entry, month))}</td>
                      <td className="money-commission">{commissionInMonth(entry, month) ? money(entry.commission) : "—"}</td>
                      <td className={remaining(entry) ? "red-text" : "green-text"}>{money(remaining(entry))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="monthly-mobile-list">
              {active.map((entry) => (
                <article className="monthly-mobile-card" key={entry._id}>
                  <div className="mobile-entry-heading">
                    <h3>{entry.client}</h3>
                    <span className="money-commission mobile-commission-top">
                      {commissionInMonth(entry, month) ? money(entry.commission) : "—"}
                    </span>
                  </div>
                  <div className="monthly-mobile-meta">
                    <span>{prettyDate(jobDate(entry))}</span>
                    <span>{entry.service}</span>
                  </div>
                  <dl className="mobile-entry-values">
                    <div>
                      <dt className="money-deal">Deal</dt>
                      <dd className="money-deal">{money(dealInMonth(entry, month))}</dd>
                    </div>
                    <div>
                      <dd><Badge status={entry.status} /></dd>
                    </div>
                    <div>
                      <dt>Current due</dt>
                      <dd className={remaining(entry) ? "red-text" : "green-text"}>
                        {money(remaining(entry))}
                      </dd>
                    </div>
                  </dl>
                </article>
              ))}
            </div>
            </>
          ) : (
            <p className="empty">No active work started in this period.</p>
          )}
        </div>
        <div className="monthly-detail-block">
          <div className="monthly-detail-heading">
            <h3>Payments and refunds</h3>
            <span>{monthlyPayments.length} transactions · Net {money(netReceivedInMonth)}</span>
          </div>
          {monthlyPayments.length ? (
            <>
            <div className="monthly-table-wrap">
              <table>
                <thead>
                  <tr><th>Date</th><th>Client / service</th><th>Payment type</th><th>Amount</th></tr>
                </thead>
                <tbody>
                  {monthlyPayments.map((payment) => (
                    <tr key={payment.key}>
                      <td>{prettyDate(payment.date)}</td>
                      <td><b>{payment.client}</b><small>{payment.service}</small></td>
                      <td><span className={`pay-type pay-type-${payment.type.toLowerCase().replace(" ", "-")}`}>{payment.type}</span></td>
                      <td className={payment.amount < 0 ? "red-text" : "green-text"}>
                        {payment.amount < 0 ? "− " : ""}{money(Math.abs(payment.amount))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="monthly-mobile-list">
              {monthlyPayments.map((payment) => (
                <article className="monthly-mobile-card" key={payment.key}>
                  <div className="mobile-entry-heading">
                    <h3>{payment.client}</h3>
                    <span>{prettyDate(payment.date)}</span>
                  </div>
                  <div className="monthly-mobile-meta">
                    <span>{payment.service}</span>
                  </div>
                  <dl className="mobile-entry-values">
                    <div>
                      <dt>Payment type</dt>
                      <dd><span className={`pay-type pay-type-${payment.type.toLowerCase().replace(" ", "-")}`}>{payment.type}</span></dd>
                    </div>
                    <div>
                      <dt>Amount</dt>
                      <dd className={payment.amount < 0 ? "red-text" : "green-text"}>
                        {payment.amount < 0 ? "− " : ""}{money(Math.abs(payment.amount))}
                      </dd>
                    </div>
                  </dl>
                </article>
              ))}
            </div>
            </>
          ) : (
            <p className="empty">No payments received in this period.</p>
          )}
        </div>
      </section>}
      <section className="panel">
        <div className="panel-heading">
          <div>
            <h2>Clients to follow up</h2>
            <p className="muted">The largest outstanding balances first.</p>
          </div>
          <a href="/ledger">View ledger</a>
        </div>
        {owing.length ? (
          <div className="followups">
            {owing.map((entry) => (
              <div className="followup" key={entry._id}>
                <div>
                  <b>{entry.client}</b>
                  <small>
                    {entry.service} · {prettyDate(jobDate(entry))}
                  </small>
                </div>
                <strong>{money(remaining(entry))}</strong>
                <button className="success" onClick={() => onPay(entry)}>
                  Take money
                </button>
              </div>
            ))}
            {owingAll.length > owing.length && (
              <p className="muted followup-more">
                +{owingAll.length - owing.length} more clients owing
              </p>
            )}
          </div>
        ) : (
          <p className="empty">Everyone has paid in full.</p>
        )}
      </section>
    </section>
  );
}

function Ledger({
  entries,
  onAdd,
  query,
  filter,
  sort,
  setQuery,
  setFilter,
  setSort,
  onDetails,
  onEdit,
  onPay,
  onStart,
}: {
  entries: Entry[];
  onAdd: () => void;
  query: string;
  filter: string;
  sort: string;
  setQuery: (value: string) => void;
  setFilter: (value: string) => void;
  setSort: (value: string) => void;
  onDetails: (entry: Entry) => void;
  onEdit: (entry: Entry) => void;
  onPay: (entry: Entry) => void;
  onStart: (entry: Entry) => void;
}) {
  const printReport = () => {
    const esc = (value: unknown) =>
      String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
    const rows = entries
      .map(
        (entry) =>
          `<tr><td>${esc(formatActiveDate(entry))}</td><td>${esc(entry.client)}</td><td>${esc(entry.service)}</td><td>${esc(entry.status)}</td><td>${money(entry.deal)}</td><td>${entry.status === "Pending" ? "-" : money(remaining(entry))}</td><td>${esc(entry.reference || "-")}</td><td>${esc(entry.phone || "-")}</td></tr>`,
      )
      .join("");
    const printWindow = window.open("", "_blank");
    if (!printWindow) return;
    printWindow.document.write(
      `<html><head><title>EASY TECH LONDON LTD - Client Report</title><style>body{font-family:Arial,sans-serif;color:#18221f;padding:24px}h1{font-size:22px}p{color:#66716b}table{width:100%;border-collapse:collapse;font-size:12px;margin-top:18px}th,td{border:1px solid #cfd6d1;padding:8px;text-align:left}th{background:#e8eeeb}</style></head><body><h1>EASY TECH LONDON LTD - Client & Payment Report</h1><p>${entries.length} entries shown · Printed ${prettyDate(today())}</p><table><thead><tr><th>Date</th><th>Client</th><th>Service</th><th>Status</th><th>Deal</th><th>Remaining</th><th>Reference</th><th>Phone</th></tr></thead><tbody>${rows}</tbody></table></body></html>`,
    );
    printWindow.document.close();
    printWindow.focus();
    printWindow.print();
  };
  const activeEntries = entries.filter(
    (entry) => !["Pending", "Cancelled"].includes(entry.status),
  );
  const dueEntries = activeEntries.filter((entry) =>
    ["Progress", "Due Later"].includes(entry.status),
  );
  const visibleDeal = activeEntries.reduce(
    (sum, entry) => sum + n(entry.deal),
    0,
  );
  const visibleReceived = entries.reduce(
    (sum, entry) => sum + retained(entry),
    0,
  );
  const visibleDue = dueEntries.reduce(
    (sum, entry) => sum + remaining(entry),
    0,
  );
  const pendingDeal = entries
    .filter((entry) => entry.status === "Pending")
    .reduce((sum, entry) => sum + n(entry.deal), 0);
  const visibleComplete = activeEntries.filter(
    (entry) => entry.status === "Complete",
  ).length;
  const pageSize = 10;
  const [page, setPage] = useState(1);
  const pageCount = Math.max(1, Math.ceil(entries.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const pageEntries = entries.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize,
  );
  const totalDeal = entries.reduce((sum, entry) => sum + n(entry.deal), 0);
  const totalDue = entries.reduce(
    (sum, entry) => sum + (entry.status === "Pending" ? 0 : remaining(entry)),
    0,
  );
  return (
    <section className="stack">
      <div className="ledger-stats">
        <article className="entries-count">
          <span>Entries shown</span>
          <strong>{entries.length}</strong>
          <small>
            {visibleComplete} complete ·{" "}
            {dueEntries.filter((entry) => remaining(entry) > 0).length} still
            owing
          </small>
        </article>
        <article className="active-deal-stat">
          <span>Active deal amount</span>
          <strong>{money(visibleDeal)}</strong>
          <small>Excludes pending deals</small>
        </article>
        <article className="green received-stat">
          <span>Net received</span>
          <strong>{money(visibleReceived)}</strong>
          <small>After refunds</small>
        </article>
        <article className="red remaining-stat">
          <span>Remaining due</span>
          <strong>{money(visibleDue)}</strong>
          <small>
            {dueEntries.filter((entry) => remaining(entry) > 0).length} clients
            to follow up
          </small>
        </article>
        <button className="add-entry-stat" onClick={onAdd}>
          <span>+</span>
          Add entry
        </button>
        <article className="pending-card">
          <span>Pending discussions</span>
          <strong>{money(pendingDeal)}</strong>
          <small>
            {entries.filter((entry) => entry.status === "Pending").length}{" "}
            future/on-hold entries
          </small>
        </article>
      </div>
      <div className="toolbar">
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search client, service, phone, reference or email"
        />
        <div className="toolbar-filters">
          <select
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
          >
            <option value="all">All statuses</option>
            {STATUSES.map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>
          <select value={sort} onChange={(event) => setSort(event.target.value)}>
            <option value="date-desc">Newest first</option>
            <option value="date-asc">Oldest first</option>
            <option value="due-desc">Biggest due first</option>
            <option value="deal-desc">Biggest deal first</option>
            <option value="name-asc">Client A-Z</option>
          </select>
          <button className="print-button phone-hide" onClick={printReport}>
            Save as PDF
          </button>
        </div>
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Client</th>
              <th>Service</th>
              <th>Status</th>
              <th>Deal</th>
              <th>Remaining</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {pageEntries.map((entry) => {
              const due = entry.status === "Pending" ? 0 : remaining(entry);
              return (
                <tr key={entry._id}>
                  <td>{formatActiveDate(entry)}</td>
                  <td>
                    <b>{entry.client}</b>
                  </td>
                  <td>{entry.service}</td>
                  <td>
                    <Badge status={entry.status} />
                  </td>
                  <td>{money(entry.deal)}</td>
                  <td className={due ? "red-text" : ""}>
                    {entry.status === "Pending" || due === 0 ? "-" : money(due)}
                  </td>
                  <td className="actions">
                    {entry.status === "Pending" && (
                      <button onClick={() => onStart(entry)}>Start</button>
                    )}
                    {["Progress", "Due Later"].includes(entry.status) && (
                      <button className="success" onClick={() => onPay(entry)}>
                        Add money
                      </button>
                    )}
                    <button onClick={() => onDetails(entry)}>Details</button>
                    <button onClick={() => onEdit(entry)}>Edit</button>
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <th colSpan={4}>Total (all shown, incl. pending &amp; cancelled)</th>
              <th>{money(totalDeal)}</th>
              <th className="red-text">{money(totalDue)}</th>
              <th />
            </tr>
          </tfoot>
        </table>
        <div className="mobile-entry-list">
          {pageEntries.map((entry) => (
            <article className="mobile-entry" key={entry._id}>
              <div className="mobile-entry-heading">
                <h3>{entry.client}</h3>
                <Badge status={entry.status} />
              </div>
              <dl className="mobile-entry-values">
                <div>
                  <dt>Deal</dt>
                  <dd>{money(entry.deal)}</dd>
                </div>
                <div>
                  <dt>Remaining</dt>
                  <dd className={remaining(entry) ? "red-text" : ""}>
                    {entry.status === "Pending" || remaining(entry) === 0
                      ? "-"
                      : money(remaining(entry))}
                  </dd>
                </div>
              </dl>
              <div className="tablet-entry-meta">
                <div>
                  <small>Entry date</small>
                  <span>{prettyDate(entry.date)}</span>
                </div>
                <div>
                  <small>Service</small>
                  <span className={`service-type ${serviceTone(entry.service)}`}>
                    {entry.service}
                  </span>
                </div>
              </div>
              <div className="tablet-entry-actions">
                {entry.status === "Pending" && (
                  <button onClick={() => onStart(entry)}>Start</button>
                )}
                {["Progress", "Due Later"].includes(entry.status) && (
                  <button className="success" onClick={() => onPay(entry)}>
                    Add money
                  </button>
                )}
                <button onClick={() => onDetails(entry)}>Details</button>
                <button onClick={() => onEdit(entry)}>Edit</button>
              </div>
              <button
                className="link-button mobile-entry-details"
                onClick={() => onDetails(entry)}
              >
                Details
              </button>
            </article>
          ))}
        </div>
        {!entries.length && (
          <p className="empty">No entry matches this search.</p>
        )}
        <div className="pagination">
          <span>
            Showing {entries.length ? (currentPage - 1) * pageSize + 1 : 0}-
            {Math.min(currentPage * pageSize, entries.length)} of{" "}
            {entries.length}
          </span>
          <div>
            <button
              disabled={currentPage === 1}
              onClick={() => setPage(currentPage - 1)}
            >
              Previous
            </button>
            <b>
              Page {currentPage} of {pageCount}
            </b>
            <button
              disabled={currentPage === pageCount}
              onClick={() => setPage(currentPage + 1)}
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

function Editor({
  form,
  setForm,
  selected,
  onSave,
  saving,
  onDelete,
  onClose,
}: {
  form: EntryInput;
  setForm: React.Dispatch<React.SetStateAction<EntryInput>>;
  selected: Entry | null;
  onSave: () => void;
  saving: boolean;
  onDelete: () => void;
  onClose: () => void;
}) {
  const update = (key: keyof EntryInput, value: string | number | boolean) =>
    setForm((current) => {
      const next = { ...current, [key]: value };
      if (
        !selected &&
        (key === "deal" || key === "advance") &&
        next.deal > 0 &&
        next.deal === next.advance
      ) {
        next.status = "Progress";
      }
      return next;
    });
  const [serviceOptions, setServiceOptions] = useState<string[]>(() => {
    if (typeof window === "undefined") return SERVICE_OPTIONS;
    const saved = JSON.parse(
      localStorage.getItem("EASY TECH-services") || "[]",
    ) as unknown;
    return Array.isArray(saved)
      ? [
          ...new Set([
            ...SERVICE_OPTIONS,
            ...saved.filter(
              (value): value is string => typeof value === "string",
            ),
          ]),
        ]
      : SERVICE_OPTIONS;
  });
  const [showAdvanceDate, setShowAdvanceDate] = useState(false);
  const [showCommissionDate, setShowCommissionDate] = useState(false);
  const [showStartedDate, setShowStartedDate] = useState(false);
  const rememberService = (value: string) => {
    const service = value.trim();
    if (!service || serviceOptions.includes(service)) return;
    const next = [...serviceOptions, service];
    setServiceOptions(next);
    localStorage.setItem("EASY TECH-services", JSON.stringify(next));
  };
  return (
    <div className="modal-backdrop">
      <section className="modal">
        <div className="modal-heading">
          <h2>{selected ? "Edit entry" : "Add entry"}</h2>
          <button onClick={onClose}>Close</button>
        </div>
        <div className="form-grid">
          <Field
            label="Entry date"
            type="date"
            value={form.date}
            disabled={Boolean(selected)}
            onChange={(event) => update("date", event.target.value)}
          />
          <Field
            label="Client name"
            value={form.client}
            onChange={(event) => update("client", event.target.value)}
          />
          <label className="field">
            <span>Service type</span>
            <input
              list="service-options"
              value={form.service}
              placeholder="Type or select service"
              onChange={(event) => update("service", event.target.value)}
              onBlur={(event) => rememberService(event.target.value)}
            />
            <datalist id="service-options">
              {serviceOptions.map((service) => (
                <option key={service} value={service} />
              ))}
            </datalist>
          </label>
          <label className="field">
            <span>
              Status
              {form.startedDate ? (
                <button
                  type="button"
                  className="date-edit-button"
                  title="Edit work started date"
                  aria-label="Edit work started date"
                  onClick={(event) => {
                    event.preventDefault();
                    setShowStartedDate((value) => !value);
                  }}
                >
                  {showStartedDate ? "✕" : "✎"}
                </button>
              ) : null}
            </span>
            <select
              value={form.status}
              onChange={(event) =>
                update("status", event.target.value as EntryStatus)
              }
            >
              {STATUSES.map((status) => (
                <option key={status}>{status}</option>
              ))}
            </select>
          </label>
          <Field
            label="Deal amount"
            labelColor="#92400e"
            type="number"
            value={form.deal || ""}
            onChange={(event) => update("deal", Number(event.target.value))}
          />
          <Field
            label="Advance paid"
            labelColor="#1d4ed8"
            dateToggle={{
              open: showAdvanceDate,
              onToggle: () => setShowAdvanceDate((value) => !value),
              title: "Edit advance date",
            }}
            type="number"
            value={form.advance || ""}
            onChange={(event) => update("advance", Number(event.target.value))}
          />
          {showAdvanceDate && (
            <Field
              label="Advance date"
              labelColor="#1d4ed8"
              type="date"
              value={form.advanceDate || ""}
              onChange={(event) => update("advanceDate", event.target.value)}
            />
          )}
          {selected && (
            <Field
              label="Remaining due (£)"
              type="number"
              min="0"
              step="0.01"
              value={remaining(form)}
              onChange={(event) =>
                update(
                  "deal",
                  received(form) + Math.max(0, Number(event.target.value) || 0),
                )
              }
            />
          )}
          <Field
            label="Email"
            type="email"
            value={form.email || ""}
            onChange={(event) => update("email", event.target.value)}
          />
          <Field
            label="Phone number"
            value={form.phone || ""}
            onChange={(event) => update("phone", event.target.value)}
          />
          <Field
            label="Commission"
            labelColor="#7e22ce"
            dateToggle={{
              open: showCommissionDate,
              onToggle: () => setShowCommissionDate((value) => !value),
              title: "Edit commission date",
            }}
            labelExtra={
              form.commission > 0 ? (
                <input
                  type="checkbox"
                  className="commission-paid-checkbox"
                  title="Commission paid to agent"
                  aria-label="Commission paid to agent"
                  checked={form.commissionPaid === true}
                  onClick={(event) => event.stopPropagation()}
                  onChange={(event) =>
                    update("commissionPaid", event.target.checked)
                  }
                />
              ) : null
            }
            type="number"
            value={form.commission || ""}
            onChange={(event) =>
              update("commission", Number(event.target.value))
            }
          />
          {showCommissionDate && (
            <Field
              label="Commission date"
              labelColor="#7e22ce"
              type="date"
              value={form.commissionDate || ""}
              onChange={(event) => update("commissionDate", event.target.value)}
            />
          )}
          {form.startedDate && showStartedDate ? (
            <Field
              label="Work started"
              labelColor="#0f766e"
              type="date"
              value={form.startedDate}
              onChange={(event) => update("startedDate", event.target.value)}
            />
          ) : null}
          <Field
            label="Reference"
            value={form.reference || ""}
            onChange={(event) => update("reference", event.target.value)}
          />
          <label className="field wide">
            <span>Notes</span>
            <textarea
              rows={3}
              value={form.notes || ""}
              onChange={(event) => update("notes", event.target.value)}
            />
          </label>
        </div>
        <div className="modal-actions">
          {selected && (
            <button className="danger" onClick={onDelete}>
              Delete
            </button>
          )}
          <button onClick={onClose}>Cancel</button>
          <button className="primary" onClick={onSave} disabled={saving}>
            {saving ? "Saving..." : "Save entry"}
          </button>
        </div>
      </section>
    </div>
  );
}

function Details({
  entry,
  onClose,
  onEdit,
  onPay,
  onRefund,
  onStart,
}: {
  entry: Entry;
  onClose: () => void;
  onEdit: () => void;
  onPay: () => void;
  onRefund: () => void;
  onStart: () => void;
}) {
  return (
    <div className="modal-backdrop">
      <section className="modal narrow">
        <div className="modal-heading">
          <div>
            <h2>{entry.client}</h2>
            <p className="muted">{entry.service}</p>
          </div>
          <button onClick={onClose}>Close</button>
        </div>
        <Badge status={entry.status} />
        <div className="detail-money">
          <div>
            <small>Deal</small>
            <b>{money(entry.deal)}</b>
          </div>
          <div>
            <small>Net received</small>
            <b className="green-text">{money(retained(entry))}</b>
          </div>
          <div>
            <small>Remaining</small>
            <b className="red-text">{money(remaining(entry))}</b>
          </div>
        </div>
        <dl className="details">
          <div>
            <dt>Entry date</dt>
            <dd>{prettyDate(entry.date)}</dd>
          </div>
          {entry.startedDate ? (
            <div>
              <dt>Work started</dt>
              <dd>{prettyDate(entry.startedDate)}</dd>
            </div>
          ) : null}
          {entry.advance > 0 ? (
            <div>
              <dt className="money-advance">Advance · {prettyDate(advanceDateOf(entry))}</dt>
              <dd className="money-advance">{money(entry.advance)}</dd>
            </div>
          ) : null}
          <div>
            <dt className="money-commission">
              Commission{entry.commission > 0 ? ` · ${prettyDate(commissionDateOf(entry))}` : ""}
            </dt>
            <dd className="money-commission">
              {entry.commission > 0
                ? `${money(entry.commission)}${entry.commissionPaid === false ? " · not paid yet" : " · paid"}`
                : "—"}
            </dd>
          </div>
          {entry.payments.length > 0 ? (
            entry.payments.map((payment, index) => (
              <div key={`${payment.date}-${index}`}>
                <dt>Additional payment · {prettyDate(payment.date)}</dt>
                <dd>{money(payment.amount)}</dd>
              </div>
            ))
          ) : (
            <div>
              <dt>Additional payments</dt>
              <dd>—</dd>
            </div>
          )}
          {(entry.refunds || []).map((refund, index) => (
            <div key={`refund-${refund.date}-${index}`}>
              <dt>Refund · {prettyDate(refund.date)}</dt>
              <dd className="red-text">− {money(refund.amount)}</dd>
            </div>
          ))}
          {(entry.updateHistory || []).map((update, index) => (
            <div key={`${update.date}-${index}`}>
              <dt>Update · {prettyDate(update.date)}</dt>
              <dd>
                {update.description}
                {update.by ? ` · by ${update.by}` : ""}
              </dd>
            </div>
          ))}
          <div>
            <dt>Phone</dt>
            <dd>{entry.phone || "—"}</dd>
          </div>
          <div>
            <dt>Email</dt>
            <dd>{entry.email || "—"}</dd>
          </div>
          <div>
            <dt>Reference</dt>
            <dd>{entry.reference || "—"}</dd>
          </div>
          <div>
            <dt>Notes</dt>
            <dd>{entry.notes || "—"}</dd>
          </div>
        </dl>
        <div className="modal-actions">
          {entry.status === "Pending" && (
            <button className="success" onClick={onStart}>
              Start processing
            </button>
          )}
          {["Progress", "Due Later"].includes(entry.status) && (
            <button className="success" onClick={onPay}>
              Add money
            </button>
          )}
          <button className="danger" onClick={onRefund}>
            Refund
          </button>
          <button className="primary" onClick={onEdit}>
            Edit entry
          </button>
        </div>
      </section>
    </div>
  );
}

function Payment({
  entry,
  onClose,
  onSave,
  saving,
}: {
  entry: Entry;
  onClose: () => void;
  onSave: (amount: number, date: string) => Promise<void>;
  saving: boolean;
}) {
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(today());
  return (
    <div className="modal-backdrop">
      <section className="modal narrow">
        <div className="modal-heading">
          <div>
            <h2>Receive payment</h2>
            <p className="muted">
              {entry.client} · {entry.service}
            </p>
          </div>
          <button onClick={onClose}>Close</button>
        </div>
        <div className="due-box">
          Current due <b>{money(remaining(entry))}</b>
        </div>
        <Field
          label="Payment date"
          type="date"
          value={date}
          onChange={(event) => setDate(event.target.value)}
        />
        <Field
          label="Amount received"
          type="number"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
        />
        <button
          className="link-button"
          onClick={() => setAmount(String(remaining(entry)))}
        >
          Fill full due amount
        </button>
        <div className="modal-actions">
          <button onClick={onClose}>Cancel</button>
          <button
            className="success"
            disabled={saving}
            onClick={() => void onSave(Number(amount), date)}
          >
            {saving ? "Saving..." : "Save payment"}
          </button>
        </div>
      </section>
    </div>
  );
}

function RefundDialog({
  entry,
  onClose,
  onSave,
  saving,
}: {
  entry: Entry;
  onClose: () => void;
  onSave: (amount: number, date: string) => Promise<void>;
  saving: boolean;
}) {
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(today());
  const maxRefund = retained(entry);
  const refundError =
    amount !== "" && Number(amount) > maxRefund
      ? `Refund cannot be more than ${money(maxRefund)} (amount received so far).`
      : amount !== "" && Number(amount) <= 0
        ? "Enter an amount more than £0."
        : "";
  return (
    <div className="modal-backdrop">
      <section className="modal narrow">
        <div className="modal-heading">
          <div>
            <h2>Refund client</h2>
            <p className="muted">{entry.client} · {entry.service}</p>
          </div>
          <button onClick={onClose}>Close</button>
        </div>
        <Field
          label="Refund date"
          type="date"
          value={date}
          onChange={(event) => setDate(event.target.value)}
        />
        <Field
          label="Amount refunded"
          type="number"
          min="0.01"
          step="0.01"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
        />
        <div className="due-box">
          Received so far <b>{money(maxRefund)}</b>
        </div>
        {refundError ? <p className="form-error">{refundError}</p> : null}
        <div className="modal-actions">
          <button onClick={onClose}>Cancel</button>
          <button
            className="danger"
            disabled={saving || !Number.isFinite(Number(amount)) || Number(amount) <= 0 || Number(amount) > maxRefund}
            onClick={() => void onSave(Number(amount), date)}
          >
            {saving ? "Saving..." : "Save refund"}
          </button>
        </div>
      </section>
    </div>
  );
}
