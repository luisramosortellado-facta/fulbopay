# FulboPay

Webapp mobile-first para organizar pagos de partidos de fútbol amateur.

## Stack

- Next.js + React
- TailwindCSS
- `localStorage`
- Sin backend

## Funcionalidad

- Configuración del partido: nombre, costo por hora, horas y datos de transferencia del encargado.
- Cálculo automático del total de cancha.
- Alta, edición, eliminación y marcado rápido de participantes.
- Resumen financiero visible con total, recaudado, pendiente, jugadores y barra de progreso.
- Alerta visual cuando lo recaudado supera el costo total.
- Persistencia automática en `localStorage`.
- Limpieza completa del partido con confirmación.

## Desarrollo

```bash
npm run dev
```

La app queda disponible en `http://localhost:3000`.

## Validación local

```bash
npm run lint
npm run build
```
