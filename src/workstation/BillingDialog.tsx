import React, { useEffect, useState } from "react";
import {
  CalendarCheck,
  Check,
  CreditCard,
  MessageSquare,
  Monitor,
  Music,
} from "lucide-react";
import { churchApi, ChurchError } from "./church-client";
import { planAmount, type BillingStatus } from "./billing-model";
import { Dialog } from "./dialog";

export function BillingDialog({
  close,
  signIn,
  returned,
}: {
  close: () => void;
  signIn: () => void;
  returned: boolean;
}) {
  const [status, setStatus] = useState<BillingStatus>(),
    [email, setEmail] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [signed, setSigned] = useState(true),
    [confirm, setConfirm] = useState(false);
  async function refresh() {
    try {
      const latest = await churchApi.billing();
      setStatus(latest);
      setSigned(true);
      setError("");
    } catch (e) {
      if (e instanceof ChurchError && e.status === 401) setSigned(false);
      else setError((e as Error).message);
    }
  }
  useEffect(() => {
    void refresh();
  }, []);
  useEffect(() => {
    if (!returned || !signed || status?.state === "active") return;
    let attempts = 0;
    const timer = setInterval(() => {
      if (++attempts <= 18) void refresh();
      else clearInterval(timer);
    }, 4500);
    return () => clearInterval(timer);
  }, [returned, status?.state, signed]);
  const active = status?.state === "active";
  return (
    <Dialog title="Plan Sonorama" close={close}>
      <section className="tool billingPlan">
        <div className="billingHero">
          <span className="eyebrow">Plan anual</span>
          <h3>Sonorama Completo</h3>
          <div className="billingPrice">
            <strong>
              ${new Intl.NumberFormat("es-CO").format(planAmount)}
            </strong>{" "}
            COP al año
          </div>
        </div>
        <ul>
          <li>
            <Music /> Biblioteca, acordes y atril
          </li>
          <li>
            <CalendarCheck /> Cultos, repertorios y turnos
          </li>
          <li>
            <Monitor /> Proyección, pantallas y OBS
          </li>
          <li>
            <MessageSquare /> Comunidad y notas privadas
          </li>
        </ul>
        {active ? (
          <p role="status">
            <Check /> Plan activo
            {status.through
              ? " hasta " + new Date(status.through).toLocaleDateString("es-CO")
              : ""}
            .
          </p>
        ) : (
          <p>
            Incluye todas las funciones. Si administras una iglesia, tu equipo
            accede al espacio compartido con los permisos que le asignes.
          </p>
        )}
      </section>
      {error && (
        <p className="message" role="alert">
          {error}
        </p>
      )}
      {status?.test && (
        <p className="message">Modo de pruebas de Mercado Pago.</p>
      )}
      {returned && signed && !active && (
        <p role="status">
          Estamos esperando que Mercado Pago confirme el pago.
        </p>
      )}
      {!signed ? (
        <button className="primary" onClick={signIn}>
          Iniciar sesión
        </button>
      ) : status?.enabled && status.canStart ? (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError("");
            try {
              const checkout = await churchApi.startBilling(email);
              location.assign(checkout.url);
            } catch (error) {
              setError((error as Error).message);
              setBusy(false);
            }
          }}
        >
          <label>
            Correo para el pago
            <input
              type="email"
              required
              autoComplete="email"
              maxLength={254}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <button className="primary" disabled={busy}>
            <CreditCard />{" "}
            {status.state === "awaiting"
              ? "Continuar en Mercado Pago"
              : "Pagar con Mercado Pago"}
          </button>
        </form>
      ) : status?.enabled && !active ? (
        <p role="status">
          La suscripción espera la confirmación del primer cobro.
        </p>
      ) : status?.state === "preview" ? (
        <div className="message">
          <strong>Acceso completo de prueba</strong>
          <p role="status">El cobro en línea aún no está habilitado.</p>
        </div>
      ) : !status && !error ? (
        <p role="status">Consultando el plan…</p>
      ) : null}
      {status?.canCancel && (
        <div className="tool">
          <h3>Renovación</h3>
          {confirm ? (
            <>
              <p>
                Se detendrán los próximos cobros. Conservas los días ya pagados.
              </p>
              <div className="row">
                <button onClick={() => setConfirm(false)}>Volver</button>
                <button
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      setStatus(await churchApi.cancelBilling());
                      setConfirm(false);
                    } catch (e) {
                      setError((e as Error).message);
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  Confirmar cancelación
                </button>
              </div>
            </>
          ) : (
            <button onClick={() => setConfirm(true)}>
              Cancelar renovación
            </button>
          )}
        </div>
      )}
    </Dialog>
  );
}
