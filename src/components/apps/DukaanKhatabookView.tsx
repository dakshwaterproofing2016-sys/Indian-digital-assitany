import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Mic,
  MicOff,
  Plus,
  Printer,
  Receipt,
  Send,
  Sparkles,
  Store,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { createUniversalShareLink } from '../../utils/universalLinkClient';
import { computeDaysUntilDate } from '../../utils/dailySovereignHelpers';

interface KhataEntry {
  id: string;
  type: 'udhaar' | 'jama';
  amount: number;
  note: string;
  createdAt: number;
}

interface KhataCustomer {
  id: string;
  name: string;
  phone?: string;
  balanceDue: number;
  dueDate?: string;
  entries: KhataEntry[];
  updatedAt: number;
}

interface BillItem {
  id: string;
  name: string;
  qty: number;
  rate: number;
}

interface SavedBill {
  id: string;
  customerName: string;
  items: BillItem[];
  gstPercent: number;
  totalInr: number;
  createdAt: number;
}

const CUSTOMERS_KEY = 'india_khata_customers_v1';
const BILLS_KEY = 'india_khata_bills_v1';
const CITIZEN_PROFILE_KEY = 'india_citizen_autofill_v1';

const DEFAULT_CUSTOMERS: KhataCustomer[] = [
  {
    id: 'cust-ramesh',
    name: 'Ramesh Kirana',
    phone: '9876543210',
    balanceDue: 450,
    updatedAt: Date.now() - 86400000,
    entries: [
      { id: 'e1', type: 'udhaar', amount: 650, note: 'Aata 10kg + Mustard Oil', createdAt: Date.now() - 172800000 },
      { id: 'e2', type: 'jama', amount: 200, note: 'Cash received', createdAt: Date.now() - 86400000 },
    ],
  },
  {
    id: 'cust-suresh',
    name: 'Suresh Contractor',
    phone: '9811122233',
    balanceDue: 1200,
    updatedAt: Date.now() - 43200000,
    entries: [
      { id: 'e3', type: 'udhaar', amount: 1200, note: 'Waterproofing seal pack', createdAt: Date.now() - 43200000 },
    ],
  },
];

