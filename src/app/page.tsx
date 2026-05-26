"use client";

import Image from "next/image";
import {
  Banknote,
  Building2,
  Check,
  ChevronUp,
  Clock3,
  CreditCard,
  Edit3,
  Menu,
  PieChart,
  Plus,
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

const STORAGE_KEY = "fulbopay.v1";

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

function initials(player: Participant) {
  return `${player.firstName[0] ?? ""}${player.lastName[0] ?? ""}`.toUpperCase();
}

function plural(value: number, singular: string, pluralText: string) {
  return value === 1 ? singular : pluralText;
}

export default function Home() {
  const [hasHydrated, setHasHydrated] = useState(false);
  const [config, setConfig] = useState<MatchConfig>(emptyConfig);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [playerForm, setPlayerForm] = useState<PlayerForm>(emptyPlayerForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showActionsMenu, setShowActionsMenu] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const saved = window.localStorage.getItem(STORAGE_KEY);

      if (saved) {
        try {
          const parsed = JSON.parse(saved) as {
            config?: MatchConfig;
            participants?: Participant[];
          };

          setConfig({ ...emptyConfig, ...parsed.config });
          setParticipants(parsed.participants ?? []);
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
      JSON.stringify({ config, participants }),
    );
  }, [config, hasHydrated, participants]);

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

  function updateConfig<K extends keyof MatchConfig>(
    key: K,
    value: MatchConfig[K],
  ) {
    setConfig((current) => ({ ...current, [key]: value }));
  }

  function resetPlayerForm() {
    setPlayerForm(emptyPlayerForm);
    setEditingId(null);
  }

  function submitParticipant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const firstName = playerForm.firstName.trim();
    const lastName = playerForm.lastName.trim();
    if (!firstName || !lastName) return;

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
    } else {
      setParticipants((current) => [
        { id: crypto.randomUUID(), ...payload },
        ...current,
      ]);
    }

    resetPlayerForm();
  }

  function editParticipant(player: Participant) {
    setPlayerForm({
      firstName: player.firstName,
      lastName: player.lastName,
      status: player.status,
      paymentMethod: player.paymentMethod,
      amountPaid: player.amountPaid,
    });
    setEditingId(player.id);
  }

  function deleteParticipant(id: string) {
    setParticipants((current) => current.filter((player) => player.id !== id));
    if (editingId === id) resetPlayerForm();
  }

  function markAsPaid(id: string) {
    setParticipants((current) =>
      current.map((player) =>
        player.id === id
          ? {
              ...player,
              status: "paid",
              amountPaid: player.amountPaid || suggestedAmount,
            }
          : player,
      ),
    );
  }

  function clearMatch() {
    const confirmed = window.confirm(
      "Esto va a borrar la configuración, participantes y pagos del partido.",
    );

    if (!confirmed) return;

    setConfig(emptyConfig);
    setParticipants([]);
    resetPlayerForm();
    window.localStorage.removeItem(STORAGE_KEY);
  }

  function shareTransferInfo() {
    const lines = [
      `FulboPay - ${config.matchName || "Partido"}`,
      "",
      `Total cancha: ${formatGs(totals.totalCourt)}`,
      `Recaudado: ${formatGs(totals.totalCollected)}`,
      `Falta: ${formatGs(totals.pendingBalance)}`,
    ];

    if (participants.length > 0 && totals.totalCourt > 0) {
      lines.push(`Monto sugerido por jugador: ${formatGs(suggestedAmount)}`);
    }

    lines.push(
      "",
      "Datos para transferir:",
      `Titular: ${config.collectorName || "sin dato"}`,
      `Banco/Billetera: ${config.bankName || "sin dato"}`,
      `Cuenta/Alias: ${config.accountNumber || "sin dato"}`,
      `Celular: ${config.accountPhone || "sin dato"}`,
      "",
      "Organizá el próximo partido con FulboPay: pagá la cancha sin vueltas.",
    );

    const message = encodeURIComponent(lines.join("\n"));
    window.open(`https://wa.me/?text=${message}`, "_blank", "noopener,noreferrer");
  }

  return (
    <main className="min-h-screen bg-white text-slate-950">
      <div className="mx-auto flex min-h-screen w-full max-w-[430px] flex-col px-4 pb-28 pt-4">
        <header className="mb-5 flex items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-[34px] font-black leading-none tracking-tight text-emerald-950">
                Fulbo<span className="text-[#6fca05]">Pay</span>
              </h1>
              <LogoFootball />
            </div>
            <p className="mt-1 text-base font-semibold text-slate-500">
              Pagá la cancha sin vueltas.
            </p>
          </div>

          <div className="flex gap-3">
            <TopIcon
              label="Compartir datos por WhatsApp"
              onClick={shareTransferInfo}
            >
              <Share2 size={22} aria-hidden="true" />
            </TopIcon>
            <TopIcon
              label="Acciones del partido"
              onClick={() => setShowActionsMenu((current) => !current)}
            >
              <Menu size={24} aria-hidden="true" />
            </TopIcon>
          </div>
        </header>

        {showActionsMenu ? (
          <section className="mb-5 grid gap-2 rounded-[18px] border border-slate-200 bg-white p-3 shadow-[0_10px_28px_rgba(15,23,42,0.12)]">
            <button
              type="button"
              onClick={() => {
                clearMatch();
                setShowActionsMenu(false);
              }}
              className="h-11 rounded-xl border border-slate-200 bg-white px-4 text-sm font-black text-slate-700"
            >
              Limpiar partido
            </button>
          </section>
        ) : null}

        <section id="resumen" className="mb-6">
          <div className="rounded-[18px] border border-slate-200 bg-white p-3 shadow-[0_10px_30px_rgba(15,23,42,0.10)]">
            <div className="grid grid-cols-3 divide-x divide-slate-200">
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

            <div className="mt-4">
              <div className="h-2.5 overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#49a900] to-[#7bd307] transition-all duration-500 ease-out"
                  style={{ width: `${totals.progress}%` }}
                />
              </div>
              <p className="mt-2 text-center text-sm font-black text-[#57b400]">
                {Math.round(totals.progress)}% recaudado
              </p>
            </div>

            <div className="mx-auto -mb-8 mt-2 grid h-8 w-16 place-items-center rounded-full border border-slate-200 bg-white shadow-sm">
              <ChevronUp size={18} className="text-emerald-800" />
            </div>
          </div>

          {totals.isOverCollected ? (
            <div className="mt-6 rounded-[18px] border border-lime-300 bg-gradient-to-r from-lime-100 to-emerald-50 p-4 text-center shadow-[0_10px_24px_rgba(98,190,0,0.18)]">
              <p className="text-[11px] font-black uppercase tracking-[0.16em] text-emerald-700">
                Sobró plata
              </p>
              <p className="mt-1 text-xl font-black leading-tight text-emerald-950">
                {formatGs(totals.surplus)} disponible para el 3er tiempo 🍺
              </p>
              <p className="mt-1 text-sm font-bold text-emerald-700">
                Ya pueden arrancar la celebración.
              </p>
            </div>
          ) : null}
        </section>

        <section className="flex flex-col gap-5">
          <Panel
            id="ajustes"
            title="Configuración del partido"
            icon={Settings}
          >
            <InputField
              label="Nombre del partido"
              value={config.matchName}
              placeholder="Los Pibes vs. San Lorenzo"
              icon={PieChart}
              onChange={(value) => updateConfig("matchName", value)}
            />

            <div className="grid grid-cols-2 gap-3">
              <InputField
                label="Costo por hora"
                type="number"
                min={0}
                value={config.hourlyCost || ""}
                placeholder="100000"
                prefix="Gs."
                onChange={(value) =>
                  updateConfig("hourlyCost", normalizeNumber(value))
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

            <div className="grid grid-cols-2 gap-3">
              <InputField
                label="Alias / Cuenta"
                value={config.accountNumber}
                placeholder="CARLOS.BENITEZ"
                icon={Building2}
                onChange={(value) => updateConfig("accountNumber", value)}
              />
              <InputField
                label="Celular"
                value={config.accountPhone}
                placeholder="(0981) 123 456"
                icon={CreditCard}
                onChange={(value) => updateConfig("accountPhone", value)}
              />
            </div>

            <InputField
              label="Banco o billetera"
              value={config.bankName}
              placeholder="Banco, Ueno, Tigo Money..."
              icon={WalletCards}
              onChange={(value) => updateConfig("bankName", value)}
            />
          </Panel>

          <Panel title={editingId ? "Editar participante" : "Agregar participante"} icon={UserRound}>
            <form onSubmit={submitParticipant} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <InputField
                  label="Nombre"
                  value={playerForm.firstName}
                  placeholder="Nombre"
                  onChange={(value) =>
                    setPlayerForm((current) => ({
                      ...current,
                      firstName: value,
                    }))
                  }
                  required
                />
                <InputField
                  label="Apellido"
                  value={playerForm.lastName}
                  placeholder="Apellido"
                  onChange={(value) =>
                    setPlayerForm((current) => ({
                      ...current,
                      lastName: value,
                    }))
                  }
                  required
                />
              </div>

              <InputField
                label="Monto (Gs.)"
                type="number"
                min={0}
                value={playerForm.amountPaid || ""}
                placeholder={suggestedAmount ? String(suggestedAmount) : "0"}
                onChange={(value) => {
                  const amountPaid = normalizeNumber(value);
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

              {totals.pendingBalance > 0 ? (
                <button
                  type="button"
                  onClick={() =>
                    setPlayerForm((current) => ({
                      ...current,
                      amountPaid: totals.pendingBalance,
                      status: "paid",
                    }))
                  }
                  className="h-11 w-full rounded-xl border border-lime-300 bg-lime-50 text-sm font-black text-emerald-800 transition active:scale-[0.98]"
                >
                  Usar saldo pendiente: {formatGs(totals.pendingBalance)}
                </button>
              ) : null}

              <button
                type="submit"
                className="flex h-13 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#b6f000] to-[#cbff00] text-sm font-black text-emerald-950 shadow-[0_12px_24px_rgba(98,190,0,0.24)] transition active:scale-[0.98]"
              >
                <Plus size={18} aria-hidden="true" />
                {editingId ? "Guardar cambios" : "Agregar participante"}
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

          <section id="participantes">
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
                  onMarkPaid={() => markAsPaid(player.id)}
                />
              ))}
            </div>
          </section>
        </section>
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
  onClick,
  children,
}: {
  label: string;
  onClick?: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="grid size-12 place-items-center rounded-xl border border-slate-200 bg-white text-slate-900 shadow-[0_6px_16px_rgba(15,23,42,0.12)] transition active:scale-[0.96]"
    >
      {children}
    </button>
  );
}

