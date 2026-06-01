"use client";

import Image from "next/image";
import { track } from "@vercel/analytics";
import {
  Banknote,
  Building2,
  Check,
  ChevronDown,
  Clock3,
  CreditCard,
  Download,
  Edit3,
  MessageCircle,
  PieChart,
  Plus,
  Send,
  Settings,
  Share2,
  Trash2,
  UserRound,
  UsersRound,
  WalletCards,
} from "lucide-react";
import type {
  ElementType,
  FormEvent,
  InputHTMLAttributes,
  ReactNode,
} from "react";
import { useEffect, useMemo, useState } from "react";

type PaymentStatus = "paid" | "pending";
type PaymentMethod = "cash" | "transfer";

type MatchConfig = {
  matchName: string;
  hourlyCost: number;
  hours: number;
  collectorName: string;
  bankName: string;
  accountNumber: string;
  accountPhone: string;
};

type Participant = {
  id: string;
  firstName: string;
  lastName: string;
  status: PaymentStatus;
  paymentMethod: PaymentMethod;
  amountPaid: number;
};

type PlayerForm = Omit<Participant, "id">;

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

const STORAGE_KEY = "fulbopay.v1";
const ANALYTICS_ID_KEY = "fulbopay.analytics.id";
const SUGGESTIONS_WHATSAPP_NUMBER = "595983647243";

const emptyConfig: MatchConfig = {
  matchName: "",
  hourlyCost: 0,
  hours: 1,
  collectorName: "",
  bankName: "",
  accountNumber: "",
  accountPhone: "",
};

const emptyPlayerForm: PlayerForm = {
  firstName: "",
  lastName: "",
  status: "pending",
  paymentMethod: "cash",
  amountPaid: 0,
};

const BANK_OPTIONS = [
  { name: "Itaú", shortName: "IT", badgeClass: "bg-orange-500 text-white" },
  { name: "Banco Familiar", shortName: "BF", badgeClass: "bg-sky-600 text-white" },
  { name: "Banco Continental", shortName: "BC", badgeClass: "bg-red-600 text-white" },
  { name: "Banco Atlas", shortName: "BA", badgeClass: "bg-blue-700 text-white" },
  { name: "Sudameris", shortName: "SU", badgeClass: "bg-emerald-700 text-white" },
  { name: "Ueno", shortName: "UE", badgeClass: "bg-lime-400 text-emerald-950" },
  { name: "Basa", shortName: "BS", badgeClass: "bg-indigo-700 text-white" },
  { name: "BNF", shortName: "BN", badgeClass: "bg-emerald-900 text-white" },
  { name: "Banco GNB", shortName: "GN", badgeClass: "bg-rose-700 text-white" },
  { name: "Otro", shortName: "OT", badgeClass: "bg-slate-700 text-white" },
] as const;

const whatsappEmoji = {
  ball: "\u26BD",
  money: "\uD83D\uDCB8",
  person: "\uD83D\uDC64",
  bank: "\uD83C\uDFE6",
  key: "\uD83D\uDD11",
  phone: "\uD83D\uDCF1",
  raisedHands: "\uD83D\uDE4C",
  beers: "\uD83C\uDF7B",
};

const moneyFormatter = new Intl.NumberFormat("es-PY", {
  style: "currency",
  currency: "PYG",
  maximumFractionDigits: 0,
});

function formatGs(value: number) {
  return moneyFormatter.format(Math.max(0, value)).replace("PYG", "Gs.");
}

function normalizeNumber(value: string) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
}

function normalizeGsInput(value: string) {
  const digits = value.replace(/\D/g, "");
  const parsed = Number(digits);

  return Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
}

function formatGsInput(value: number) {
  if (!value) return "";

  return new Intl.NumberFormat("es-PY", {
    maximumFractionDigits: 0,
  }).format(value);
}

function initials(player: Participant) {
  return `${player.firstName[0] ?? ""}${player.lastName[0] ?? ""}`.toUpperCase();
}

function fullName(player: Participant) {
  return `${player.firstName} ${player.lastName}`.trim();
}

function splitFullName(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const [firstName = "", ...lastNameParts] = parts;

  return {
    firstName,
    lastName: lastNameParts.join(" "),
  };
}

function plural(value: number, singular: string, pluralText: string) {
  return value === 1 ? singular : pluralText;
}

function isRunningStandalone() {
  if (typeof window === "undefined") return false;

  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    ("standalone" in navigator &&
      (navigator as Navigator & { standalone?: boolean }).standalone === true)
  );
}

function isIosBrowser() {
  if (typeof window === "undefined") return false;

  return /iphone|ipad|ipod/i.test(window.navigator.userAgent);
}

function getPwaPlatform() {
  if (typeof window === "undefined") return "unknown";
  if (isIosBrowser()) return "ios";
  if (/android/i.test(window.navigator.userAgent)) return "android";

  return "desktop";
}

function getAnonymousAnalyticsId() {
  if (typeof window === "undefined") return "server";

  const existing = window.localStorage.getItem(ANALYTICS_ID_KEY);

  if (existing) return existing;

  const id = crypto.randomUUID();
  window.localStorage.setItem(ANALYTICS_ID_KEY, id);

  return id;
}