function safeReadCustomers(): KhataCustomer[] {
  try {
    const raw = localStorage.getItem(CUSTOMERS_KEY);
    if (!raw) {
      localStorage.setItem(CUSTOMERS_KEY, JSON.stringify(DEFAULT_CUSTOMERS));
      return DEFAULT_CUSTOMERS;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : DEFAULT_CUSTOMERS;
  } catch {
    return DEFAULT_CUSTOMERS;
  }
}

function safeWriteCustomers(list: KhataCustomer[]): void {
  try {
    localStorage.setItem(CUSTOMERS_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
}

function safeReadBills(): SavedBill[] {
  try {
    const raw = localStorage.getItem(BILLS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function safeWriteBills(bills: SavedBill[]): void {
  try {
    localStorage.setItem(BILLS_KEY, JSON.stringify(bills.slice(0, 30)));
  } catch {
    // ignore
  }
}

function escapeHtmlText(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export const DukaanKhatabookView: React.FC = () => {
  const [tab, setTab] = useState<'khata' | 'billing' | 'vasooli'>('khata');
  const [customers, setCustomers] = useState<KhataCustomer[]>(() => safeReadCustomers());
  const [bills, setBills] = useState<SavedBill[]>(() => safeReadBills());

  const [quickCmd, setQuickCmd] = useState('');
  const [isListeningVoice, setIsListeningVoice] = useState(false);
  const [cmdFeedback, setCmdFeedback] = useState<string | null>(null);
  const [newCustomerName, setNewCustomerName] = useState('');
  const [newCustomerPhone, setNewCustomerPhone] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [sharingCustId, setSharingCustId] = useState<string | null>(null);
  const [customAmtMap, setCustomAmtMap] = useState<Record<string, string>>({});

  // Billing states
  const [shopName, setShopName] = useState('Apni Dukaan Store');
  const [billCustomer, setBillCustomer] = useState('Cash Customer');
  const [gstPercent, setGstPercent] = useState(0);
  const [items, setItems] = useState<BillItem[]>([
    { id: 'item-1', name: 'Aata (5 kg)', qty: 1, rate: 210 },
    { id: 'item-2', name: 'Sarso Tel (1 L)', qty: 1, rate: 165 },
  ]);
  const [newItemName, setNewItemName] = useState('');
  const [newItemQty, setNewItemQty] = useState('1');
  const [newItemRate, setNewItemRate] = useState('');

  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  useEffect(() => {
    const onKhataUpdated = () => {
      setCustomers(safeReadCustomers());
      setBills(safeReadBills());
    };
    const onVoiceCmd = (ev: Event) => {
      const detail = (ev as CustomEvent<{ command?: string; tab?: string }>).detail;
      if (
        detail?.command === 'khata_tab' &&
        (detail.tab === 'khata' || detail.tab === 'billing' || detail.tab === 'vasooli')
      ) {
        setTab(detail.tab);
      }
    };
    window.addEventListener('india-khata-updated', onKhataUpdated);
    window.addEventListener('india-studio-voice-cmd', onVoiceCmd);
    return () => {
      window.removeEventListener('india-khata-updated', onKhataUpdated);
      window.removeEventListener('india-studio-voice-cmd', onVoiceCmd);
    };
  }, []);

  const totalUdhaarDue = useMemo(
    () => customers.reduce((sum, c) => sum + Math.max(0, c.balanceDue), 0),
    [customers]
  );

  const vasooliQueue = useMemo(() => {
    return customers
      .filter((c) => c.balanceDue > 0)
      .sort((a, b) => {
        const aDays = a.dueDate ? computeDaysUntilDate(a.dueDate) : 9999;
        const bDays = b.dueDate ? computeDaysUntilDate(b.dueDate) : 9999;
        if (aDays !== bDays) return aDays - bDays;
        return b.balanceDue - a.balanceDue;
      });
  }, [customers]);

  const monthlyHisab = useMemo(() => {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    let monthUdhaar = 0;
    let monthJama = 0;
    for (const c of customers) {
      for (const e of c.entries || []) {
        if (e.createdAt >= monthStart) {
          if (e.type === 'udhaar') monthUdhaar += e.amount;
          else monthJama += e.amount;
        }
      }
    }
    const monthBillsTotal = bills
      .filter((b) => b.createdAt >= monthStart)
      .reduce((acc, b) => acc + (Number(b.totalInr) || 0), 0);
    return {
      monthLabel: now.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }),
      monthUdhaar,
      monthJama,
      netBakaya: totalUdhaarDue,
      monthBillsTotal,
    };
  }, [customers, bills, totalUdhaarDue]);

  const updateCustomerDueDate = (custId: string, dueDate: string) => {
    setCustomers((prev) => {
      const next = prev.map((c) => (c.id === custId ? { ...c, dueDate: dueDate || undefined } : c));
      safeWriteCustomers(next);
      return next;
    });
  };

  const billSubtotal = useMemo(
    () => items.reduce((sum, it) => sum + it.qty * it.rate, 0),
    [items]
  );
  const billTotal = Math.round(billSubtotal * (1 + gstPercent / 100) * 100) / 100;

  const upsertKhataTransaction = (
    rawName: string,
    type: 'udhaar' | 'jama',
    amount: number,
    note: string
  ) => {
    const cleanName = rawName.trim().replace(/\b\w/g, (c) => c.toUpperCase());
    if (!cleanName || amount <= 0) return;

    setCustomers((prev) => {
      const existingIdx = prev.findIndex(
        (c) =>
          c.name.toLowerCase() === cleanName.toLowerCase() ||
          c.name.toLowerCase().includes(cleanName.toLowerCase())
      );

      let nextList: KhataCustomer[];
      const entry: KhataEntry = {
        id: `kh-${Date.now()}`,
        type,
        amount,
        note,
        createdAt: Date.now(),
      };

      if (existingIdx >= 0) {
        const cur = prev[existingIdx];
        const nextBal =
          type === 'udhaar' ? cur.balanceDue + amount : cur.balanceDue - amount;
        const updated: KhataCustomer = {
          ...cur,
          balanceDue: nextBal,
          updatedAt: Date.now(),
          entries: [entry, ...cur.entries].slice(0, 25),
        };
        nextList = [updated, ...prev.filter((_, i) => i !== existingIdx)];
      } else {
        const fresh: KhataCustomer = {
          id: `cust-${Date.now()}`,
          name: cleanName,
          balanceDue: type === 'udhaar' ? amount : -amount,
          updatedAt: Date.now(),
          entries: [entry],
        };
        nextList = [fresh, ...prev];
      }
      safeWriteCustomers(nextList);
      return nextList;
    });
  };

  const applyCommandString = (inputText: string) => {
    const raw = inputText.trim();
    if (!raw) return;

    const amountMatch = raw.match(/(\d+(?:\.\d+)?)/);
    const amount = amountMatch ? Number(amountMatch[1]) : 0;

    if (/bill|invoice|receipt/i.test(raw)) {
      const parsedItems: BillItem[] = [];
      const itemRegex = /(\d+)\s*(?:kg|kilo|l|ltr|pcs|pack|packet)?\s+([a-zA-Z]+)\s+(\d+)/gi;
      let m: RegExpExecArray | null;
      while ((m = itemRegex.exec(raw)) !== null) {
        parsedItems.push({
          id: `bi-${Date.now()}-${parsedItems.length}`,
          name: m[2].replace(/\b\w/g, (c) => c.toUpperCase()),
          qty: Number(m[1]) || 1,
          rate: Number(m[3]) || 0,
        });
      }
      if (parsedItems.length > 0) {
        setItems(parsedItems);
        setTab('billing');
        setCmdFeedback(`Bill ready with ${parsedItems.length} item(s).`);
        setQuickCmd('');
        return;
      }
    }

    const isJama = /jama|mila|paid|diya|received|vaapas|wapas/i.test(raw);
    const type: 'udhaar' | 'jama' = isJama ? 'jama' : 'udhaar';
    const nameMatch =
      raw.match(/^([A-Za-z][A-Za-z ]{1,24}?)\s+(?:ka|ki|ke|ne|ko)\b/i) ||
      raw.match(/(?:for|from)\s+([A-Za-z][A-Za-z ]{1,24})/i);
    const custName = nameMatch?.[1]?.trim() || raw.split(/\s+/)[0] || 'Customer';

    if (amount > 0) {
      upsertKhataTransaction(custName, type, amount, raw);
      setCmdFeedback(
        `${custName} ke khate mein ₹${amount.toLocaleString('en-IN')} ${
          type === 'udhaar' ? 'Udhaar (Due)' : 'Jama (Received)'
        } darj ho gaya.`
      );
      setQuickCmd('');
    } else {
      setCmdFeedback('Amount likhein ya bolein — jaise: "Ramesh ka 450 udhaar" ya "Ramesh ne 200 jama kiye".');
    }
  };

  const handleQuickCommand = (e: React.FormEvent) => {
    e.preventDefault();
    applyCommandString(quickCmd);
  };

  const toggleVoiceMic = () => {
    if (isListeningVoice && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListeningVoice(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        maxAlternatives: number;
        onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        maxAlternatives: number;
        onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
    };

    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setCmdFeedback('Voice mic SpeechRecognition is browser mein available nahi hai — type karke enter dabayein.');
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = 'en-IN';
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      let latestTranscript = '';

      rec.onresult = (ev) => {
        let joined = '';
        for (let i = 0; i < ev.results.length; i++) {
          joined += ev.results[i][0]?.transcript || '';
        }
        latestTranscript = joined.trim();
        setQuickCmd(latestTranscript);
      };
      rec.onerror = () => {
        setIsListeningVoice(false);
        setCmdFeedback('Voice capture error — mic permission check karein.');
      };
      rec.onend = () => {
        setIsListeningVoice(false);
        if (latestTranscript) {
          applyCommandString(latestTranscript);
        }
      };

      recognitionRef.current = rec;
      setIsListeningVoice(true);
      setCmdFeedback('Listening... Bolein jaise "Ramesh ka 500 udhaar" ya "Suresh ne 200 jama kiye"');
      rec.start();
    } catch {
      setIsListeningVoice(false);
      setCmdFeedback('Could not start voice mic.');
    }
  };

  const handleAddCustomer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCustomerName.trim()) return;
    const fresh: KhataCustomer = {
      id: `cust-${Date.now()}`,
      name: newCustomerName.trim(),
      phone: newCustomerPhone.trim() || undefined,
      balanceDue: 0,
      entries: [],
      updatedAt: Date.now(),
    };
    const next = [fresh, ...customers];
    setCustomers(next);
    safeWriteCustomers(next);
    setNewCustomerName('');
    setNewCustomerPhone('');
  };

  const handleExportCsv = () => {
    const headers = ['Customer Name', 'Mobile', 'Balance Due (INR)', 'Entries', 'Last Updated'];
    const rows = customers.map((c) => [
      `"${c.name.replace(/"/g, '""')}"`,
      `"${c.phone || ''}"`,
      String(c.balanceDue),
      String(c.entries.length),
      `"${new Date(c.updatedAt).toLocaleString('en-IN')}"`,
    ]);
    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `india-khatabook-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    setCmdFeedback('Udhaar ledger CSV downloaded!');
  };

  const handleAutofillShopName = () => {
    try {
      const raw = localStorage.getItem(CITIZEN_PROFILE_KEY);
      if (!raw) {
        setCmdFeedback('Citizen Autofill profile empty hai — Daily Tools > Gov Forms me profile save karein.');
        return;
      }
      const parsed = JSON.parse(raw) as { fullName?: string; city?: string };
      const label = [parsed.fullName?.trim(), parsed.city?.trim()].filter(Boolean).join(' · ');
      if (label) {
        setShopName(`${parsed.fullName?.trim() || 'Apni'} Dukaan${parsed.city ? ` (${parsed.city})` : ''}`);
        setCmdFeedback('Shop name filled from your Citizen Profile.');
      } else {
        setCmdFeedback('Citizen profile me naam save nahi hai.');
      }
    } catch {
      setCmdFeedback('Could not read Citizen Profile.');
    }
  };

  const buildReminderText = (cust: KhataCustomer) =>
    `Namaste ${cust.name} ji, ${shopName} ki taraf se yaad dilana hai ki aapka ₹${Math.abs(
      cust.balanceDue
    ).toLocaleString('en-IN')} balance ${
      cust.balanceDue >= 0 ? 'baaki hai' : 'advance jama hai'
    }. Dhanyawad!`;

  const buildBillText = () => {
    const lines = items.map(
      (it, idx) =>
        `${idx + 1}. ${it.name} x ${it.qty} @ ₹${it.rate} = ₹${(it.qty * it.rate).toFixed(0)}`
    );
    return `${shopName} — Digital Bill
Customer: ${billCustomer}
Date: ${new Date().toLocaleDateString('en-IN')}
------------------------
${lines.join('\n')}
------------------------
Subtotal: ₹${billSubtotal.toFixed(2)}
${gstPercent > 0 ? `GST (${gstPercent}%): ₹${((billSubtotal * gstPercent) / 100).toFixed(2)}\n` : ''}Grand Total: ₹${billTotal.toFixed(2)}
Thank you for shopping with ${shopName}!`;
  };

  const handlePrintReceipt = () => {
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const rowsHtml = items
      .map(
        (it, i) => `
          <tr>
            <td style="padding:4px 0;">${i + 1}. ${escapeHtmlText(it.name)}</td>
            <td style="text-align:center;padding:4px 6px;">${it.qty}</td>
            <td style="text-align:right;padding:4px 6px;">₹${it.rate}</td>
            <td style="text-align:right;padding:4px 0;">₹${(it.qty * it.rate).toFixed(0)}</td>
          </tr>`
      )
      .join('');

    const html = `<!doctype html><html><head><title>Receipt</title></head>
      <body style="font-family:monospace;max-width:340px;margin:20px auto;color:#111;">
        <h2 style="margin:0 0 4px 0;text-align:center;">${escapeHtmlText(shopName)}</h2>
        <div style="font-size:12px;text-align:center;margin-bottom:10px;">
          Customer: ${escapeHtmlText(billCustomer)} · ${new Date().toLocaleDateString('en-IN')}
        </div>
        <hr style="border:none;border-top:1px dashed #333;" />
        <table style="width:100%;font-size:12px;border-collapse:collapse;">
          <thead>
            <tr><th align="left">Item</th><th>Qty</th><th align="right">Rate</th><th align="right">Amt</th></tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
        <hr style="border:none;border-top:1px dashed #333;" />
        <div style="font-size:12px;display:flex;justify-content:space-between;"><span>Subtotal</span><span>₹${billSubtotal.toFixed(2)}</span></div>
        ${gstPercent > 0 ? `<div style="font-size:12px;display:flex;justify-content:space-between;"><span>GST (${gstPercent}%)</span><span>₹${((billSubtotal * gstPercent) / 100).toFixed(2)}</span></div>` : ''}
        <div style="font-size:15px;font-weight:bold;display:flex;justify-content:space-between;margin-top:6px;">
          <span>Grand Total</span><span>₹${billTotal.toFixed(2)}</span>
        </div>
        <p style="font-size:11px;text-align:center;margin-top:14px;">Dhanyawad! Powered by INDIA Dukaan</p>
      </body></html>`;

    const doc = iframe.contentWindow?.document;
    if (doc) {
      doc.open();
      doc.write(html);
      doc.close();
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    }
    window.setTimeout(() => iframe.remove(), 3000);
  };

  const handleSaveBill = () => {
    if (items.length === 0) return;
    const fresh: SavedBill = {
      id: `bill-${Date.now()}`,
      customerName: billCustomer || 'Cash Customer',
      items,
      gstPercent,
      totalInr: billTotal,
      createdAt: Date.now(),
    };
    const next = [fresh, ...bills].slice(0, 30);
    setBills(next);
    safeWriteBills(next);
    setCmdFeedback(`Bill ₹${billTotal.toFixed(0)} saved locally.`);
  };

  const copyText = async (txt: string, id: string) => {
    try {
      await navigator.clipboard.writeText(txt);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // ignore
    }
  };

  const handleShareVasooliLink = async (cust: KhataCustomer) => {
    setSharingCustId(cust.id);
    try {
      const dueNote = cust.dueDate ? `\nDue Date: ${cust.dueDate}` : '';
      const msg = `${buildReminderText(cust)}${dueNote}`;
      const { shareUrl } = await createUniversalShareLink({
        kind: 'note',
        title: `Hisab Reminder · ${cust.name}`,
        description: `Polite payment reminder from ${shopName}`,
        payload: { text: msg },
      });
      await navigator.clipboard?.writeText(shareUrl).catch(() => {});
      setCopiedId(`link-${cust.id}`);
      setCmdFeedback(`${cust.name} ke liye reminder link copy ho gaya: ${shareUrl}`);
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      await copyText(buildReminderText(cust), `link-${cust.id}`);
    } finally {
      setSharingCustId(null);
    }
  };

  const handlePrintMonthlyHisab = () => {
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const rowsHtml = customers
      .map(
        (c) => `
          <tr>
            <td style="padding:6px 4px;border-bottom:1px solid #e5e7eb;">${escapeHtmlText(c.name)}</td>
            <td style="padding:6px 4px;border-bottom:1px solid #e5e7eb;">${escapeHtmlText(c.phone || '-')}</td>
            <td style="padding:6px 4px;border-bottom:1px solid #e5e7eb;">${escapeHtmlText(c.dueDate || '-')}</td>
            <td style="padding:6px 4px;border-bottom:1px solid #e5e7eb;text-align:right;">₹${c.balanceDue.toLocaleString('en-IN')}</td>
          </tr>`
      )
      .join('');

    const html = `<!doctype html><html><head><title>Monthly Hisab Report</title></head>
      <body style="font-family:system-ui,sans-serif;max-width:680px;margin:24px auto;color:#111;">
        <h2 style="margin:0 0 4px;">${escapeHtmlText(shopName)} — Monthly Hisab</h2>
        <p style="margin:0 0 16px;font-size:13px;color:#475569;">${escapeHtmlText(monthlyHisab.monthLabel)}</p>
        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:18px;font-size:12px;">
          <div style="padding:10px;border:1px solid #cbd5e1;border-radius:8px;"><div>Udhaar (Month)</div><strong>₹${monthlyHisab.monthUdhaar.toLocaleString('en-IN')}</strong></div>
          <div style="padding:10px;border:1px solid #cbd5e1;border-radius:8px;"><div>Jama (Month)</div><strong>₹${monthlyHisab.monthJama.toLocaleString('en-IN')}</strong></div>
          <div style="padding:10px;border:1px solid #cbd5e1;border-radius:8px;"><div>Net Bakaya</div><strong>₹${monthlyHisab.netBakaya.toLocaleString('en-IN')}</strong></div>
          <div style="padding:10px;border:1px solid #cbd5e1;border-radius:8px;"><div>Bills Total</div><strong>₹${monthlyHisab.monthBillsTotal.toLocaleString('en-IN')}</strong></div>
        </div>
        <table style="width:100%;font-size:12px;border-collapse:collapse;">
          <thead>
            <tr style="background:#f8fafc;">
              <th align="left" style="padding:6px 4px;">Customer</th>
              <th align="left" style="padding:6px 4px;">Mobile</th>
              <th align="left" style="padding:6px 4px;">Due Date</th>
              <th align="right" style="padding:6px 4px;">Balance</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </body></html>`;

    const doc = iframe.contentWindow?.document;
    if (doc) {
      doc.open();
      doc.write(html);
      doc.close();
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    }
    window.setTimeout(() => iframe.remove(), 3000);
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800/80 bg-white/90 dark:bg-[#0D1528]/82 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Store className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
                Apni Dukaan · Voice Khatabook &amp; Billing
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                100% offline local hisaab — Mic se bol kar ya likh kar Udhaar/Jama darj karein aur turant bill print karein.
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/35 px-3 py-1.5 text-xs">
            <span className="text-slate-600 dark:text-slate-300">Total Market Udhaar: </span>
            <strong className="text-amber-700 dark:text-amber-300 tabular-nums">
              ₹{totalUdhaarDue.toLocaleString('en-IN')}
            </strong>
          </div>
        </div>

        {/* Smart Voice + Natural Command Input */}
        <form onSubmit={handleQuickCommand} className="flex flex-col sm:flex-row gap-2">
          <div className="flex flex-1 gap-2">
            <input
              type="text"
              value={quickCmd}
              onChange={(e) => setQuickCmd(e.target.value)}
              placeholder='Try: "Ramesh ka 450 udhaar" ya "Ramesh ne 200 jama kiye"'
              className="flex-1 h-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 text-xs sm:text-sm text-slate-900 dark:text-white"
            />
            <button
              type="button"
              onClick={toggleVoiceMic}
              className={`h-11 w-11 rounded-xl border flex items-center justify-center shrink-0 transition-colors ${
                isListeningVoice
                  ? 'border-red-500 bg-red-600 text-white ring-2 ring-red-400/60'
                  : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
              title={isListeningVoice ? 'Stop Voice Entry' : 'Bolkar Entry Karein'}
              aria-label="Voice entry mic"
            >
              {isListeningVoice ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
          </div>
          <button
            type="submit"
            disabled={!quickCmd.trim()}
            className="h-11 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Quick Entry</span>
          </button>
        </form>

        {cmdFeedback && (
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
            {cmdFeedback}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setTab('khata')}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
                tab === 'khata'
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
              }`}
            >
              Udhaar / Jama Khata ({customers.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('vasooli')}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
                tab === 'vasooli'
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
              }`}
            >
              Vasooli &amp; Monthly Hisab ({vasooliQueue.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('billing')}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors inline-flex items-center gap-1.5 ${
                tab === 'billing'
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
              }`}
            >
              <Receipt className="w-3.5 h-3.5" />
              <span>Dukaan Bill Maker</span>
            </button>
          </div>

          {(tab === 'khata' || tab === 'vasooli') && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
          )}
        </div>

        {tab === 'vasooli' ? (
          <div className="space-y-4">
            {/* Monthly Hisab Summary */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950/80 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white">
                    Monthly Hisab Report · {monthlyHisab.monthLabel}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Is mahine ka udhaar, jama aur GST/kaccha billing saransh.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handlePrintMonthlyHisab}
                  className="h-9 px-3.5 rounded-xl bg-slate-900 dark:bg-blue-600 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print / Save PDF Report</span>
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs pt-2 border-t border-slate-200/80 dark:border-slate-800">
                <div>
                  <div className="text-slate-500 dark:text-slate-400">Month Udhaar</div>
                  <div className="text-sm font-bold text-red-600 dark:text-red-400 tabular-nums mt-0.5">
                    ₹{monthlyHisab.monthUdhaar.toLocaleString('en-IN')}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 dark:text-slate-400">Month Jama</div>
                  <div className="text-sm font-bold text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
                    ₹{monthlyHisab.monthJama.toLocaleString('en-IN')}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 dark:text-slate-400">Net Bakaya</div>
                  <div className="text-sm font-bold text-amber-600 dark:text-amber-400 tabular-nums mt-0.5">
                    ₹{monthlyHisab.netBakaya.toLocaleString('en-IN')}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500 dark:text-slate-400">Bills Total</div>
                  <div className="text-sm font-bold text-blue-600 dark:text-cyan-400 tabular-nums mt-0.5">
                    ₹{monthlyHisab.monthBillsTotal.toLocaleString('en-IN')}
                  </div>
                </div>
              </div>
            </div>

            {/* Vasooli Due Queue */}
            <div className="space-y-2.5">
              <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                Auto Vasooli Queue (Bakaya Customers)
              </div>
              {vasooliQueue.length === 0 ? (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-6 text-center text-xs text-slate-500">
                  Sabhi customers ka hisab clear hai — abhi kisi par udhaar baaki nahi hai!
                </div>
              ) : (
                vasooliQueue.map((cust) => {
                  const dueDays = cust.dueDate ? computeDaysUntilDate(cust.dueDate) : null;
                  const overdueLabel =
                    dueDays === null
                      ? 'No due date set'
                      : dueDays < 0
                      ? `Overdue ${Math.abs(dueDays)}d`
                      : dueDays === 0
                      ? 'Due Today'
                      : `Due in ${dueDays}d`;

                  return (
                    <div
                      key={`vas-${cust.id}`}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950/80 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-0.5">
                        <div className="text-sm font-bold text-slate-900 dark:text-white">
                          {cust.name} ·{' '}
                          <span className="text-red-600 dark:text-red-400 tabular-nums">
                            ₹{cust.balanceDue.toLocaleString('en-IN')}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {cust.phone || 'No mobile'} ·{' '}
                          <span
                            className={
                              dueDays !== null && dueDays <= 0
                                ? 'font-semibold text-rose-600 dark:text-rose-400'
                                : ''
                            }
                          >
                            {overdueLabel}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="date"
                          value={cust.dueDate || ''}
                          onChange={(e) => updateCustomerDueDate(cust.id, e.target.value)}
                          className="h-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs text-slate-900 dark:text-white"
                          title="Set Vasooli Due Date"
                        />
                        <button
                          type="button"
                          onClick={() => void handleShareVasooliLink(cust)}
                          disabled={sharingCustId === cust.id}
                          className="h-9 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                        >
                          {copiedId === `link-${cust.id}` ? (
                            <Check className="w-3.5 h-3.5" />
                          ) : (
                            <Send className="w-3.5 h-3.5" />
                          )}
                          <span>
                            {copiedId === `link-${cust.id}` ? 'Reminder Link Copied' : '1-Tap Reminder Link'}
                          </span>
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        ) : tab === 'khata' ? (
          <div className="space-y-4">
            <form onSubmit={handleAddCustomer} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                value={newCustomerName}
                onChange={(e) => setNewCustomerName(e.target.value)}
                placeholder="Naya customer naam..."
                className="h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-white"
              />
              <input
                type="text"
                value={newCustomerPhone}
                onChange={(e) => setNewCustomerPhone(e.target.value)}
                placeholder="Mobile number (optional)"
                className="h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                disabled={!newCustomerName.trim()}
                className="h-10 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Add Customer</span>
              </button>
            </form>

            <div className="space-y-2.5">
              {customers.map((cust) => (
                <div
                  key={cust.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950/80 p-3.5 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white">
                        {cust.name}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {cust.phone || 'No mobile saved'} · {cust.entries.length} entries
                      </div>
                    </div>

                    <div className="text-right">
                      <div
                        className={`text-sm font-bold tabular-nums ${
                          cust.balanceDue > 0
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        ₹{Math.abs(cust.balanceDue).toLocaleString('en-IN')}
                      </div>
                      <div className="text-[10px] font-semibold uppercase text-slate-500">
                        {cust.balanceDue >= 0 ? 'Lena Hai (Due)' : 'Jama Hai (Advance)'}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min={1}
                        value={customAmtMap[cust.id] ?? ''}
                        onChange={(e) =>
                          setCustomAmtMap((prev) => ({ ...prev, [cust.id]: e.target.value }))
                        }
                        placeholder="₹ Amount"
                        className="w-24 h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 text-[11px] text-slate-900 dark:text-white tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const amt = Number(customAmtMap[cust.id]) || 100;
                          upsertKhataTransaction(cust.name, 'udhaar', amt, `+₹${amt} Udhaar`);
                          setCustomAmtMap((prev) => ({ ...prev, [cust.id]: '' }));
                        }}
                        className="h-8 px-2.5 rounded-lg bg-red-600/12 text-red-700 dark:text-red-300 text-[11px] font-semibold hover:bg-red-600/20"
                      >
                        + Udhaar
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const amt = Number(customAmtMap[cust.id]) || 100;
                          upsertKhataTransaction(cust.name, 'jama', amt, `+₹${amt} Jama`);
                          setCustomAmtMap((prev) => ({ ...prev, [cust.id]: '' }));
                        }}
                        className="h-8 px-2.5 rounded-lg bg-emerald-600/12 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold hover:bg-emerald-600/20"
                      >
                        + Jama
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => void copyText(buildReminderText(cust), cust.id)}
                      className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium inline-flex items-center gap-1"
                    >
                      {copiedId === cust.id ? (
                        <Check className="w-3 h-3 text-emerald-500" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      <span>{copiedId === cust.id ? 'Reminder Copied' : 'Copy Reminder'}</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={shopName}
                  onChange={(e) => setShopName(e.target.value)}
                  placeholder="Shop / Business Name"
                  className="flex-1 h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  onClick={handleAutofillShopName}
                  className="h-10 px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-slate-800 shrink-0"
                  title="Autofill shop name from Citizen Profile"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                </button>
              </div>
              <input
                type="text"
                value={billCustomer}
                onChange={(e) => setBillCustomer(e.target.value)}
                placeholder="Customer Name"
                className="h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-white"
              />
              <select
                value={gstPercent}
                onChange={(e) => setGstPercent(Number(e.target.value))}
                className="h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-white"
              >
                <option value={0}>Kaccha Bill (0% GST)</option>
                <option value={5}>GST 5%</option>
                <option value={12}>GST 12%</option>
                <option value={18}>GST 18%</option>
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <input
                type="text"
                value={newItemName}
                onChange={(e) => setNewItemName(e.target.value)}
                placeholder="Item name (e.g. Chawal 2kg)"
                className="sm:col-span-2 h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-white"
              />
              <input
                type="number"
                value={newItemQty}
                onChange={(e) => setNewItemQty(e.target.value)}
                placeholder="Qty"
                className="h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-white"
              />
              <div className="flex gap-1.5">
                <input
                  type="number"
                  value={newItemRate}
                  onChange={(e) => setNewItemRate(e.target.value)}
                  placeholder="Rate ₹"
                  className="flex-1 h-10 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 text-xs text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newItemName.trim() || !Number(newItemRate)) return;
                    setItems((prev) => [
                      ...prev,
                      {
                        id: `bi-${Date.now()}`,
                        name: newItemName.trim(),
                        qty: Math.max(1, Number(newItemQty) || 1),
                        rate: Number(newItemRate) || 0,
                      },
                    ]);
                    setNewItemName('');
                    setNewItemQty('1');
                    setNewItemRate('');
                  }}
                  className="h-10 px-3 rounded-xl bg-blue-600 text-white text-xs font-semibold"
                  aria-label="Add item"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 space-y-2">
              {items.map((it) => (
                <div key={it.id} className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-slate-800 dark:text-slate-200">
                    {it.name} × {it.qty} @ ₹{it.rate}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="font-bold tabular-nums">₹{(it.qty * it.rate).toFixed(0)}</span>
                    <button
                      type="button"
                      onClick={() => setItems((prev) => prev.filter((x) => x.id !== it.id))}
                      className="text-slate-400 hover:text-red-500"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
              <div className="border-t border-slate-200 dark:border-slate-800 pt-2 flex items-center justify-between text-sm font-bold">
                <span>Grand Total</span>
                <span className="tabular-nums text-blue-600 dark:text-blue-400">
                  ₹{billTotal.toLocaleString('en-IN')}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleSaveBill}
                className="h-10 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
              >
                Save Bill Locally
              </button>
              <button
                type="button"
                onClick={handlePrintReceipt}
                className="h-10 px-4 rounded-xl bg-slate-900 dark:bg-blue-600 hover:opacity-90 text-white text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Receipt</span>
              </button>
              <button
                type="button"
                onClick={() => void copyText(buildBillText(), 'bill-copy')}
                className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{copiedId === 'bill-copy' ? 'Receipt Copied!' : 'Copy WhatsApp Receipt'}</span>
              </button>
            </div>

            {bills.length > 0 && (
              <div className="space-y-2 pt-3 border-t border-slate-200 dark:border-slate-800">
                <div className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Saved Bills History ({bills.length})
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {bills.map((b) => (
                    <div
                      key={b.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950/80 px-3 py-2.5 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 dark:text-white truncate">
                          {b.customerName}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {b.items.length} items · {new Date(b.createdAt).toLocaleDateString('en-IN')}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-bold text-blue-600 dark:text-blue-400 tabular-nums">
                          ₹{b.totalInr.toLocaleString('en-IN')}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setBillCustomer(b.customerName);
                            setItems(b.items);
                            setGstPercent(b.gstPercent);
                            setCmdFeedback(`Loaded bill for ${b.customerName}`);
                          }}
                          className="rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] font-medium hover:bg-white dark:hover:bg-slate-800"
                        >
                          Load
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const next = bills.filter((x) => x.id !== b.id);
                            setBills(next);
                            safeWriteBills(next);
                          }}
                          className="text-slate-400 hover:text-red-500 p-1"
                          aria-label="Delete saved bill"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