function LogoFootball() {
  return (
    <span className="grid size-8 place-items-center">
      <Image
        src="/fulbopay-football.png"
        alt=""
        width={32}
        height={32}
        aria-hidden="true"
        className="size-8 object-contain"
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
    neutral: "bg-lime-100 text-[#51a900]",
    paid: "bg-emerald-100 text-emerald-700",
    pending: "bg-orange-100 text-orange-600",
  };

  return (
    <div className="min-w-0 px-1.5 first:pl-0 last:pr-0">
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
        <span className={`grid size-5 shrink-0 place-items-center rounded-full ${tones[tone]}`}>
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
      className="rounded-[18px] border border-slate-200 bg-white p-4 shadow-[0_8px_24px_rgba(15,23,42,0.08)]"
    >
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Icon size={23} className="text-emerald-800" aria-hidden="true" />
          <h2 className="text-base font-black uppercase text-emerald-800">
            {title}
          </h2>
        </div>
        <ChevronUp size={20} className="text-emerald-800" aria-hidden="true" />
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

        return (
          <button
            key={option.value}
            type="button"
            onClick={() => onChange(option.value)}
            className={`flex h-11 items-center justify-center gap-2 text-sm font-black transition active:scale-[0.98] ${
              selected
                ? "bg-emerald-800 text-white"
                : "bg-white text-slate-800"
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

function ParticipantCard({
  player,
  onEdit,
  onDelete,
  onMarkPaid,
}: {
  player: Participant;
  onEdit: () => void;
  onDelete: () => void;
  onMarkPaid: () => void;
}) {
  const isPaid = player.status === "paid";

  return (
    <article
      className={`rounded-[14px] border bg-white p-3 shadow-sm ${
        isPaid ? "border-[#69b62a]" : "border-orange-200"
      }`}
    >
      <div className="grid grid-cols-[58px_1fr_auto] items-center gap-3">
        <div
          className={`relative grid size-14 place-items-center rounded-full text-lg font-black text-white ${
            isPaid
              ? "bg-gradient-to-br from-emerald-950 to-emerald-700"
              : "bg-gradient-to-br from-orange-400 to-orange-600"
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
            {player.firstName} {player.lastName}
          </p>
          <span
            className={`mt-1 inline-flex rounded-md px-2 py-1 text-xs font-black ${
              isPaid
                ? "bg-lime-100 text-emerald-800"
                : "bg-orange-100 text-orange-600"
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

      <div className="mt-3 grid grid-cols-[1fr_46px_46px] gap-2">
        <button
          type="button"
          onClick={onMarkPaid}
          disabled={isPaid}
          className={`h-10 rounded-lg border text-sm font-black transition active:scale-[0.98] ${
            isPaid
              ? "border-transparent bg-slate-100 text-slate-400"
              : "border-orange-400 bg-white text-orange-600"
          }`}
        >
          Marcar pagado
        </button>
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
      className="grid size-10 place-items-center rounded-lg border border-slate-200 bg-white text-slate-950 shadow-sm transition active:scale-[0.95]"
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