function trackFulboEvent(
  type: string,
  properties?: Record<string, string | number | boolean>,
) {
  if (typeof window === "undefined") return;

  const payload = JSON.stringify({
    type,
    sessionId: getAnonymousAnalyticsId(),
    path: window.location.pathname,
    properties,
  });

  if (navigator.sendBeacon) {
    const sent = navigator.sendBeacon(
      "/api/events",
      new Blob([payload], { type: "application/json" }),
    );

    if (sent) return;
  }

  fetch("/api/events", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: payload,
    keepalive: true,
  }).catch(() => undefined);
}

function trackInteraction(
  eventName: string,
  properties?: Record<string, string | number | boolean>,
) {
  track(eventName, properties);
  trackFulboEvent(eventName, properties);
}

function trackOncePerSession(eventName: string, properties?: Record<string, string | number | boolean>) {
  if (typeof window === "undefined") return;

  const storageKey = `fulbopay.analytics.${eventName}`;

  if (window.sessionStorage.getItem(storageKey)) return;

  trackInteraction(eventName, properties);
  window.sessionStorage.setItem(storageKey, "1");
}

export default function Home() {
  const [hasHydrated, setHasHydrated] = useState(false);
  const [config, setConfig] = useState<MatchConfig>(emptyConfig);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [playerForm, setPlayerForm] = useState<PlayerForm>(emptyPlayerForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [shareWarning, setShareWarning] = useState<string | null>(null);
  const [setupWarning, setSetupWarning] = useState<string | null>(null);
  const [paymentMode, setPaymentMode] = useState(false);
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isStandaloneApp, setIsStandaloneApp] = useState(isRunningStandalone);
  const [showIosInstallHint, setShowIosInstallHint] = useState(
    () => isIosBrowser() && !isRunningStandalone(),
  );

  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    navigator.serviceWorker.register("/sw.js").catch(() => undefined);
  }, []);

  useEffect(() => {
    trackOncePerSession("app_open", {
      platform: getPwaPlatform(),
      standalone: isRunningStandalone(),
    });
  }, []);

  useEffect(() => {
    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
      setShowIosInstallHint(false);
    };

    const handleAppInstalled = () => {
      trackInteraction("pwa_install_success", {
        platform: getPwaPlatform(),
      });
      setInstallPrompt(null);
      setShowIosInstallHint(false);
      setIsStandaloneApp(true);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    window.addEventListener("appinstalled", handleAppInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  useEffect(() => {
    if (!isStandaloneApp) return;

    trackOncePerSession("pwa_standalone_open", {
      platform: getPwaPlatform(),
    });
  }, [isStandaloneApp]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const saved = window.localStorage.getItem(STORAGE_KEY);

      if (saved) {
        try {
          const parsed = JSON.parse(saved) as {
            config?: MatchConfig;
            participants?: Participant[];
            paymentMode?: boolean;
          };

          setConfig({ ...emptyConfig, ...parsed.config });
          setParticipants(parsed.participants ?? []);
          setPaymentMode(parsed.paymentMode ?? false);
        } catch {
          window.localStorage.removeItem(STORAGE_KEY);
        }
      }

      setHasHydrated(true);
    }, 0);

    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!hasHydrated) return;

    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ config, participants, paymentMode }),
    );
  }, [config, hasHydrated, participants, paymentMode]);

  const totals = useMemo(() => {
    const totalCourt = config.hourlyCost * config.hours;
    const totalCollected = participants.reduce(
      (sum, player) => sum + player.amountPaid,
      0,
    );
    const paidCount = participants.filter((player) => player.status === "paid")
      .length;
    const pendingCount = participants.length - paidCount;
    const pendingBalance = Math.max(0, totalCourt - totalCollected);
    const progress =
      totalCourt > 0 ? Math.min((totalCollected / totalCourt) * 100, 100) : 0;

    return {
      totalCourt,
      totalCollected,
      pendingBalance,
      surplus: Math.max(0, totalCollected - totalCourt),
      paidCount,
      pendingCount,
      progress,
      isOverCollected: totalCourt > 0 && totalCollected > totalCourt,
    };
  }, [config.hourlyCost, config.hours, participants]);

  const suggestedAmount =
    participants.length > 0 && totals.totalCourt > 0
      ? Math.ceil(totals.totalCourt / Math.max(participants.length, 1))
      : totals.pendingBalance;
  const missingSetupFields = useMemo(() => {
    const missing = [];

    if (!config.matchName.trim()) missing.push("nombre del partido");
    if (config.hourlyCost <= 0) missing.push("costo por hora");
    if (config.hours <= 0) missing.push("horas");
    if (!config.collectorName.trim()) missing.push("quién cobra");
    if (!config.accountNumber.trim()) missing.push("alias/cuenta");
    if (!config.accountPhone.trim()) missing.push("celular");
    if (!config.bankName.trim() || config.bankName === "Otro") {
      missing.push("banco o billetera");
    }

    return missing;
  }, [config]);
  const isConfigComplete = missingSetupFields.length === 0;
  const isMatchReady = paymentMode && isConfigComplete;
  const selectedKnownBank = BANK_OPTIONS.some(
    (bank) => bank.name !== "Otro" && bank.name === config.bankName,
  );
  const isCustomBank =
    config.bankName === "Otro" ||
    (config.bankName.trim() !== "" && !selectedKnownBank);
  const fulboPayShareUrl = `https://wa.me/?text=${encodeURIComponent(
    "Organizá el pago de la cancha con FulboPay: https://www.fulbopay.com",
  )}`;
  const suggestionUrl = `https://wa.me/${SUGGESTIONS_WHATSAPP_NUMBER}?text=${encodeURIComponent(
    "Hola, tengo una sugerencia para FulboPay:\n\n",
  )}`;
  const shouldShowInstallCta = !isStandaloneApp;

  function updateConfig<K extends keyof MatchConfig>(
    key: K,
    value: MatchConfig[K],
  ) {
    setConfig((current) => ({ ...current, [key]: value }));
    setSetupWarning(null);
  }

  function resetPlayerForm() {
    setPlayerForm(emptyPlayerForm);
    setEditingId(null);
  }

  function submitParticipant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const fullPlayerName = playerForm.firstName.trim();
    if (!fullPlayerName) return;

    const { firstName, lastName } = splitFullName(fullPlayerName);

    const payload: PlayerForm = {
      ...playerForm,
      firstName,
      lastName,
      amountPaid: Math.max(0, playerForm.amountPaid),
      status: playerForm.amountPaid > 0 ? playerForm.status : "pending",
    };

    if (editingId) {
      setParticipants((current) =>
        current.map((player) =>
          player.id === editingId ? { ...player, ...payload } : player,
        ),
      );
      trackInteraction("edit_payment", {
        amount: payload.amountPaid,
        paymentMethod: payload.paymentMethod,
      });
    } else {
      setParticipants((current) => [
        { id: crypto.randomUUID(), ...payload },
        ...current,
      ]);
      trackInteraction("register_payment", {
        amount: payload.amountPaid,
        paymentMethod: payload.paymentMethod,
        players: participants.length + 1,
        totalCourt: totals.totalCourt,
        totalCollected: totals.totalCollected + payload.amountPaid,
      });
    }

    resetPlayerForm();
  }

  function editParticipant(player: Participant) {
    setPlayerForm({
      firstName: fullName(player),
      lastName: "",
      status: player.status,
      paymentMethod: player.paymentMethod,
      amountPaid: player.amountPaid,
    });
    setEditingId(player.id);
  }

  function deleteParticipant(id: string) {
    const player = participants.find((current) => current.id === id);

    setParticipants((current) => current.filter((player) => player.id !== id));
    if (editingId === id) resetPlayerForm();

    trackInteraction("delete_payment", {
      amount: player?.amountPaid ?? 0,
      players: Math.max(0, participants.length - 1),
    });
  }

  function clearMatch() {
    const confirmed = window.confirm(
      "Esto va a borrar la configuración, participantes y pagos del partido.",
    );

    if (!confirmed) return;

    setConfig(emptyConfig);
    setParticipants([]);
    setPaymentMode(false);
    setSetupWarning(null);
    setShareWarning(null);
    resetPlayerForm();
    window.localStorage.removeItem(STORAGE_KEY);
    trackInteraction("clear_match", {
      players: participants.length,
      totalCourt: totals.totalCourt,
      totalCollected: totals.totalCollected,
    });
  }

  function shareTransferInfo() {
    const missingFields = [];

    if (totals.totalCourt <= 0) missingFields.push("total de la cancha");
    if (!config.collectorName.trim()) {
      missingFields.push("encargado de transferencias");
    }
    if (!config.accountNumber.trim() && !config.accountPhone.trim()) {
      missingFields.push("alias/cuenta o celular");
    }

    if (missingFields.length > 0) {
      setShareWarning(
        `Antes de compartir por WhatsApp, completá: ${missingFields.join(", ")}.`,
      );
      return;
    }

    setShareWarning(null);
    trackInteraction("share_transfer_info", {
      players: participants.length,
      paidPlayers: totals.paidCount,
      pendingPlayers: totals.pendingCount,
      totalCourt: totals.totalCourt,
      totalCollected: totals.totalCollected,
      pendingBalance: totals.pendingBalance,
      surplus: totals.surplus,
      hasTransferData: Boolean(
        config.collectorName.trim() &&
          (config.accountNumber.trim() || config.accountPhone.trim()),
      ),
    });

    const lines = [
      `${whatsappEmoji.ball} FulboPay — ${(config.matchName || "Partido").toUpperCase()}`,
      "",
      `${whatsappEmoji.money} Datos para transferir:`,
      "",
      `${whatsappEmoji.person} Titular: ${config.collectorName || "sin dato"}`,
      `${whatsappEmoji.bank} Banco: ${config.bankName || "sin dato"}`,
      `${whatsappEmoji.key} Cuenta/Alias: ${config.accountNumber || "sin dato"}`,
      `${whatsappEmoji.phone} Celular: ${config.accountPhone || "sin dato"}`,
      "",
      `Cuando transfieran envíen el comprobante ${whatsappEmoji.raisedHands}`,
      "",
      `${whatsappEmoji.beers} Menos vueltas. Más tercer tiempo. www.fulbopay.com`,
    ];

    const message = encodeURIComponent(lines.join("\n"));
    window.open(
      `https://api.whatsapp.com/send?text=${message}`,
      "_blank",
      "noopener,noreferrer",
    );
  }

  function finishMatchSetup() {
    if (missingSetupFields.length > 0) {
      setSetupWarning(
        `Para pasar a registrar pagos, completá: ${missingSetupFields.join(", ")}.`,
      );
      return;
    }

    setSetupWarning(null);
    setShareWarning(null);
    setPaymentMode(true);
    trackInteraction("match_setup_completed", {
      totalCourt: totals.totalCourt,
      players: participants.length,
      hasTransferData: true,
    });
    shareTransferInfo();
    window.setTimeout(() => {
      document
        .getElementById("registrar-pago")
        ?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 0);
  }

  async function installFulboPay() {
    trackInteraction("pwa_install_click", {
      hasPrompt: installPrompt !== null,
      platform: getPwaPlatform(),
    });

    if (!installPrompt) {
      setShareWarning(
        showIosInstallHint
          ? "En iPhone: tocá Compartir y luego Agregar a pantalla de inicio."
          : "Usá el menú del navegador para instalar FulboPay en este dispositivo.",
      );
      return;
    }

    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;

    if (choice.outcome === "accepted") {
      trackInteraction("pwa_install_prompt_accepted", {
        platform: getPwaPlatform(),
      });
      setInstallPrompt(null);
      setIsStandaloneApp(true);
    } else {
      trackInteraction("pwa_install_prompt_dismissed", {
        platform: getPwaPlatform(),
      });
    }
  }

  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top_left,rgba(190,242,100,0.18),transparent_34%),linear-gradient(180deg,#ffffff_0%,#f8fafc_45%,#ffffff_100%)] text-slate-950">
      <div className="mx-auto flex min-h-screen w-full max-w-[430px] flex-col px-4 pb-28 pt-4">
        <header className="mb-5 flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-[30px] font-black leading-none tracking-tight text-emerald-950 min-[360px]:text-[34px]">
                Fulbo<span className="text-[#6fca05]">Pay</span>
              </h1>
              <LogoFootball />
            </div>
            <p className="mt-1 text-base font-semibold text-slate-500">
              Pagá la cancha sin vueltas.
            </p>
          </div>

          <div className="flex shrink-0 gap-2 min-[360px]:gap-3">
            <TopIcon
              label="Compartir FulboPay"
              href={fulboPayShareUrl}
              onClick={() =>
                trackInteraction("share_fulbopay", {
                  platform: getPwaPlatform(),
                })
              }
            >
              <Share2 size={22} aria-hidden="true" />
            </TopIcon>
            <TopIcon
              label="Enviar sugerencia"
              href={suggestionUrl}
              onClick={() =>
                trackInteraction("suggestion_click", {
                  platform: getPwaPlatform(),
                })
              }
            >
              <MessageCircle size={23} aria-hidden="true" />
            </TopIcon>
          </div>
        </header>

        {shouldShowInstallCta ? (
          <section className="mb-5 rounded-[18px] border border-lime-200 bg-white/95 p-3 shadow-[0_10px_26px_rgba(15,23,42,0.08)]">
            <button
              type="button"
              onClick={installFulboPay}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-900 to-[#58c500] px-4 py-3 text-sm font-black text-white shadow-[0_10px_22px_rgba(22,101,52,0.20)] transition active:scale-[0.98]"
            >
              <Download size={18} aria-hidden="true" />
              Instalar FulboPay
            </button>
            {!installPrompt ? (
              <p className="mt-2 text-center text-xs font-bold leading-snug text-slate-500">
                {showIosInstallHint
                  ? "En iPhone: Compartir y luego Agregar a pantalla de inicio."
                  : "Si no aparece el instalador, usá el menú del navegador."}
              </p>
            ) : null}
          </section>
        ) : null}

        {shareWarning ? (
          <section
            className="mb-5 rounded-[18px] border border-orange-200 bg-orange-50 px-4 py-3 text-sm font-bold leading-snug text-orange-700 shadow-[0_8px_20px_rgba(251,146,60,0.12)]"
            role="alert"
          >
            {shareWarning}
          </section>
        ) : null}

        <section id="resumen" className="mb-6">
          <div className="rounded-[18px] border border-lime-200/80 bg-white/95 p-3 shadow-[0_14px_34px_rgba(15,23,42,0.10)] backdrop-blur">
            <div className="grid grid-cols-3 gap-2">
              <SummaryColumn
                label="Total cancha"
                value={formatGs(totals.totalCourt)}
                icon={UsersRound}
                note={`${participants.length} ${plural(participants.length, "jugador", "jugadores")}`}
                tone="neutral"
              />
              <SummaryColumn
                label="Recaudado"
                value={formatGs(totals.totalCollected)}
                icon={UserRound}
                note={`${totals.paidCount} ${plural(totals.paidCount, "pagó", "pagaron")}`}
                tone="paid"
              />
              <SummaryColumn
                label="Pendiente"
                value={formatGs(totals.pendingBalance)}
                icon={UserRound}
                note={`${totals.pendingCount} ${plural(totals.pendingCount, "pendiente", "pendientes")}`}
                tone="pending"
              />
            </div>

            <div className="mt-4 rounded-2xl bg-slate-100 px-3 py-3">
              <div className="h-2.5 overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#49a900] to-[#7bd307] transition-all duration-500 ease-out"
                  style={{ width: `${totals.progress}%` }}
                />
              </div>
              <p className="mt-2 text-center text-sm font-black leading-none text-[#57b400]">
                {Math.round(totals.progress)}% recaudado
              </p>
            </div>

          </div>
        </section>

        <section className="flex flex-col gap-5">
          <div className={isMatchReady ? "order-3" : "order-1"}>
          <Panel
            id="ajustes"
            title="Datos del partido"
            icon={Settings}
          >
            <InputField
              label="Nombre del partido"
              value={config.matchName}
              placeholder="Fútbol de los viernes"
              icon={PieChart}
              onChange={(value) => updateConfig("matchName", value)}
            />

            <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
              <InputField
                label="Costo por hora"
                type="text"
                inputMode="numeric"
                value={formatGsInput(config.hourlyCost)}
                placeholder="100000"
                prefix="Gs."
                onChange={(value) =>
                  updateConfig("hourlyCost", normalizeGsInput(value))
                }
              />
              <InputField
                label="Horas"
                type="number"
                min={0}
                step="0.5"
                value={config.hours || ""}
                placeholder="3"
                icon={Clock3}
                onChange={(value) =>
                  updateConfig("hours", normalizeNumber(value))
                }
              />
            </div>

            <InputField
              label="Total de la cancha"
              value={formatGs(totals.totalCourt)}
              icon={Banknote}
              readOnly
            />

            <InputField
              label="Encargado de transferencias"
              value={config.collectorName}
              placeholder="Carlos Benítez"
              icon={UserRound}
              onChange={(value) => updateConfig("collectorName", value)}
            />

            <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
              <InputField
                label="Alias / Cuenta"
                value={config.accountNumber}
                placeholder="CI, RUC, Celular"
                icon={Building2}
                onChange={(value) => updateConfig("accountNumber", value)}
              />
              <InputField
                label="Celular"
                value={config.accountPhone}
                placeholder="0981123456"
                icon={CreditCard}
                inputMode="numeric"
                pattern="[0-9]*"
                onChange={(value) =>
                  updateConfig("accountPhone", value.replace(/\D/g, ""))
                }
              />
            </div>

            <BankSelect
              value={config.bankName}
              onChange={(value) => updateConfig("bankName", value)}
            />

            {isCustomBank ? (
              <InputField
                label="Nombre del banco o billetera"
                value={config.bankName === "Otro" ? "" : config.bankName}
                placeholder="Escribí el nombre"
                icon={WalletCards}
                onChange={(value) => updateConfig("bankName", value)}
              />
            ) : null}

            {setupWarning ? (
              <div
                className="rounded-xl border border-orange-200 bg-orange-50 px-3 py-2 text-xs font-bold leading-snug text-orange-700"
                role="alert"
              >
                {setupWarning}
              </div>
            ) : null}

            <button
              type="button"
              onClick={finishMatchSetup}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-900 to-[#58c500] text-sm font-black text-white shadow-[0_12px_24px_rgba(22,101,52,0.22)] transition active:scale-[0.98]"
            >
              <Send size={18} aria-hidden="true" />
              {isMatchReady ? "Compartir datos otra vez" : "Compartir por WhatsApp"}
            </button>
          </Panel>
          </div>

          <div id="registrar-pago" className={isMatchReady ? "order-1" : "order-2"}>
          <Panel title={editingId ? "Editar pago" : "Registrar pago"} icon={UserRound}>
            <form onSubmit={submitParticipant} className="space-y-3">
              <InputField
                label="Nombre y apellido"
                value={playerForm.firstName}
                placeholder="Ej. Juan Ramírez"
                onChange={(value) =>
                  setPlayerForm((current) => ({
                    ...current,
                    firstName: value,
                    lastName: "",
                  }))
                }
                required
              />

              <InputField
                label="Monto (Gs.)"
                type="text"
                inputMode="numeric"
                value={formatGsInput(playerForm.amountPaid)}
                placeholder={suggestedAmount ? String(suggestedAmount) : "0"}
                onChange={(value) => {
                  const amountPaid = normalizeGsInput(value);
                  setPlayerForm((current) => ({
                    ...current,
                    amountPaid,
                    status: amountPaid > 0 ? "paid" : "pending",
                  }));
                }}
              />

              <SegmentedControl
                value={playerForm.paymentMethod}
                options={[
                  { value: "cash", label: "Efectivo", icon: Banknote },
                  { value: "transfer", label: "Transferencia", icon: CreditCard },
                ]}
                onChange={(value) =>
                  setPlayerForm((current) => ({
                    ...current,
                    paymentMethod: value,
                  }))
                }
              />

              {totals.totalCourt > 0 ? (
                <PaymentStatusNotice
                  isOverCollected={totals.isOverCollected}
                  pendingBalance={totals.pendingBalance}
                  surplus={totals.surplus}
                />
              ) : null}

              <button
                type="submit"
                className="flex h-13 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#b6f000] to-[#cbff00] text-sm font-black text-emerald-950 shadow-[0_12px_24px_rgba(98,190,0,0.24)] transition active:scale-[0.98]"
              >
                <Plus size={18} aria-hidden="true" />
                {editingId ? "Guardar cambios" : "Registrar pago"}
              </button>

              {editingId ? (
                <button
                  type="button"
                  onClick={resetPlayerForm}
                  className="h-11 w-full rounded-xl bg-slate-100 text-sm font-black text-slate-600"
                >
                  Cancelar edición
                </button>
              ) : null}
            </form>
          </Panel>
          </div>

          <section id="participantes" className={isMatchReady ? "order-2" : "order-3"}>
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-black uppercase text-emerald-800">
                  Participantes ({participants.length})
                </h2>
                <p className="text-sm font-semibold text-slate-500">
                  Total:{" "}
                  <span className="font-black text-emerald-800">
                    {formatGs(totals.totalCollected)}
                  </span>
                </p>
              </div>
              <div className="flex shrink-0 gap-2">
                <button
                  type="button"
                  onClick={clearMatch}
                  className="flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-xs font-black text-slate-700 shadow-sm"
                >
                  <Trash2 size={15} aria-hidden="true" />
                  Limpiar
                </button>
              </div>
            </div>

            <div className="grid gap-3">
              {participants.map((player) => (
                <ParticipantCard
                  key={player.id}
                  player={player}
                  onEdit={() => editParticipant(player)}
                  onDelete={() => deleteParticipant(player.id)}
                />
              ))}
            </div>
          </section>
        </section>

        <footer className="mt-8 border-t border-slate-200 pt-5 text-center text-xs font-semibold leading-relaxed text-slate-500">
          <p>FulboPay todos los derechos reservados.</p>
          <p>
            Desarrollado por{" "}
            <a
              href="https://www.factaconsultoria.com"
              target="_blank"
              rel="noopener noreferrer"
              className="font-black text-emerald-800 underline-offset-4 hover:underline"
            >
              Facta Consultoría
            </a>
            .
          </p>
        </footer>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-[430px] border-t border-slate-200 bg-white/95 px-8 pb-5 pt-2 shadow-[0_-12px_30px_rgba(15,23,42,0.10)] backdrop-blur">
        <div className="grid grid-cols-3 text-center text-xs font-black">
          <BottomLink href="#resumen" label="Resumen" icon={PieChart} active />
          <BottomLink href="#participantes" label="Participantes" icon={UsersRound} />
          <BottomLink href="#ajustes" label="Ajustes" icon={Settings} />
        </div>
      </nav>
    </main>
  );
}

function TopIcon({
  label,
  href,
  onClick,
  children,
}: {
  label: string;
  href: string;
  onClick?: () => void;
  children: ReactNode;
}) {
  return (
    <a
      aria-label={label}
      title={label}
      href={href}
      onClick={onClick}
      target="_blank"
      rel="noopener noreferrer"
      className="grid size-10 place-items-center rounded-xl border border-emerald-100 bg-white text-emerald-950 shadow-[0_8px_20px_rgba(15,23,42,0.12)] transition hover:border-lime-300 hover:bg-lime-50 active:scale-[0.96] min-[360px]:size-12"
    >
      {children}
    </a>
  );
}

function LogoFootball() {
  return (
    <span className="grid size-7 shrink-0 place-items-center min-[360px]:size-8">
      <Image
        src="/fulbopay-football.png"
        alt=""
        width={32}
        height={32}
        aria-hidden="true"
        className="size-7 object-contain min-[360px]:size-8"
        priority
      />
    </span>
  );
}

function SummaryColumn({
  label,
  value,
  note,
  icon: Icon,
  tone,
}: {
  label: string;
  value: string;
  note: string;
  icon: ElementType;
  tone: "neutral" | "paid" | "pending";
}) {
  const tones = {
    neutral: {
      card: "border-lime-100 bg-lime-50/70",
      icon: "bg-lime-100 text-[#51a900]",
    },
    paid: {
      card: "border-emerald-100 bg-emerald-50/80",
      icon: "bg-emerald-100 text-emerald-700",
    },
    pending: {
      card: "border-orange-100 bg-orange-50/80",
      icon: "bg-orange-100 text-orange-600",
    },
  };

  return (
    <div className={`min-w-0 rounded-xl border p-2 ${tones[tone].card}`}>
      <p className="truncate text-[9px] font-black uppercase tracking-[0.02em] text-slate-500">
        {label}
      </p>
      <p
        className={`mt-2 whitespace-nowrap text-[clamp(12px,3.45vw,15px)] font-black leading-tight tracking-[-0.02em] ${
          tone === "paid"
            ? "text-emerald-800"
            : tone === "pending"
              ? "text-orange-600"
              : "text-slate-950"
        }`}
      >
        {value}
      </p>
      <div className="mt-3 flex items-center gap-1">
        <span className={`grid size-5 shrink-0 place-items-center rounded-full ${tones[tone].icon}`}>
          <Icon size={12} strokeWidth={2.6} aria-hidden="true" />
        </span>
        <span className="min-w-0 truncate text-[9px] font-semibold text-slate-600">
          {note}
        </span>
      </div>
    </div>
  );
}

function Panel({
  id,
  title,
  icon: Icon,
  children,
}: {
  id?: string;
  title: string;
  icon: ElementType;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      className="rounded-[18px] border border-slate-200 bg-gradient-to-b from-white to-slate-50/70 p-4 shadow-[0_10px_26px_rgba(15,23,42,0.08)]"
    >
      <div className="mb-4 flex items-center">
        <div className="flex items-center gap-3">
          <Icon size={23} className="text-emerald-800" aria-hidden="true" />
          <h2 className="text-base font-black uppercase text-emerald-800">
            {title}
          </h2>
        </div>
      </div>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

function InputField({
  label,
  value,
  onChange,
  className = "",
  icon: Icon,
  prefix,
  ...inputProps
}: {
  label: string;
  value: string | number;
  onChange?: (value: string) => void;
  className?: string;
  icon?: ElementType;
  prefix?: string;
} & Omit<InputHTMLAttributes<HTMLInputElement>, "onChange" | "value">) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1.5 block text-xs font-bold text-slate-600">
        {label}
      </span>
      <span className="flex h-12 items-center rounded-lg border border-slate-200 bg-white px-3 text-[15px] font-semibold shadow-[inset_0_1px_0_rgba(15,23,42,0.03)] focus-within:border-emerald-600 focus-within:ring-4 focus-within:ring-emerald-100">
        {Icon ? (
          <Icon size={18} className="mr-2 shrink-0 text-slate-800" aria-hidden="true" />
        ) : null}
        {prefix ? (
          <span className="mr-2 border-r border-slate-200 pr-2 font-black text-slate-900">
            {prefix}
          </span>
        ) : null}
        <input
          {...inputProps}
          value={value}
          onChange={(event) => onChange?.(event.target.value)}
          className="min-w-0 flex-1 bg-transparent text-slate-950 outline-none placeholder:text-slate-400 disabled:text-emerald-700"
        />
      </span>
    </label>
  );
}

function BankSelect({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const selectedBank = BANK_OPTIONS.find((bank) => bank.name === value);
  const visibleBank =
    selectedBank ??
    (value
      ? {
          name: value,
          shortName: "OT",
          badgeClass: "bg-slate-700 text-white",
        }
      : null);

  return (
    <div className="relative">
      <span className="mb-1.5 block text-xs font-bold text-slate-600">
        Banco o billetera
      </span>
      <button
        type="button"
        onClick={() => setIsOpen((current) => !current)}
        className="flex h-12 w-full items-center rounded-lg border border-slate-200 bg-white px-3 text-left text-[15px] font-semibold shadow-[inset_0_1px_0_rgba(15,23,42,0.03)] transition focus:border-emerald-600 focus:outline-none focus:ring-4 focus:ring-emerald-100"
      >
        {visibleBank ? (
          <span
            className={`mr-2 grid size-7 shrink-0 place-items-center rounded-full text-[10px] font-black ${visibleBank.badgeClass}`}
          >
            {visibleBank.shortName}
          </span>
        ) : (
          <WalletCards
            size={18}
            className="mr-2 shrink-0 text-slate-800"
            aria-hidden="true"
          />
        )}
        <span
          className={`min-w-0 flex-1 truncate ${
            visibleBank ? "text-slate-950" : "text-slate-400"
          }`}
        >
          {visibleBank?.name ?? "Elegí banco o billetera"}
        </span>
        <ChevronDown
          size={18}
          className={`ml-2 shrink-0 text-slate-500 transition ${
            isOpen ? "rotate-180" : ""
          }`}
          aria-hidden="true"
        />
      </button>

      {isOpen ? (
        <div className="absolute left-0 right-0 top-full z-30 mt-2 max-h-64 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-[0_18px_36px_rgba(15,23,42,0.18)]">
          {BANK_OPTIONS.map((bank) => (
            <button
              key={bank.name}
              type="button"
              onClick={() => {
                onChange(bank.name);
                setIsOpen(false);
              }}
              className="flex h-11 w-full items-center rounded-lg px-2 text-left text-sm font-bold text-slate-800 transition hover:bg-lime-50 active:scale-[0.99]"
            >
              <span
                className={`mr-2 grid size-7 shrink-0 place-items-center rounded-full text-[10px] font-black ${bank.badgeClass}`}
              >
                {bank.shortName}
              </span>
              <span className="min-w-0 flex-1 truncate">{bank.name}</span>
              {value === bank.name ? (
                <Check
                  size={16}
                  className="ml-2 shrink-0 text-emerald-700"
                  aria-hidden="true"
                />
              ) : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function SegmentedControl<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string; icon: ElementType }[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="grid grid-cols-2 overflow-hidden rounded-lg border border-slate-200">
      {options.map((option) => {
        const Icon = option.icon;
        const selected = option.value === value;
        const selectedClass =
          option.value === "transfer"
            ? "bg-gradient-to-r from-cyan-500 to-emerald-500 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.25)]"
            : "bg-gradient-to-r from-emerald-950 to-emerald-800 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.18)]";

        return (
          <button
            key={option.value}
            type="button"
            onClick={() => onChange(option.value)}
            className={`flex h-11 items-center justify-center gap-2 text-sm font-black transition active:scale-[0.98] ${
              selected ? selectedClass : "bg-white text-slate-800"
            }`}
          >
            <Icon size={16} aria-hidden="true" />
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

function PaymentStatusNotice({
  isOverCollected,
  pendingBalance,
  surplus,
}: {
  isOverCollected: boolean;
  pendingBalance: number;
  surplus: number;
}) {
  if (isOverCollected) {
    return (
      <div className="rounded-xl border border-lime-300 bg-gradient-to-r from-lime-50 to-emerald-50 px-3 py-3 text-center text-sm font-black text-emerald-800 shadow-[0_8px_18px_rgba(132,204,22,0.14)]">
        🍻 Sobraron {formatGs(surplus)} para el 3er tiempo
      </div>
    );
  }

  if (pendingBalance <= 0) {
    return (
      <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-3 text-center text-sm font-black text-emerald-800 shadow-[0_8px_18px_rgba(16,185,129,0.12)]">
        ✅ Cancha cubierta
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-orange-200 bg-orange-50 px-3 py-3 text-center text-sm font-black text-orange-700 shadow-[0_8px_18px_rgba(251,146,60,0.12)]">
      ⚠️ Falta {formatGs(pendingBalance)} para completar la cancha
    </div>
  );
}

function ParticipantCard({
  player,
  onEdit,
  onDelete,
}: {
  player: Participant;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const isPaid = player.status === "paid";

  return (
    <article
      className={`rounded-[14px] border p-3 shadow-[0_8px_20px_rgba(15,23,42,0.07)] transition duration-200 active:scale-[0.995] ${
        isPaid
          ? "border-lime-300 bg-gradient-to-br from-white to-lime-50"
          : "border-orange-200 bg-gradient-to-br from-white to-orange-50"
      }`}
    >
      <div className="grid grid-cols-[58px_1fr_auto] items-center gap-3">
        <div
          className={`relative grid size-14 place-items-center rounded-full text-lg font-black text-white ${
            isPaid
              ? "bg-gradient-to-br from-emerald-950 via-emerald-800 to-[#54b600] shadow-[0_10px_22px_rgba(22,101,52,0.22)]"
              : "bg-gradient-to-br from-orange-400 via-orange-500 to-red-600 shadow-[0_10px_22px_rgba(234,88,12,0.22)]"
          }`}
        >
          {initials(player)}
          {isPaid ? (
            <span className="absolute -bottom-0.5 -right-0.5 grid size-5 place-items-center rounded-full border-2 border-white bg-[#69c31e]">
              <Check size={12} strokeWidth={3} aria-hidden="true" />
            </span>
          ) : null}
        </div>

        <div className="min-w-0">
          <p className="truncate text-base font-black text-slate-950">
            {fullName(player)}
          </p>
          <span
            className={`mt-1 inline-flex rounded-md px-2 py-1 text-xs font-black ${
              isPaid
              ? "bg-lime-100 text-emerald-800 ring-1 ring-lime-200"
                : "bg-orange-100 text-orange-600 ring-1 ring-orange-200"
            }`}
          >
            {isPaid ? "Pagado" : "Pendiente"}
          </span>
        </div>

        <div className="text-right">
          <p
            className={`text-sm font-black ${
              isPaid ? "text-emerald-800" : "text-orange-600"
            }`}
          >
            {formatGs(player.amountPaid)}
          </p>
          <p className="mt-1 text-xs font-semibold text-slate-500">
            {player.paymentMethod === "cash" ? "Efectivo" : "Transferencia"}
          </p>
        </div>
      </div>

      <div className="mt-3 flex justify-end gap-2">
        <IconButton label="Editar" onClick={onEdit}>
          <Edit3 size={17} aria-hidden="true" />
        </IconButton>
        <IconButton label="Eliminar" onClick={onDelete}>
          <Trash2 size={17} aria-hidden="true" />
        </IconButton>
      </div>
    </article>
  );
}

function IconButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="grid size-10 place-items-center rounded-lg border border-slate-200 bg-white text-slate-950 shadow-sm transition hover:border-emerald-200 hover:bg-emerald-50 active:scale-[0.95]"
    >
      {children}
    </button>
  );
}

function BottomLink({
  href,
  label,
  icon: Icon,
  active = false,
}: {
  href: string;
  label: string;
  icon: ElementType;
  active?: boolean;
}) {
  return (
    <a
      href={href}
      className={`flex flex-col items-center gap-1 ${
        active ? "text-emerald-800" : "text-slate-500"
      }`}
    >
      <Icon size={24} strokeWidth={2.2} aria-hidden="true" />
      <span>{label}</span>
    </a>
  );
}
